/**
 * Caisse sans internet : file des ventes encaissées pendant une coupure, envoyées au retour du réseau.
 *
 * Choix (esprit de l'article 286, I, 3° bis du CGI et de l'attestation ISCA : inaltérabilité,
 * sécurisation, conservation, archivage) :
 *  - Moyens de paiement : espèces, chèque, titre-restaurant. La carte exige le terminal en ligne (le
 *    paiement n'est valable que confirmé par le prestataire) : jamais en file.
 *  - Référence définitive générée sur le poste (identifiant de la vente, UUID) : c'est elle que la base
 *    reçoit. Le numéro de ticket (T2026-000123) reste attribué par la base, à l'envoi, pour garder une
 *    numérotation continue sans trou ni doublon entre plusieurs caisses ; le ticket remis au client
 *    pendant la coupure est donc « provisoire », avec sa référence, et l'indique clairement.
 *  - Ajout seul : une vente en attente ne peut être ni modifiée ni supprimée par l'application (aucune
 *    fonction pour cela). Seules actions manuelles, tracées dans l'historique de la vente : renvoyer une
 *    vente refusée et la rattacher à la caisse ouverte (session clôturée entre-temps sur un autre poste).
 *    Une erreur se corrige comme pour toute vente : retour sur le ticket, une fois la vente enregistrée.
 *  - Trace : date et heure locales de la vente gardées et envoyées (la base les enregistre à côté de
 *    l'heure d'enregistrement et les inclut dans son chaînage SHA-256), numéro d'ordre local et
 *    empreinte locale chaînée (SHA-256 de l'empreinte précédente et du contenu de la vente).
 *  - Envoi dans l'ordre de la file ; une coupure arrête l'envoi (reprise plus tard, dans le même ordre) ;
 *    un refus de la base (article retiré du catalogue, caisse clôturée…) est signalé, la vente reste en
 *    file et l'envoi continue pour les suivantes (une vente refusée ne bloque pas toute la caisse).
 *  - Rejeu sans doublon : la base rend la vente déjà enregistrée pour un même identifiant (réponse
 *    perdue, page rechargée entre l'envoi et l'accusé de réception).
 *  - Prix figé : le ticket a été remis et payé au prix du moment ; un prix (ou une TVA) changé dans le
 *    catalogue avant l'envoi n'est pas un motif de refus (la vente resterait impossible à enregistrer et
 *    la caisse impossible à clôturer). La base accepte le prix du ticket et fige l'écart avec le
 *    catalogue sur la vente (offline.priceGaps, chaîné, affiché sur le ticket) : rien n'est silencieux.
 *
 * Reste à valider pour une certification (NF 525 ou attestation d'éditeur) : la file vit dans le
 * navigateur (IndexedDB) et peut être effacée par l'utilisateur (données du site) ou par un poste
 * détruit — l'empreinte chaînée permet de détecter une modification ou un trou dans les numéros
 * d'ordre envoyés (pos_sales.offline), pas d'empêcher l'effacement ; l'horloge du poste n'est pas
 * certifiée (la base refuse seulement une heure invraisemblable) ; une vente faite le 31 décembre et
 * envoyée le 1er janvier reçoit un numéro de la nouvelle année ; la durée maximale d'une coupure et la
 * conservation des tickets provisoires imprimés sont à encadrer par une procédure écrite.
 */

import { buildSale, parisDate } from './sale.js?v=ec7637b';
import { lineTtc } from './cart.js?v=ec7637b';

export class OfflineError extends Error {}

/** Moyens de paiement acceptés hors connexion. */
export const OFFLINE_METHODS = ['cash', 'cheque', 'voucher'];

/** Vente encaissable hors connexion : au moins un règlement, aucun par carte. */
export const offlineAllowed = (payments = []) => payments.length > 0 && payments.every((p) => OFFLINE_METHODS.includes(p.method));

/** Durée de conservation, sur le poste, des ventes déjà envoyées (consultation du ticket provisoire). */
const KEEP_SENT_MS = 7 * 86400000;

