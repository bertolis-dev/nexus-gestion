/**
 * Bons de commande et de livraison, signature des devis en ligne : ces fonctions exigent la mise à jour
 * de la base (migration 0039). En mode connecté, l'application la détecte à l'ouverture de l'entreprise
 * (ventes_capabilities) et, tant qu'elle manque, désactive proprement ces fonctions avec un message clair.
 * La démonstration (données locales) les propose toujours, sauf la signature en ligne (lien public).
 */

import * as cloud from './cloud.js?v=1dc2b5f';
import { cloudState, ui } from './state.js?v=1dc2b5f';

export const SERVER_UPDATE = {
  orders:
    'Les bons de commande et de livraison ne sont pas encore activés sur le serveur : la mise à jour de la base (migration 0039) doit d’abord être appliquée. Vos factures et devis ne sont pas concernés.',
  signatures:
    'La signature des devis en ligne n’est pas encore activée sur le serveur : la mise à jour de la base (migration 0039) doit d’abord être appliquée. En attendant, imprimez le devis ou envoyez le lien de l’espace client (fiche client).',
};

/** Fonction disponible : démonstration (bons seulement) ou serveur à jour. */
export function serverReady(feature) {
  if (ui.demo) return feature === 'orders';
  return cloudState.ventes?.[feature] === true;
}

/**
 * Détection à l'ouverture d'une entreprise : rien d'activé si la migration 0039 manque ou si l'appel
 * échoue. Envoi direct du devis par e-mail (migration 0041, quote_email_capabilities) : sans elle, le
 * devis s'envoie par la messagerie de l'utilisateur (PDF à joindre).
 */
export async function loadVentesCapabilities() {
  const ventes = await cloud.ventesCapabilities().catch(() => ({ orders: false, signatures: false }));
  const quote = await cloud.rpc('quote_email_capabilities').catch(() => null);
  cloudState.ventes = { ...ventes, quoteEmail: quote?.quoteEmail === true, quoteLink: quote?.quoteLink === true };
}

/** Adresse de la page de signature : le secret est dans le fragment (#), jamais envoyé dans une adresse ni un journal. */
export const signatureUrl = (token) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}signature-devis.html#${token}`;

/** Date et heure d'acceptation, à l'heure de Paris. */
export const parisDateTime = (iso) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
