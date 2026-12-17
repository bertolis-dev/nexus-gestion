/**
 * Messages d'erreur toujours en français. Les erreurs techniques (navigateur, réseau, PostgREST,
 * PostgreSQL) arrivent en anglais (« Failed to fetch », « permission denied for table… ») : elles sont
 * traduites en une phrase qui dit quoi faire. Les messages déjà écrits en français par l'application
 * ou par nos fonctions de la base (code P0001) sont gardés tels quels.
 */

export const ERROR_MESSAGES = {
  network: 'Connexion impossible : vérifiez votre accès à internet, puis réessayez.',
  timeout: 'Le serveur met trop de temps à répondre : réessayez dans quelques instants.',
  session: 'Votre session a expiré : reconnectez-vous pour continuer.',
  forbidden: 'Action non autorisée pour votre compte (droits insuffisants).',
  duplicate: 'Cet élément existe déjà : il a peut-être été enregistré deux fois.',
  missing: 'Élément introuvable : il a peut-être été supprimé entre-temps. Rechargez la page.',
  invalid: 'Une valeur n’est pas acceptée par le serveur : vérifiez les montants, les dates et les champs obligatoires.',
  linked: 'Opération impossible : un élément lié est introuvable ou encore utilisé ailleurs.',
  outdated: 'Cette fonction n’est pas encore disponible sur le serveur : réessayez plus tard ou contactez-nous.',
  service: 'Service momentanément indisponible : réessayez dans quelques minutes.',
  storage: 'Le stockage de ce navigateur est plein : libérez de la place ou exportez vos données.',
  generic: 'Opération impossible : une erreur technique est survenue. Réessayez ; si cela se reproduit, contactez-nous.',
};

const NETWORK = /Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|net::ERR_/i;

/** Règles par code (PostgreSQL / PostgREST) puis par texte ; la première qui correspond l'emporte. */
const BY_CODE = [
  [/^42501$/, 'forbidden'],
  [/^23505$/, 'duplicate'],
  [/^23503$/, 'linked'],
  [/^(23514|23502|22\w{3})$/, 'invalid'],
  [/^PGRST116$/, 'missing'],
  [/^(PGRST202|PGRST204|PGRST205|42883|42P01|42703)$/, 'outdated'],
  [/^PGRST30\d$/, 'session'],
  [/^57014$/, 'timeout'],
];
const BY_TEXT = [
  [NETWORK, 'network'],
  [/timeout|timed out|AbortError|canceling statement/i, 'timeout'],
  [/JWT expired|invalid JWT|JWT|refresh token|not authenticated|Auth session missing/i, 'session'],
  [/permission denied|row-level security|not allowed|forbidden|insufficient privilege/i, 'forbidden'],
  [/duplicate key|already exists/i, 'duplicate'],
  [/foreign key/i, 'linked'],
  [/check constraint|not-null constraint|invalid input syntax|out of range|value too long/i, 'invalid'],
  [/multiple \(or no\) rows|no rows|Cannot coerce the result/i, 'missing'],
  [/Could not find the (function|table)|does not exist|schema cache/i, 'outdated'],
  [/QuotaExceeded|quota/i, 'storage'],
  [/Internal Server Error|Service Unavailable|Bad Gateway|Gateway Time-?out|Internal error|upstream/i, 'service'],
];

const FRENCH = /[àâçéèêëîïôûùüœ’«»]|\s:\s|\b(impossible|le|la|les|de|des|du|un|une|est|pas|vous|votre|vos|aucun|aucune|et|ou|au|aux|sur|dans|pour)\b/i;
const ENGLISH =
  /\b(the|is|are|was|not|of|for|to|failed|error|invalid|cannot|could|unexpected|denied|undefined|null|unknown|reading|properties|function|request|response|status)\b/i;

const text = (error) => String(error?.message ?? error?.error_description ?? error?.msg ?? error ?? '').trim();

/** Le message est-il déjà rédigé en français (accents, mots courants) ? */
export function isFrench(message) {
  return FRENCH.test(String(message || ''));
}

/**
 * Message lisible en français pour une erreur quelconque (Error, réponse PostgREST, texte).
 * Un message français qui contient une erreur réseau brute (« PDF impossible : Failed to fetch »)
 * garde son début ; la partie technique est remplacée.
 */
export function frenchError(error) {
  const msg = text(error);
  const code = String(error?.code || '');
  const status = Number(error?.status) || 0;
  if (!msg && !code && !status) return ERROR_MESSAGES.generic;
  // Refus rédigé par nos fonctions de la base ou par l'application : déjà clair.
  if (['P0001', '28000'].includes(code) && msg) return msg;
  if (isFrench(msg) && !NETWORK.test(msg)) return msg;
  if (isFrench(msg))
    return msg.replace(
      /(TypeError:\s*)?(Failed to fetch|NetworkError[^).]*|Load failed|fetch failed|Network request failed)\.?/gi,
      'connexion à internet impossible',
    );
  const byCode = BY_CODE.find(([re]) => re.test(code))?.[1];
  if (byCode) return ERROR_MESSAGES[byCode];
  const byText = BY_TEXT.find(([re]) => re.test(msg))?.[1];
  if (byText) return ERROR_MESSAGES[byText];
  if (status === 401) return ERROR_MESSAGES.session;
  if (status === 403) return ERROR_MESSAGES.forbidden;
  if (status === 404) return ERROR_MESSAGES.missing;
  if (status >= 500) return ERROR_MESSAGES.service;
  // Message anglais inconnu : jamais montré brut. Sinon (nombre, nom propre…), gardé.
  if (!msg || ENGLISH.test(msg)) return ERROR_MESSAGES.generic;
  return msg;
}

/**
 * Panne réseau (connexion coupée, serveur injoignable ou trop lent) : rien n'a été refusé, un nouvel
 * essai au retour du réseau a toutes les chances de réussir.
 */
export function isNetworkError(error) {
  const msg = `${error?.name || ''} ${text(error)}`;
  return NETWORK.test(msg) || /timeout|timed out|Retryable/i.test(msg);
}

/** Délai avant le n-ième nouvel essai automatique (n ≥ 1) : 2 s, 4 s, 8 s… plafonné à 60 s. */
export function retryDelay(attempt, { base = 2000, max = 60000 } = {}) {
  const n = Math.max(1, Math.floor(attempt) || 1);
  return Math.min(max, base * 2 ** (n - 1));
}

/** « Hors connexion : 3 modifications en attente, elles partiront au retour du réseau. » */
export function offlineMessage(pending) {
  const n = Math.max(0, Number(pending) || 0);
  if (n === 0) return 'Hors connexion : vos prochaines modifications partiront au retour du réseau.';
  if (n === 1) return 'Hors connexion : 1 modification en attente, elle partira au retour du réseau.';
  return `Hors connexion : ${n} modifications en attente, elles partiront au retour du réseau.`;
}
