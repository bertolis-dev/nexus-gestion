/**
 * Caisse sans internet (interface) : détection de la coupure, file des ventes hors connexion gardée
 * sur l'appareil (IndexedDB, par entreprise), envoi au retour du réseau (événement « online » et nouvel
 * essai toutes les 30 secondes), refus signalés avec action manuelle. Règles et choix anti-fraude :
 * core/pos/offline.js. Exige la migration 0040 (heure locale envoyée à la base) : sans elle, la caisse
 * hors connexion se désactive avec un message clair ; la démonstration simule le serveur localement.
 */

import { OfflineQueue, offlineAllowed, offlineEntry, offlineTrace, provisionalSales } from '../core/pos/offline.js?v=bf23008';
import { unitTtcOf } from '../core/pos/cart.js?v=bf23008';
import * as caisse from './caisse-cloud.js?v=bf23008';
import { isTransient } from './cloud.js?v=bf23008';
import { posRegister } from './caisse-state.js?v=bf23008';
import { render } from './render.js?v=bf23008';
import { cloudState, ui, ws } from './state.js?v=bf23008';
import { save, toast } from './store.js?v=bf23008';
import { serverHas } from './capabilities.js?v=bf23008';

const DB = 'nexus-caisse';
const STORE = 'files';
const RETRY_MS = 30000;
const scope = () => (ui.demo ? 'demo' : cloudState.meta?.structureId || 'local');
const nowIso = () => new Date().toISOString();
const user = () => cloudState.session?.user?.id || 'demo';

// ------------------------------------------------------------------ stockage sur l'appareil

let dbPromise = null;
function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}
/** Lecture / écriture d'une clé ; repli sur localStorage si IndexedDB est indisponible. */
export async function idb(mode, key, value) {
  try {
    const d = await db();
    return await new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req =
        mode === 'readonly' ? tx.objectStore(STORE).get(key) : value === undefined ? tx.objectStore(STORE).delete(key) : tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    const k = `nexus_${key}`;
    if (mode === 'readonly') return JSON.parse(localStorage.getItem(k) || 'null');
    if (value === undefined) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(value));
  }
}

// ------------------------------------------------------------------ file de l'entreprise ouverte

const queues = new Map();
let loaded = null;

/** File de l'entreprise ouverte (ouverte une fois, puis gardée en mémoire). */
export function offlineQueue() {
  const key = scope();
  if (!queues.has(key)) {
    const q = new OfflineQueue({ load: () => idb('readonly', `ventes:${key}`), save: (s) => idb('readwrite', `ventes:${key}`, s) });
    queues.set(key, { q, ready: q.open().then(() => key) });
  }
  return queues.get(key);
}

/** Ventes en attente vues dans le stock et les totaux ; affichage rafraîchi une fois la file lue. */
export function refreshPending() {
  const { q, ready } = offlineQueue();
  if (ws) ws.posPending = provisionalSales(q.entries);
  if (loaded !== scope())
    ready.then((key) => {
      if (loaded === key) return;
      loaded = key;
      if (ws) ws.posPending = provisionalSales(q.entries);
      if (location.hash.startsWith('#/caisse')) render();
      syncPending();
    });
  return q;
}

export const waitingSales = () => refreshPending().waiting();

/** Nouvelle démonstration : la file de la démonstration précédente (données fictives) est oubliée. */
export function resetDemoQueue() {
  queues.delete('demo');
  if (loaded === 'demo') loaded = null;
  return idb('readwrite', 'ventes:demo', undefined).catch(() => {});
}

// ------------------------------------------------------------------ état du réseau

let netDown = false;
/** Hors connexion : le navigateur le signale, ou le dernier appel a échoué faute de réseau. */
export const isOffline = () => (typeof navigator !== 'undefined' && navigator.onLine === false) || netDown;
/** Encaissement hors connexion possible : démonstration, ou serveur à jour (migration 0040). */
export const offlineReady = () => ui.demo || serverHas('posOffline');

export const OFFLINE_SERVER_UPDATE =
  'Hors connexion : l’encaissement sans internet n’est pas encore activé sur le serveur (la mise à jour de la base, migration 0040, doit d’abord être appliquée). Attendez le retour du réseau pour encaisser.';

/** Vente à mettre en file au lieu de l'envoyer : hors connexion, moyens acceptés, serveur à jour. */
export const shouldQueue = (payments) => isOffline() && offlineReady() && offlineAllowed(payments);
/** Échec réseau pendant l'envoi d'une vente en ligne : la vente part en file (même identifiant). */
export function queueAfterError(err, payments) {
  if (!isTransient(err) || !offlineReady() || !offlineAllowed(payments)) return false;
  netDown = true;
  return true;
}

// ------------------------------------------------------------------ mise en file

/**
 * Vente hors connexion : contrôlée, ajoutée à la file (numéro d'ordre et empreinte locale), stock et
 * totaux mis à jour ; ticket provisoire proposé. Renvoie la vente provisoire.
 */