/** Empreinte SHA-256 en hexadécimal (Web Crypto : navigateurs et Node ≥ 20). */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Contenu figé d'une vente servant à l'empreinte locale. */
export const fingerprint = (e) => JSON.stringify([e.id, e.registerId, e.sessionId, e.localAt, e.mode, e.lines, e.payments, e.loyalty]);

/**
 * Vente hors connexion prête à mettre en file, contrôlée comme une vente normale (lignes, règlements
 * égaux au total). Fidélité : la carte est gardée (points gagnés calculés par la base à l'envoi), mais
 * pas de remise (le solde de points ne peut être vérifié qu'en ligne).
 */
export function offlineEntry({ id, registerId, sessionId, cashier, localAt, mode = 'live', lines, payments, loyalty = null }) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(id || ''))) throw new OfflineError('Référence de vente invalide.');
  if (!offlineAllowed(payments))
    throw new OfflineError('Hors connexion, seuls les espèces, les chèques et les titres-restaurant sont acceptés : la carte exige le réseau.');
  if (loyalty?.rewards)
    throw new OfflineError('Remise fidélité indisponible hors connexion (le solde de points est vérifié par le serveur) : retirez la remise.');
  if (!registerId || !sessionId) throw new OfflineError('Caisse non ouverte.');
  if (Number.isNaN(Date.parse(localAt))) throw new OfflineError('Date et heure de la vente illisibles.');
  let sale;
  try {
    sale = buildSale({ id, number: null, registerId, sessionId, cashier, at: localAt, mode, lines, payments });
  } catch (err) {
    throw new OfflineError(err.message);
  }
  return {
    id,
    registerId,
    sessionId,
    cashier,
    localAt,
    mode,
    lines: structuredClone(lines),
    payments: structuredClone(payments),
    loyalty: loyalty?.card ? { card: loyalty.card, clientId: loyalty.clientId || null, rewards: 0 } : null,
    totals: sale.totals,
    status: 'pending',
    seq: null,
    prev: null,
    hash: null,
    number: null,
    error: null,
    tries: 0,
    history: [{ at: localAt, event: 'created' }],
  };
}

/** Trace envoyée à la base avec la vente (pos_sales.offline). */
export const offlineTrace = (e) => ({ seq: e.seq, hash: e.hash, prev: e.prev, tries: e.tries });

/**
 * Ventes en attente vues comme des ventes (sans numéro) : stock, totaux de la session et du jour
 * calculés localement, ticket provisoire.
 */
export function provisionalSales(entries) {
  return entries
    .filter((e) => e.status !== 'sent')
    .map((e) => ({
      id: e.id,
      number: null,
      registerId: e.registerId,
      sessionId: e.sessionId,
      cashier: e.cashier,
      at: e.localAt,
      localAt: e.localAt,
      date: parisDate(e.localAt),
      mode: e.mode,
      lines: e.lines.map((l) => ({ ...l, ttc: lineTtc(l) })),
      totals: e.totals,
      payments: e.payments,
      pending: true,
      status: e.status,
      error: e.error,
    }));
}

/**
 * File persistante des ventes hors connexion. `load()` / `save(state)` : stockage injecté (IndexedDB
 * dans l'application, mémoire dans les tests) ; chaque changement est enregistré aussitôt.
 */
export class OfflineQueue {
  constructor({ load, save, now = () => new Date().toISOString() }) {
    this.load = load;
    this.store = save;
    this.now = now;
    this.state = { entries: [], lastSeq: 0, lastHash: '' };
    this.flushing = null;
  }

  /** Lecture du stockage (reprise après rechargement) ; ventes envoyées depuis plus de 7 jours oubliées. */
  async open() {
    const saved = await this.load();
    this.state = saved && Array.isArray(saved.entries) ? saved : { entries: [], lastSeq: 0, lastHash: '' };
    const limit = Date.parse(this.now()) - KEEP_SENT_MS;
    const before = this.state.entries.length;
    this.state.entries = this.state.entries.filter((e) => e.status !== 'sent' || Date.parse(e.sentAt) > limit);
    if (this.state.entries.length !== before) await this.persist();
    return this;
  }

