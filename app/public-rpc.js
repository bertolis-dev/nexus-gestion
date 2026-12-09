/**
 * Pages publiques autonomes (signature d'un devis, espace client, désinscription des alertes) : appel
 * d'une fonction de la base avec la clé publique, et erreurs toujours expliquées en clair. Les messages
 * techniques anglais (« Failed to fetch », messages PostgREST) ne sont jamais montrés au client.
 */

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js?v=db4e67d';

export const PUBLIC_MESSAGES = {
  fr: {
    network: 'Connexion impossible : vérifiez votre accès à internet, puis réessayez.',
    invalid: 'Ce lien n’est pas valide ou a expiré : demandez-en un nouveau à votre fournisseur.',
    service: 'Service momentanément indisponible : réessayez dans quelques minutes.',
  },
  en: {
    network: 'Unable to connect: check your internet access, then try again.',
    invalid: 'This link is invalid or has expired: please ask your supplier for a new one.',
    service: 'Service temporarily unavailable: please try again in a few minutes.',
  },
};

/**
 * Message à afficher pour une réponse en erreur. Les refus écrits par nos fonctions (raise exception,
 * codes P0001 et 28000) sont déjà en français et gardés tels quels ; le reste est traduit.
 */
export function publicErrorMessage(status, body, messages = PUBLIC_MESSAGES.fr) {
  // Message écrit en français par nos fonctions : code P0001 / 28000, ou accents (les messages techniques
  // de PostgreSQL et PostgREST sont en anglais, sans accent).
  if (body?.message && (['P0001', '28000'].includes(body.code) || /[àâçéèêëîïôûùüœ’]/i.test(body.message))) return body.message;
  if (status === 400 || status === 401 || status === 403 || /^(22|42501|PGRST3)/.test(body?.code || '')) return messages.invalid;
  return messages.service;
}

export async function publicRpc(fn, args, messages = PUBLIC_MESSAGES.fr) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch {
    throw new Error(messages.network);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(publicErrorMessage(res.status, body, messages));
  return body;
}
