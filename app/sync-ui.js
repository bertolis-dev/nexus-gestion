/**
 * Mode connecté : ouverture d’une entreprise, file d’envoi, état de la synchronisation.
 */

import { pickStructure } from '../core/company.js?v=a23c12d';
import { applySyncResult, ledgerStateFromRows } from '../core/sync.js?v=a23c12d';
import { Workspace } from '../core/workspace.js?v=a23c12d';
import * as cloud from './cloud.js?v=a23c12d';
import { html } from './html.js?v=a23c12d';
import { render } from './render.js?v=a23c12d';
import { cloudState, newId, resetCompanyUi, setWs, ui, ws } from './state.js?v=a23c12d';
import { save, toast } from './store.js?v=a23c12d';
import { loadPos, refundStart } from './caisse-cloud.js?v=a23c12d';
import { posState } from './caisse-state.js?v=a23c12d';
import { resumeCardAttempt } from './actions/caisse.js?v=a23c12d';
import { loadVentesCapabilities } from './ventes-server.js?v=a23c12d';
import { loadCapabilities } from './capabilities.js?v=a23c12d';
import { refreshPending } from './caisse-offline.js?v=a23c12d';
import { keepSnapshot } from './caisse-snapshot.js?v=a23c12d';
import { refreshAlertDeadlines } from './actions/alerts.js?v=a23c12d';
import { startTour } from './ui/tour.js?v=a23c12d';

// ------------------------------------------------------------------ synchronisation

/** Réponse du serveur : le numéro d'ordre attribué à une écriture est repris localement (et dans la copie synchronisée, pour ne pas la renvoyer). */
export function onSyncResult(op, result) {
  if (!applySyncResult(ws, op, result)) return;
  const synced = cloudState.synced?.ledger?.entries?.find((e) => e.id === op.args.p.id);
  if (synced) synced.seq = Number(result.seq);
  if (cloudState.synced?.ledger) cloudState.synced.ledger.seq = Math.max(cloudState.synced.ledger.seq || 0, Number(result.seq));
}

/** Facture émise localement dont la base n'a pas encore confirmé le numéro (mode connecté). */
export function isUnconfirmed(inv) {
  return Boolean(!ui.demo && inv?.status === 'issued' && cloudState.outbox?.unconfirmedInvoices().has(inv.id));
}