  persist() {
    return this.store(structuredClone(this.state));
  }

  get entries() {
    return this.state.entries;
  }

  /** Ventes pas encore enregistrées par la base (en attente ou refusées), dans l'ordre. */
  waiting() {
    return this.state.entries.filter((e) => e.status !== 'sent');
  }

  refused() {
    return this.state.entries.filter((e) => e.status === 'refused');
  }

  find(id) {
    return this.state.entries.find((e) => e.id === id) || null;
  }

  /** Ajout en fin de file : numéro d'ordre local et empreinte chaînée. Une même vente n'entre qu'une fois. */
  async add(entry) {
    const known = this.find(entry.id);
    if (known) return known;
    const e = structuredClone(entry);
    e.seq = this.state.lastSeq + 1;
    e.prev = this.state.lastHash || '';
    e.hash = await sha256Hex(`${e.prev}|${fingerprint(e)}`);
    this.state.lastSeq = e.seq;
    this.state.lastHash = e.hash;
    this.state.entries.push(e);
    await this.persist();
    return e;
  }

  /**
   * Envoi dans l'ordre des ventes en attente. `send(entry)` enregistre la vente (base, ou serveur simulé
   * de la démonstration) et renvoie { number } ; `isTransient(err)` distingue une coupure (arrêt, nouvel
   * essai plus tard) d'un refus (vente signalée, envoi des suivantes). Un seul envoi à la fois.
   * @returns {Promise<{ sent: object[], refused: object[], stopped: boolean }>}
   */
  flush(send, { isTransient = () => false } = {}) {
    if (!this.flushing)
      this.flushing = this._flush(send, isTransient).finally(() => {
        this.flushing = null;
      });
    return this.flushing;
  }

  async _flush(send, isTransient) {
    const out = { sent: [], refused: [], stopped: false };
    for (const e of this.state.entries.filter((x) => x.status === 'pending')) {
      try {
        const res = await send(structuredClone(e));
        e.status = 'sent';
        e.number = res?.number || null;
        e.sentAt = this.now();
        e.error = null;
        e.history.push({ at: e.sentAt, event: 'sent', number: e.number });
        out.sent.push(e);
      } catch (err) {
        const message = String(err?.message || err);
        if (isTransient(err)) {
          e.tries += 1;
          e.error = null;
          e.history.push({ at: this.now(), event: 'network', detail: message.slice(0, 200) });
          await this.persist();
          out.stopped = true;
          break;
        }
        e.status = 'refused';
        e.tries += 1;
        e.error = message.slice(0, 300);
        e.history.push({ at: this.now(), event: 'refused', detail: e.error });
        out.refused.push(e);
      }
      await this.persist();
    }
    return out;
  }

  /** Vente refusée remise en attente (après correction de la cause : article rétabli, caisse rouverte…). */
  async retry(id, by = '') {
    const e = this.find(id);
    if (!e || e.status !== 'refused') throw new OfflineError('Seule une vente refusée peut être renvoyée.');
    e.status = 'pending';
    e.history.push({ at: this.now(), event: 'retry', by });
    await this.persist();
    return e;
  }

  /** Vente refusée (caisse clôturée entre-temps) rattachée à la session ouverte ; heure locale inchangée. */
  async reattach(id, sessionId, by = '') {
    const e = this.find(id);
    if (!e || e.status !== 'refused') throw new OfflineError('Seule une vente refusée peut être rattachée à la caisse ouverte.');
    if (!sessionId || sessionId === e.sessionId) throw new OfflineError('Ouvrez d’abord la caisse sur ce poste.');
    e.history.push({ at: this.now(), event: 'reattach', by, from: e.sessionId, to: sessionId });
    e.sessionId = sessionId;
    e.status = 'pending';
    await this.persist();
    return e;
  }
}
