/**
 * Fonctions qui exigent la migration 0040 (caisse sans internet, alertes par e-mail), 0042 (couleur des
 * pièces émises enregistrable par l'expert-comptable et les collaborateurs) ou 0043 (statut de
 * distribution des e-mails chez Brevo, emailDelivery) : détectées à
 * l'ouverture de l'entreprise (nexus_capabilities). Tant que la migration manque, ces fonctions se
 * désactivent avec un message clair (même modèle que ventes-server.js pour 0039). Un échec réseau
 * passager garde la dernière réponse connue sur cet appareil (la caisse peut s'ouvrir hors connexion).
 */

import * as cloud from './cloud.js?v=8ce4c17';
import { cloudState, ui } from './state.js?v=8ce4c17';

const KEY = 'nexus_capacites_';
const NONE = { posOffline: false, alerts: false, docColors: false, emailDelivery: false };
const missing = (err) => ['42P01', 'PGRST205', 'PGRST202', '42883'].includes(err?.code);

export const SERVER_UPDATE_0040 = {
  alerts:
    'Les alertes par e-mail ne sont pas encore activées sur le serveur : la mise à jour de la base (migration 0040) doit d’abord être appliquée. Vos réglages actuels ne sont pas concernés.',
  posOffline: 'L’encaissement sans internet n’est pas encore activé sur le serveur : la mise à jour de la base (migration 0040) doit d’abord être appliquée.',
};

/** Fonction disponible : démonstration, ou serveur à jour. */
export function serverHas(feature) {
  if (ui.demo) return true;
  return cloudState.caps?.[feature] === true;
}

const remembered = (id) => {
  try {
    return JSON.parse(localStorage.getItem(KEY + id) || 'null');
  } catch {
    return null;
  }
};

/** Détection à l'ouverture d'une entreprise. */
export async function loadCapabilities(structureId) {
  try {
    cloudState.caps = { ...NONE, ...((await cloud.rpc('nexus_capabilities')) || {}) };
  } catch (err) {
    cloudState.caps = !missing(err) && cloud.isTransient(err) ? remembered(structureId) || NONE : NONE;
  }
  try {
    localStorage.setItem(KEY + structureId, JSON.stringify(cloudState.caps));
  } catch {
    // stockage indisponible : détection refaite à chaque ouverture
  }
}