export function onSyncStatus(status) {
  const wasPending = cloudState.status?.pending > 0;
  cloudState.status = status;
  // Numéros confirmés : la fiche de la facture affichée devient imprimable.
  if (wasPending && !status.pending && /^#\/ventes\/(?!modifier-|nouve)[^/]+$/.test(location.hash)) render();
  const el = document.getElementById('sync-status');
  if (el) el.outerHTML = syncStatusHtml().s;
  // Hors connexion : pas un refus. Un seul message au passage hors ligne, la file repart seule.
  if (status.offline) {
    if (!wasOffline) toast(status.error);
    wasOffline = true;
  } else if (status.error) {
    wasOffline = false;
    toast(`Enregistrement refusé par le serveur : ${status.error}`, true);
  } else if (!status.pending) {
    if (wasOffline) toast('Réseau revenu : modifications enregistrées.');
    wasOffline = false;
  }
  if (status.warning) toast(status.warning, true);
}
let wasOffline = false;

// Retour du réseau : la file d'envoi repart d'elle-même, sans attendre le prochain essai programmé.
if (typeof window !== 'undefined') window.addEventListener('online', () => cloudState.outbox?.retryNow());

export function syncStatusHtml() {
  const s = cloudState.status;
  if (ui.demo) return html`<div id="sync-status" class="sync-status">Démonstration : données dans ce navigateur</div>`;
  if (s.offline) {
    return html`<div id="sync-status" class="sync-status sync-offline" role="status">
      ${s.error}<br />
      <button class="btn btn-secondary btn-sm" data-action="sync-retry">Réessayer maintenant</button>
    </div>`;
  }
  if (s.error) {
    return html`<div id="sync-status" class="sync-status sync-error">
      Non enregistré : ${s.error}<br />
      <button class="btn btn-gold btn-sm" data-action="sync-retry">Réessayer</button>
      ${s.refused ? html` <button class="btn btn-secondary btn-sm" data-action="sync-skip">Écarter cette modification</button>` : ''}
      ${s.divergence && !s.refused ? html` <button class="btn btn-secondary btn-sm" data-action="sync-reload">Recharger depuis la base</button>` : ''}
    </div>`;
  }
  return html`<div id="sync-status" class="sync-status">${s.pending ? `Enregistrement… (${s.pending})` : 'Toutes les modifications sont enregistrées'}</div>`;
}

/**
 * Dernier exercice clos (société à l'IS) : sert à l'échéancier des acomptes d'impôt de la trésorerie
 * prévisionnelle (core/istax.js). Les autres entreprises n'en ont pas besoin ; un échec n'empêche pas
 * l'ouverture.
 */
async function lastClosedYear(structureId, company) {
  if (company.taxRegime !== 'is-reel') return [];
  try {
    const [year] = await cloud.closedFiscalYears(structureId);
    if (!year) return [];
    const entries = await cloud.fiscalYearEntries(structureId, year.id);
    return [{ fiscalYear: { start: year.start_date, end: year.end_date }, ledger: ledgerStateFromRows(entries, year) }];
  } catch {
    return [];
  }
}

export async function openStructure(structureId) {
  // Autre entreprise que celle affichée : brouillons et saisies de la précédente oubliés. La même
  // (mise à jour, reconnexion après expiration de la session) garde la saisie en cours.
  if (cloudState.meta?.structureId !== structureId) resetCompanyUi();
  ui.emails = null;
  ui.members = null;
  const { meta, state, documents } = await cloud.loadStructure(structureId);
  cloudState.meta = meta;
  cloudState.documents = documents || [];
  cloudState.role = await cloud.myRole(structureId).catch(() => null);
  ui.clientLinks = {};
  ui.freshClientLink = null;
  // Devis acceptés en ligne par les clients (espace client, migration 0034) : absents avant la migration.
  ui.quoteAcceptances = await cloud.quoteAcceptances(structureId).catch(() => ({}));
  // Bons de commande et signature en ligne : seulement si la base a la migration 0039.
  await loadVentesCapabilities();
  // Caisse sans internet et alertes par e-mail : seulement si la base a la migration 0040.
  await loadCapabilities(structureId);
  cloudState.outbox = ownOutbox(structureId);
  setWs(new Workspace({ company: state.company, state, newId }));
  ws.archives = await lastClosedYear(structureId, state.company);
  cloudState.synced = JSON.parse(JSON.stringify(ws));
  if (cloudState.outbox.queue.length) {
    await cloudState.outbox.flush();
    if (!cloudState.outbox.error) return openStructure(structureId);
  }
  await openPos(structureId);
  refreshAlertDeadlines();
}

/**
 * File d'envoi de l'entreprise, rangée dans le navigateur avec le compte qui l'a remplie : des modifications
 * restées d'un autre compte (session expirée puis autre connexion sur cet appareil, ordinateur partagé) ne
 * sont jamais envoyées au nom de celui qui se connecte ; elles sont écartées et l'utilisateur est prévenu.
 */
function ownOutbox(structureId) {
  const key = `${cloud.OUTBOX_PREFIX}${structureId}`;
  const ownerKey = `nexus-file-envoi-compte-${structureId}`;
  const me = cloudState.session?.user?.id || '';
  const open = () => new cloud.Outbox({ key, onStatus: onSyncStatus, onResult: onSyncResult });
  const owner = (() => {
    try {
      return localStorage.getItem(ownerKey);
    } catch {
      return null;
    }
  })();
  let box = open();
  if (box.queue.length && owner && me && owner !== me) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Stockage inaccessible : la file restera en mémoire seulement.
    }
    box = open();
    setTimeout(() => toast('Des modifications non envoyées d’un autre compte ont été écartées sur cet appareil.', true), 0);
  }
  try {
    if (me) localStorage.setItem(ownerKey, me);
  } catch {
    // Stockage inaccessible : sans marque de compte, la file reste celle de cet onglet.
  }
  return box;
}

