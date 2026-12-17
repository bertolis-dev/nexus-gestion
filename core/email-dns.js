/**
 * Délivrabilité : lecture des enregistrements DNS du domaine d'envoi (SPF, DKIM de Brevo, DMARC) et
 * diagnostic en clair, avec la ligne exacte à recopier chez l'hébergeur du domaine pour corriger le SPF.
 * Fonctions pures : les réponses DNS (format JSON de DNS-over-HTTPS, Google ou Cloudflare) sont lues
 * par l'interface (app/views/email-check.js) et passées ici telles quelles.
 */

/** Mécanisme SPF qui autorise les serveurs de Brevo (l'ancien nom Sendinblue reste valable). */
export const BREVO_SPF = 'include:spf.brevo.com';
const BREVO_INCLUDE = /^\+?include:(spf\.brevo\.com|spf\.sendinblue\.com)\.?$/i;
const ALL = /^([+\-~?]?)all$/i;

/** Domaine d'une adresse e-mail (minuscules), ou '' si l'adresse n'en a pas de valide. */
export function senderDomain(email) {
  const d = String(email || '')
    .trim()
    .toLowerCase()
    .split('@');
  return d.length === 2 && isDomain(d[1]) ? d[1] : '';
}

/** Nom de domaine plausible (au moins un point, caractères admis par le DNS). */
export function isDomain(name) {
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(String(name || ''));
}

/** Noms à interroger (enregistrements TXT ; les CNAME de Brevo sont suivis par le résolveur). */
export function dnsNames(domain) {
  return {
    spf: domain,
    dmarc: `_dmarc.${domain}`,
    brevo1: `brevo1._domainkey.${domain}`,
    brevo2: `brevo2._domainkey.${domain}`,
    mail: `mail._domainkey.${domain}`,
  };
}

/** Texte d'un enregistrement TXT : morceaux entre guillemets recollés (« "v=spf1 …" "…" »), ou texte brut. */
export function unquoteTxt(data) {
  const s = String(data ?? '').trim();
  if (!s.startsWith('"')) return s;
  return [...s.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).join('');
}

/**
 * Réponse JSON de DNS-over-HTTPS → { ok, txt: [textes], cname: [cibles] }. `ok` faux si le résolveur
 * n'a pas pu répondre (code autre que NOERROR ou NXDOMAIN) : le point est alors « non vérifié ».
 */
export function parseDohAnswer(json) {
  const status = json?.Status;
  if (status !== 0 && status !== 3) return { ok: false, txt: [], cname: [] };
  const answers = Array.isArray(json.Answer) ? json.Answer : [];
  return {
    ok: true,
    txt: answers.filter((a) => a.type === 16).map((a) => unquoteTxt(a.data)),
    cname: answers.filter((a) => a.type === 5).map((a) => String(a.data || '').replace(/\.$/, '')),
  };
}

const isSpf = (t) => /^v=spf1(\s|$)/i.test(String(t).trim());
const spfTerms = (record) => String(record).trim().split(/\s+/).slice(1).filter(Boolean);

/**
 * Enregistrement SPF corrigé : mécanismes existants gardés (plusieurs enregistrements fusionnés, sans
 * doublon), « redirect= » transformé en include, Brevo ajouté, et « ~all » à la fin (un serveur non
 * listé est signalé comme suspect plutôt que rejeté d'office).
 */
export function fixedSpf(records = []) {
  const terms = [];
  for (const r of records)
    for (let t of spfTerms(r)) {
      if (ALL.test(t)) continue;
      if (/^redirect=/i.test(t)) t = `include:${t.slice(9)}`;
      if (!terms.some((x) => x.toLowerCase() === t.toLowerCase())) terms.push(t);
    }
  if (!terms.some((t) => BREVO_INCLUDE.test(t))) terms.push(BREVO_SPF);
  return ['v=spf1', ...terms, '~all'].join(' ');
}

const result = (key, label, level, text, fix = null) => ({ key, label, level, text, fix });
const unknown = (key, label) => result(key, label, 'warn', 'Vérification impossible : le service DNS n’a pas répondu. Réessayez dans un instant.');

