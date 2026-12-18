/**
 * État partagé de l'interface : entreprise affichée, écran, mode connecté, formats d'affichage.
 */

import { todayParis } from '../core/dates.js?v=ea23db2';
import { formatEuros } from '../core/money.js?v=ea23db2';
import { getDemo, removeDemo, setDemo } from './demo-store.js?v=ea23db2';

/**
 * Nexus Gestion — interface (lot 1).
 *
 * Design : strictement celui de Nexus RH. La feuille de style (nexus-rh.css), les polices, le logo,
 * les icônes (icons.js) et la structure HTML (#landing-root, #login-root, #app-shell > #sidebar +
 * #main-column > #topbar + #view-root) sont repris à l'identique ; gestion.css n'ajoute que les
 * éléments propres à la comptabilité (facture imprimable, lignes de facture, rapprochement).
 *
 * Toute la logique comptable vit dans core/ (testée sous Node) ; ce fichier affiche et relaie.
 * Deux modes : connecté (Supabase, app/cloud.js) ou démonstration (données fictives locales).
 */

// Erreur renvoyée par Supabase dans l'URL (lien de confirmation expiré ou déjà utilisé) : lue avant
// que supabase-js ne nettoie l'adresse, pour l'expliquer à l'utilisateur au lieu d'un échec muet.
export const URL_AUTH_ERROR = (() => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, '') || window.location.search.replace(/^\?/, ''));
  const code = params.get('error_code') || params.get('error');
  if (!code) return null;
  if (/otp_expired/.test(code)) return 'Ce lien de confirmation a expiré ou a déjà été utilisé. Demandez un nouvel e-mail ci-dessous.';
  return `Le lien n'a pas pu être validé (${params.get('error_description') || code}). Demandez un nouvel e-mail ci-dessous.`;
})();

// Accès à la démonstration enregistrée (tests de bout en bout, captures d'écran) : données locales seulement.
window.nexusDemoStore = { get: getDemo, set: setDemo, remove: removeDemo };

export const PREFS_KEY = 'nexus_gestion_prefs';

export const THEME_KEY = 'nexus_theme';

// même clé que Nexus RH : le choix de thème suit l'utilisateur d'une appli à l'autre
export const CONTACT_EMAIL = 'contact@bertolis.fr';

export const newId = () => crypto.randomUUID();

export let ws = null;

/**
 * Remplace l'entreprise affichée (démonstration, chargement, déconnexion). Couleur des pièces émises
 * (réglage « docColors ») : sans la migration 0042, seul le dirigeant peut l'enregistrer ; pour les
 * autres comptes, une pièce émise reste en bleu marine (core/doc-colors.js).
 */
export const setWs = (next) => {
  ws = next;
  if (ws?.book) Object.defineProperty(ws.book, 'docColorsLocked', { get: () => !canStoreDocColors(), configurable: true });
  return ws;
};

/** Mode connecté : structure en base, file d'envoi, dernier état envoyé. */
export const cloudState = { session: null, meta: null, outbox: null, synced: null, documents: [], emailReady: false, status: { pending: 0, error: null } };

export const freshOnboarding = () => ({
  step: 1,
  // Aucune réponse présélectionnée (micro, TVA, fréquence, nature) : chaque question est posée explicitement.
  data: { fyEnd: `${todayParis().slice(0, 4)}-12-31` },
});

export const ui = {
  screen: 'landing', // landing | login | app
  demo: false,
  booting: true,
  auth: { view: URL_AUTH_ERROR ? 'resend' : 'login', error: URL_AUTH_ERROR || '', info: '', busy: false, email: '' },
  mfa: null,
  mode: 'standard',
  ob: freshOnboarding(),
  draft: null,
  pendingPurchase: null,
  comptaTab: 'balance',
  salesTab: 'factures',
  expensesTab: 'depenses',
  statementBalance: '',
  faqOpen: null,
  pendingEinvoices: [],
};

/**
 * État de l'interface qui ne dépend pas de l'entreprise affichée : écran, connexion, préférences,
 * site public, repères de focus. Tout le reste (brouillons, saisies en cours, onglets, aperçus,
 * listes chargées) appartient à l'entreprise ouverte.
 */
const UI_GLOBAL_KEYS = new Set([
  'screen',
  'demo',
  'booting',
  'bootMessage',
  'auth',
  'mfa',
  'mode',
  'ob',
  'faqOpen',
  'backToFeatures',
  'structures',
  'picking',
  'security',
  'lastScreen',
  'lastLoginScreen',
  'focusTarget',
  'refocus',
  'posOfflineBoot',
  'reloading',
  'backupPaused',
  'sessionError',
  'sessionExpired',
  'signingOut',
]);
const UI_DEFAULTS = { comptaTab: 'balance', salesTab: 'factures', expensesTab: 'depenses', statementBalance: '', draft: null, pendingPurchase: null };

/**
 * Remet à zéro tout l'état de saisie propre à une entreprise (brouillon de facture, nouveau client,
 * facture récurrente, reprise de FEC, factures reçues à vérifier, onglets…). Appelé à la déconnexion,
 * au changement d'entreprise, à la sortie de la démonstration et à l'ouverture d'une autre entreprise :
 * rien de la précédente ne doit rester visible ni être enregistré dans la suivante.
 */
export function resetCompanyUi() {
  for (const key of Object.keys(ui)) if (!UI_GLOBAL_KEYS.has(key)) delete ui[key];
  Object.assign(ui, structuredClone(UI_DEFAULTS), { pendingEinvoices: [] });
}

// Date du jour à Paris (et non en UTC : la veille entre minuit et 1 h ou 2 h du matin).
export const today = () => todayParis();

export const eur = (c) => formatEuros(c || 0);

export const frDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR') : '');

/** Rôle dans l'entreprise (démonstration : tout est permis). Mêmes règles que la base. */
export const isDirigeant = () => ui.demo || (cloudState.role || 'dirigeant') === 'dirigeant';
/** Couleur d'une pièce émise enregistrable : dirigeant, ou serveur avec la migration 0042 (allow-list). */
export const canStoreDocColors = () => ui.demo || isDirigeant() || cloudState.caps?.docColors === true;
/** Émettre, valider, clôturer : dirigeant ou expert-comptable (can_validate). */
export const canValidate = () => ui.demo || ['dirigeant', 'expert'].includes(cloudState.role || 'dirigeant');

export const pct = (bp) => `${(bp / 100).toLocaleString('fr-FR')} %`;