/** Caisse : ventes, retours, sessions et terminaux lus en base ; écritures manquantes repassées. */
async function openPos(structureId) {
  const pos = await loadPos(structureId, ws.company.fiscalYear.start).catch(() => null);
  if (!pos) return;
  Object.assign(ws.pos, { registers: pos.registers, sessions: pos.sessions, sales: pos.sales, returns: pos.returns });
  Object.assign(posState(), { available: pos.available, attempts: pos.attempts, stripe: pos.stripe });
  resumeCardAttempt();
  // Remboursements carte restés « en cours » (page fermée avant la réponse de Stripe) : revérifiés.
  if (['dirigeant', 'expert'].includes(cloudState.role))
    for (const r of ws.pos.returns.filter((x) => x.refund.method === 'card' && x.refund.status === 'pending')) {
      const row = await refundStart(r.id).catch(() => null);
      if (row && row.refund_status !== 'pending') ws.completeRefund(r.id, { status: row.refund_status, refundId: row.refund_id });
    }
  if (ws.ensurePosEntries() || ws.pos.returns.some((r) => r.refund.status === 'done' && r.totals.totalTtc && r.mode === 'live' && !r.entryId)) save();
  // Ventes encaissées hors connexion sur ce poste : comptées localement, puis envoyées (caisse-offline.js).
  refreshPending();
  keepSnapshot({ now: true });
}

/** Après connexion : double authentification, puis entreprise (ou assistant d'installation). */
const LAST_STRUCTURE_KEY = 'nexus_gestion_last_structure';
const lastStructureId = () => {
  try {
    return localStorage.getItem(LAST_STRUCTURE_KEY);
  } catch {
    return null;
  }
};

/** État de l'envoi d'e-mails relu depuis la base ; renvoie vrai s'il a changé. */
export async function refreshEmailStatus() {
  try {
    const st = await cloud.emailStatus();
    const ready = Boolean(st?.configured) && st?.http !== false;
    const changed = ready !== cloudState.emailReady || st?.sender !== cloudState.emailStatus?.sender;
    cloudState.emailStatus = st;
    cloudState.emailReady = ready;
    cloudState.emailStatusError = null;
    return changed;
  } catch (err) {
    // Vérification impossible (coupure, session à renouveler…) : on retient la cause ; l'envoi
    // revérifiera de lui-même au prochain clic au lieu de rester éteint toute la session.
    cloudState.emailStatusError = cloud.friendly(err);
    return false;
  }
}

/**
 * Juste avant un envoi : l'état de l'envoi par Nexus est revérifié s'il n'était pas prêt (vérification
 * de l'ouverture ratée). Renvoie vrai si Nexus peut envoyer lui-même ; sinon une explication est gardée.
 */
export async function emailReadyNow() {
  if (cloudState.emailReady) return true;
  await refreshEmailStatus();
  return cloudState.emailReady;
}

/** Pourquoi Nexus n'envoie pas lui-même (message court, à afficher avant d'ouvrir la messagerie). */
export function emailUnavailableReason() {
  if (cloudState.emailStatusError) return `Envoi automatique indisponible pour l’instant (${cloudState.emailStatusError}).`;
  const st = cloudState.emailStatus;
  if (st && !st.configured) return 'L’envoi automatique n’est pas encore activé sur votre compte.';
  if (st && st.http === false) return 'L’envoi automatique est en panne côté serveur (extension http inactive).';
  return 'L’envoi automatique n’est pas disponible.';
}

/** Ouvre une entreprise, la mémorise comme dernière ouverte et affiche son accueil. */
export async function openStructureAndShow(id) {
  ui.picking = false;
  await openStructure(id);
  // Envoi d'e-mails par Nexus (Brevo) en service ? Sinon, factures et relances passent par la messagerie.
  refreshEmailStatus().then((changed) => changed && render());
  try {
    localStorage.setItem(LAST_STRUCTURE_KEY, id);
  } catch {}
  ui.screen = 'app';
  if (!location.hash.startsWith('#/')) location.hash = '#/accueil';
  render();
  // Visite guidée à la première ouverture de ce compte sur cet appareil, une fois l'accueil affiché.
  setTimeout(() => startTour({ cle: cloudState.session?.user?.id || id }), 900);
}