export async function queueSale(payments, { lines, saleRef, loyalty }) {
  const reg = posRegister();
  const session = ws.currentSession(reg.id);
  const q = refreshPending();
  await offlineQueue().ready;
  const entry = offlineEntry({
    id: saleRef,
    registerId: reg.id,
    sessionId: session.id,
    cashier: user(),
    localAt: nowIso(),
    mode: reg.mode,
    lines,
    payments,
    loyalty,
  });
  const e = await q.add(entry);
  ws.posPending = provisionalSales(q.entries);
  return e;
}

// ------------------------------------------------------------------ envoi

/**
 * Démonstration : serveur simulé, mêmes règles que la base (pos_finalize_sale, migration 0040) : refus si
 * la caisse est clôturée ou l'article absent du catalogue ; prix ou TVA changés dans le catalogue depuis
 * la vente acceptés tels qu'ils figurent sur le ticket remis au client, l'écart étant tracé sur la vente
 * (offline.priceGaps) ; numéro attribué à l'envoi.
 */
async function demoSend(e) {
  if (navigator.onLine === false) throw new Error('Failed to fetch');
  const session = ws.pos.sessions.find((s) => s.id === e.sessionId);
  if (!session || session.closedAt) throw new Error('La caisse n’est pas ouverte');
  const franchise = ws.company.vatRegime === 'franchise';
  const priceGaps = [];
  for (const l of e.lines) {
    const item = (ws.company.catalog || []).find((i) => i.id === l.itemId);
    if (!item) throw new Error(`Article inconnu du catalogue : ${l.label}`);
    const catalogUnitTtc = unitTtcOf(item, { franchise });
    const catalogVatRateBp = franchise ? 0 : item.vatRateBp;
    if (catalogUnitTtc !== l.unitTtc || catalogVatRateBp !== l.vatRateBp)
      priceGaps.push({ itemId: item.id, label: item.label, unitTtc: l.unitTtc, catalogUnitTtc, vatRateBp: l.vatRateBp, catalogVatRateBp });
  }
  const offline = { ...offlineTrace(e), ...(priceGaps.length ? { priceGaps } : {}) };
  const sale = ws.recordSale({ ...e, at: nowIso(), loyaltyRequest: e.loyalty, offline });
  save();
  return sale;
}

async function cloudSend(e) {
  const row = await caisse.finalizeSale({ ...e, offline: offlineTrace(e) });
  const sale = ws.recordSale({ ...row, lines: row.lines, payments: row.payments });
  save();
  return sale;
}

/** Envoi des ventes en attente (dans l'ordre) ; message de synthèse ; affichage mis à jour. */
export async function syncPending({ quiet = false } = {}) {
  if (!ws || (!ui.demo && !cloudState.meta) || ui.posOfflineBoot) return;
  const { q, ready } = offlineQueue();
  await ready;
  if (!q.entries.some((e) => e.status === 'pending')) {
    netDown = false; // rien à envoyer : le prochain échec d'un appel signalera de nouveau la coupure
    return;
  }
  if (navigator.onLine === false || !offlineReady()) return;
  const r = await q.flush(ui.demo ? demoSend : cloudSend, { isTransient });
  netDown = r.stopped;
  ws.posPending = provisionalSales(q.entries);
  if (r.sent.length && !quiet)
    toast(
      `${r.sent.length} vente${r.sent.length > 1 ? 's' : ''} hors connexion envoyée${r.sent.length > 1 ? 's' : ''} : ${r.sent.map((e) => e.number).join(', ')}.`,
    );
  if (r.refused.length)
    toast(
      `${r.refused.length} vente${r.refused.length > 1 ? 's' : ''} hors connexion refusée${r.refused.length > 1 ? 's' : ''} par le serveur : voir « Ventes en attente ».`,
      true,
    );
  if ((r.sent.length || r.refused.length || r.stopped) && location.hash.startsWith('#/caisse')) render();
}

/** Actions manuelles sur une vente refusée (responsable ou caissier) : renvoi, rattachement à la caisse ouverte. */
export async function retryPending(id) {
  const { q } = offlineQueue();
  await q.retry(id, user());
  netDown = false;
  await syncPending();
  render();
}
export async function reattachPending(id) {
  const reg = posRegister();
  const session = reg && ws.currentSession(reg.id);
  const { q } = offlineQueue();
  await q.reattach(id, session?.id, user());
  netDown = false;
  await syncPending();
  render();
}
export const sendNow = async () => {
  netDown = false;
  await syncPending();
  render();
};

export const actionsTable = {
  'pos-offline-send': sendNow,
  'pos-offline-retry': ({ id }) => retryPending(id).catch((err) => toast(err.message, true)),
  'pos-offline-reattach': ({ id }) => reattachPending(id).catch((err) => toast(err.message, true)),
};

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    netDown = false;
    if (location.hash.startsWith('#/caisse')) render();
    syncPending();
  });
  window.addEventListener('offline', () => {
    const st = ui.pos;
    // Paiement par carte pas encore commencé : le dialogue se ferme (la carte exige le réseau).
    if (st?.card?.status === 'starting') st.card = { ...st.card, status: 'failed', error: 'Connexion perdue : la carte exige le réseau.' };
    if (location.hash.startsWith('#/caisse')) render();
  });
  setInterval(() => {
    if (navigator.onLine !== false && queues.size) syncPending({ quiet: false });
  }, RETRY_MS);
}