/** SPF : présent, unique, Brevo autorisé, sévérité de la règle finale. */
export function analyzeSpf(answer) {
  if (!answer?.ok) return unknown('spf', 'SPF');
  const records = answer.txt.filter(isSpf);
  const fix = (value) => ({ type: 'TXT', host: '', value });
  if (!records.length)
    return result('spf', 'SPF', 'error', 'Aucun enregistrement SPF : les messageries ne savent pas que Brevo peut écrire en votre nom.', fix(fixedSpf()));
  if (records.length > 1)
    return result(
      'spf',
      'SPF',
      'error',
      'Plusieurs enregistrements SPF : les messageries les ignorent tous. Gardez-en un seul, celui ci-dessous.',
      fix(fixedSpf(records)),
    );
  const terms = spfTerms(records[0]);
  const all = terms.map((t) => ALL.exec(t)?.[1]).find((q) => q !== undefined);
  const brevo = terms.some((t) => BREVO_INCLUDE.test(t));
  if (all === '+' || all === '')
    return result('spf', 'SPF', 'warn', '« +all » autorise n’importe quel serveur à écrire en votre nom : remplacez-le.', fix(fixedSpf(records)));
  if (brevo) return result('spf', 'SPF', 'ok', 'Brevo est autorisé à envoyer pour votre domaine.');
  if (all === '-')
    return result(
      'spf',
      'SPF',
      'error',
      'Brevo n’est pas autorisé et « -all » demande de rejeter tout autre serveur : vos factures peuvent être refusées ou classées en indésirables.',
      fix(fixedSpf(records)),
    );
  return result('spf', 'SPF', 'warn', 'Brevo n’est pas autorisé dans votre SPF : certaines messageries se méfient de vos e-mails.', fix(fixedSpf(records)));
}

/** Signature DKIM de Brevo : brevo1 et brevo2 (CNAME), ou l'ancienne clé mail._domainkey. */
export function analyzeDkim({ brevo1, brevo2, mail } = {}) {
  const has = (a) => Boolean(a?.ok && (a.cname.length || a.txt.some((t) => /(^|;)\s*p=[A-Za-z0-9+/]/.test(t))));
  const both = has(brevo1) && has(brevo2);
  if (both || has(mail)) return result('dkim', 'Signature DKIM (Brevo)', 'ok', 'Vos e-mails sont signés par Brevo au nom de votre domaine.');
  if (![brevo1, brevo2, mail].some((a) => a?.ok)) return unknown('dkim', 'Signature DKIM (Brevo)');
  if (has(brevo1) || has(brevo2))
    return result(
      'dkim',
      'Signature DKIM (Brevo)',
      'warn',
      'Signature incomplète : brevo1 et brevo2 doivent exister tous les deux (Brevo › Expéditeurs, domaines et IP › Domaines).',
    );
  return result(
    'dkim',
    'Signature DKIM (Brevo)',
    'error',
    'Aucune signature Brevo : authentifiez le domaine dans Brevo (Expéditeurs, domaines et IP › Domaines) et ajoutez les enregistrements indiqués.',
  );
}

/** DMARC : présent, unique, politique lisible. */
export function analyzeDmarc(answer) {
  if (!answer?.ok) return unknown('dmarc', 'DMARC');
  const records = answer.txt.filter((t) => /^v=DMARC1\s*(;|$)/i.test(t.trim()));
  const fix = { type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=none' };
  if (!records.length) return result('dmarc', 'DMARC', 'error', 'Aucun DMARC : Gmail et Yahoo l’exigent. Ajoutez l’enregistrement ci-dessous.', fix);
  if (records.length > 1) return result('dmarc', 'DMARC', 'error', 'Plusieurs DMARC : les messageries les ignorent. Gardez-en un seul.', fix);
  const policy = /(?:^|;)\s*p\s*=\s*([a-z]+)/i.exec(records[0])?.[1]?.toLowerCase();
  if (!['none', 'quarantine', 'reject'].includes(policy))
    return result('dmarc', 'DMARC', 'warn', 'DMARC présent mais sans politique valable (p=none, quarantine ou reject).', fix);
  const meaning = { none: 'surveillance seule', quarantine: 'e-mails douteux en indésirables', reject: 'e-mails douteux refusés' }[policy];
  return result('dmarc', 'DMARC', 'ok', `Présent, politique « ${policy} » (${meaning}).`);
}

/**
 * Diagnostic complet du domaine. `answers` : réponses lues (parseDohAnswer) par nom de dnsNames(),
 * `null` pour une lecture impossible. Renvoie { domain, checks: [SPF, DKIM, DMARC], level } où level est
 * le pire des trois (ok, warn, error).
 */
export function diagnoseDomain(domain, answers = {}) {
  const checks = [analyzeSpf(answers.spf), analyzeDkim(answers), analyzeDmarc(answers.dmarc)];
  const rank = { ok: 0, warn: 1, error: 2 };
  const level = checks.reduce((w, c) => (rank[c.level] > rank[w] ? c.level : w), 'ok');
  return { domain, checks, level };
}

/** Pictogramme d'un niveau (✅ bon, ⚠️ à surveiller, ❌ à corriger). */
export const LEVEL_ICONS = { ok: '✅', warn: '⚠️', error: '❌' };