export async function afterSignIn() {
  const mfa = await cloud.mfaStatus();
  if (mfa.step !== 'ok') {
    ui.mfa = mfa.step === 'enroll' ? { step: 'enroll', ...(await cloud.mfaEnroll()) } : { step: 'challenge', factorId: mfa.factorId, factors: mfa.factors };
    ui.screen = 'login';
    return render();
  }
  ui.mfa = null;
  const structures = await cloud.listStructures();
  ui.structures = structures;
  if (structures.length) {
    // Plusieurs entreprises (expert-comptable, dirigeant de plusieurs sociétés) : la dernière ouverte
    // est reprise, sinon l'utilisateur choisit.
    const chosen = pickStructure(structures, lastStructureId());
    if (!chosen) {
      setWs(null);
      ui.picking = true;
      ui.screen = 'login';
      return render();
    }
    await openStructureAndShow(chosen);
    return;
  } else {
    setWs(null);
    ui.screen = 'login'; // l'assistant s'affiche dans le même cadre que la connexion
  }
  render();
}

// ------------------------------------------------------------------ session (erreur, expiration)

export const SESSION_EXPIRED_MESSAGE = 'Votre session a expiré, reconnectez-vous : vos modifications en attente seront envoyées.';

/**
 * Session valide mais compte impossible à ouvrir (lecture des entreprises refusée, chargement en échec) :
 * écran d'erreur avec « Réessayer » et « Se déconnecter », jamais l'assistant de création d'entreprise
 * (il créerait un doublon de l'entreprise existante).
 */
export function showSessionError(error) {
  ui.booting = false;
  ui.mfa = null;
  ui.picking = false;
  ui.screen = 'login';
  ui.sessionError = `Impossible d’ouvrir votre comptabilité : ${cloud.friendly(error)}`;
  render();
}

/**
 * Reconnexion après une session expirée : la file d'envoi gardée dans le navigateur n'est rejouée que
 * pour le même compte ; un autre compte ne reprend ni la file ni la saisie du précédent.
 */
function forgetExpiredSession() {
  const expired = ui.sessionExpired;
  ui.sessionExpired = null;
  if (!expired || expired.userId === cloudState.session?.user?.id) return;
  cloud.dropPendingChanges();
  cloudState.meta = null;
  setWs(null);
  resetCompanyUi();
}

/** Connexion réussie : ouvre le compte ; un échec affiche une erreur lisible (jamais « Connexion… » sans fin). */
export async function enterAccount() {
  ui.sessionError = null;
  forgetExpiredSession();
  try {
    await afterSignIn();
  } catch (e) {
    showSessionError(e);
  }
}

/**
 * Changement d'état de la session (supabase-js). Une déconnexion que l'utilisateur n'a pas demandée
 * (session expirée ou révoquée) ramène à l'écran de connexion avec une explication ; la file d'envoi
 * reste enregistrée dans le navigateur et repart après reconnexion du même compte.
 */
export function handleAuthEvent(event, session) {
  const previous = cloudState.session;
  cloudState.session = session;
  if (event === 'PASSWORD_RECOVERY') {
    ui.auth = { view: 'new-password', error: '', info: '', busy: false };
    return render();
  }
  if (event !== 'SIGNED_OUT' || !previous || ui.signingOut || ui.demo) return;
  ui.sessionExpired = { userId: previous.user?.id || null };
  // La file d'envoi est gardée (une action déjà lancée peut encore y ajouter une modification) : ses envois
  // échouent sans session et elle repart, rangée dans le navigateur, après reconnexion du même compte.
  // Rien en attente (déconnexion demandée dans un autre onglet, qui a vidé la file) : message adapté.
  const info = cloud.pendingEverywhere() > 0 ? SESSION_EXPIRED_MESSAGE : 'Vous avez été déconnecté. Reconnectez-vous pour continuer.';
  Object.assign(ui, { mfa: null, picking: false, sessionError: null, booting: false, screen: 'login' });
  ui.auth = { view: 'login', error: '', info, busy: false, email: previous.user?.email || ui.auth.email };
  render();
}
