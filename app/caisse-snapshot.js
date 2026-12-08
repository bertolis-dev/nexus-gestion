/**
 * Ouverture de la caisse sans internet (mode connecté) : une copie des données de l'entreprise est
 * gardée sur l'appareil (IndexedDB) à l'ouverture de l'entreprise et pendant l'utilisation de la caisse.
 * Si la page est rechargée (ou la tablette redémarrée) pendant une coupure, l'écran Caisse s'ouvre à
 * partir de cette copie, en lecture seule pour tout le reste : aucune modification n'est envoyée à la
 * base depuis cette copie (store.js : save) et seules les pages de la caisse sont accessibles ; les
 * ventes partent dans la file hors connexion (caisse-offline.js). Au retour du réseau, la page se
 * recharge normalement et la file est envoyée. Copie effacée à la déconnexion (pas la file des ventes).
 */

import { Workspace } from '../core/workspace.js?v=9e679df';
import { idb } from './caisse-offline.js?v=9e679df';
import * as cloud from './cloud.js?v=9e679df';
import { render } from './render.js?v=9e679df';
import { cloudState, newId, setWs, ui, ws } from './state.js?v=9e679df';

const LAST_STRUCTURE_KEY = 'nexus_gestion_last_structure';
const key = (id) => `poste:${id}`;
let timer = null;

/** Copie des données de l'entreprise ouverte (différée : une seule écriture pour une rafale de ventes). */
export function keepSnapshot({ now = false } = {}) {
  if (ui.demo || ui.posOfflineBoot || !ws || !cloudState.meta || !ws.company.posEnabled) return;
  clearTimeout(timer);
  const write = () => {
    if (!ws || !cloudState.meta) return;
    idb('readwrite', key(cloudState.meta.structureId), {
      savedAt: new Date().toISOString(),
      meta: cloudState.meta,
      role: cloudState.role,
      caps: cloudState.caps,
      state: JSON.parse(JSON.stringify(ws)),
    }).catch(() => {});
  };
  if (now) write();
  else timer = setTimeout(write, 5000);
}

export const dropSnapshots = (structureIds = []) => Promise.all(structureIds.map((id) => idb('readwrite', key(id), undefined).catch(() => {})));

/**
 * Démarrage hors connexion sur l'écran Caisse : copie de la dernière entreprise ouverte. Renvoie vrai
 * si la caisse a pu s'ouvrir ainsi.
 */
export async function bootOfflineCaisse() {
  if (!location.hash.startsWith('#/caisse')) return false;
  let id;
  try {
    id = localStorage.getItem(LAST_STRUCTURE_KEY);
  } catch {
    return false;
  }
  const snap = id && (await idb('readonly', key(id)).catch(() => null));
  if (!snap?.state?.company) return false;
  cloudState.meta = snap.meta;
  cloudState.role = snap.role;
  cloudState.caps = snap.caps || {};
  setWs(new Workspace({ company: snap.state.company, state: snap.state, newId }));
  ui.posOfflineBoot = true;
  ui.booting = false;
  ui.bootMessage = '';
  ui.screen = 'app';
  render();
  const back = () => {
    // Retour du réseau : rechargement normal dès qu'aucun paiement n'est en cours sur l'écran.
    if (document.querySelector('.pos-modal')) return setTimeout(back, 3000);
    location.reload();
  };
  window.addEventListener('online', back, { once: true });
  // Réseau local présent mais service injoignable (aucun événement « online ») : essai toutes les 30 s.
  const probe = setInterval(async () => {
    if (navigator.onLine === false || document.querySelector('.pos-modal')) return;
    try {
      await cloud.listStructures();
      clearInterval(probe);
      back();
    } catch {
      // toujours injoignable : nouvel essai plus tard
    }
  }, 30000);
  return true;
}
