/**
 * Lecture d'une facture fournisseur ou d'un ticket de caisse à partir du texte brut rendu par la
 * reconnaissance de caractères (OCR) : fournisseur, SIREN, n° de TVA, date, numéro, totaux TTC et HT,
 * TVA par taux. Moteur pur (aucune dépendance au navigateur) : l'interface ne fait que pré-remplir le
 * formulaire de dépense, l'utilisateur vérifie et valide toujours.
 *
 * Erreurs d'OCR tolérées : O/o lus à la place de 0, l/I/| à la place de 1 dans les nombres, virgule ou
 * point décimal, espaces dans les milliers ou autour de la virgule, « € » collé au montant.
 *
 * Chaque champ est rendu sous la forme { value, confidence } (confiance de 0 à 1) ou null s'il n'a pas
 * été trouvé. Les montants sont en centimes, les taux en points de base (2000 = 20 %).
 */

import { isValidSiren } from './invoices.js?v=bf23008';
import { divRound } from './money.js?v=bf23008';
import { merchantKey, suggestCategory } from './categorization.js?v=bf23008';

/** Taux de TVA français reconnus. */
export const OCR_VAT_RATES = [2000, 1000, 550, 210];

/** Seuil à partir duquel un champ est considéré comme sûr (en dessous : « à vérifier »). */
export const SURE = 0.8;

const MONTHS = {
  janvier: 1,
  janv: 1,
  jan: 1,
  fevrier: 2,
  fevr: 2,
  fev: 2,
  mars: 3,
  avril: 4,
  avr: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  juil: 7,
  aout: 8,
  septembre: 9,
  sept: 9,
  sep: 9,
  octobre: 10,
  oct: 10,
  novembre: 11,
  nov: 11,
  decembre: 12,
  dec: 12,
};

const deaccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Version d'une ligne pour la recherche de mots-clés : minuscules, sans accents, chiffres souvent
 * confondus avec des lettres remplacés (« T0TAL » → « total », « TVA » reste « tva »).
 */
export function keywordLine(line) {
  return deaccent(line.toLowerCase())
    .replace(/0/g, 'o')
    .replace(/[1|]/g, 'l')
    .replace(/[^a-z%€]+/g, ' ')
    .trim();
}

/**
 * Corrige les confusions lettre/chiffre dans les mots qui sont manifestement des nombres (au moins un
 * chiffre et uniquement des chiffres, séparateurs et lettres confondables) : « 1O,5O€ » → « 10,50€ ».
 */
export function fixDigits(line) {
  return line
    .replace(/(\d[\dOo]*)\s*([,.])\s*([\dOo]{2})(?![\p{L}\d])/gu, '$1$2$3') // « 25O , OO » recollé avant correction
    .split(/(\s+)/)
    .map((tok) => (/\d/.test(tok) && /^[\dOoQlI|.,€%:/'+-]+$/.test(tok) ? tok.replace(/[OoQ]/g, '0').replace(/[lI|]/g, '1') : tok))
    .join('')
    .replace(/(^|\s)[lI|](?=\s\d{3}(?:[,.]\d{2}|\s|$))/g, '$11') // « l 250,00 » : chiffre des milliers isolé
    .replace(/(?<![\d,.])(\d+)\s?€\s?(\d{2})(?![\d,.])/g, '$1,$2') // « 12€50 »
    .replace(/(\d)\s*([,.])\s+(\d{2})(?![\d,.])/g, '$1$2$3') // « 12, 50 »
    .replace(/(\d)\s+([,.])(\d{2})(?![\d,.])/g, '$1$2$3'); // « 12 ,50 »
}

const AMOUNT_RE = /(?<![\d.,])(-?)(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)[,.](\d{2})(?![\d%])(?![.,]\d)(?!\s*%)/g;

/** Montants (centimes) d'une ligne déjà corrigée, dans l'ordre. Les pourcentages sont écartés. */
export function amountsIn(line) {
  const out = [];
  for (const m of line.matchAll(AMOUNT_RE)) {
    const cents = Number(m[2].replace(/\D/g, '')) * 100 + Number(m[3]);
    out.push(m[1] ? -cents : cents);
  }
  return out;
}

/** Taux explicites « 20 % », « 5,5% », « 2,10 % » d'une ligne, ramenés aux taux français connus. */
export function ratesIn(line) {
  const out = [];
  for (const m of line.matchAll(/(\d{1,2}(?:[,.]\d{1,2})?)\s*%/g)) {
    const bp = Math.round(Number(m[1].replace(',', '.')) * 100);
    if (OCR_VAT_RATES.includes(bp) && !out.includes(bp)) out.push(bp);
  }
  return out;
}

/** Date ISO (aaaa-mm-jj) si le jour existe, sinon null. */
function isoDate(y, m, d) {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Dates d'une ligne : jj/mm/aaaa, jj-mm-aa, jj.mm.aaaa, aaaa-mm-jj, « 12 mars 2026 », « 1er avril 2026 ». */
export function datesIn(line) {
  const out = [];
  const fixed = fixDigits(line);
  for (const m of fixed.matchAll(/(?<!\d)(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4}|\d{2})(?!\d)/g)) {
    const d = isoDate(Number(m[3]), Number(m[2]), Number(m[1]));
    if (d) out.push(d);
  }
  for (const m of fixed.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
    const d = isoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (d) out.push(d);
  }
  for (const m of deaccent(fixed.toLowerCase()).matchAll(/(?<!\d)(\d{1,2})(?:er)?\s+([a-z]{3,9})\.?\s+(\d{4})(?!\d)/g)) {
    const month = MONTHS[m[2]];
    const d = month && isoDate(Number(m[3]), month, Number(m[1]));
    if (d) out.push(d);
  }
  return out;
}

// ------------------------------------------------------------------ fournisseur

const LEGAL_FORM = /\b(sas|sasu|sarl|eurl|sa|sci|snc|selarl|scop|ei|eirl)\b/;
const NOT_A_NAME =
  /^(facture|fact|ticket|avoir|devis|bon|recu|note|bienvenue|merci|date|tel|telephone|fax|mail|email|www|http|siret|siren|tva|n|no|page|client|caisse|magasin|vendeur|adresse|rcs|ape|naf|capital|horaires|ouvert|duplicata|copie|carte)\b/;
const ADDRESS = /\b(rue|av|avenue|bd|boulevard|place|chemin|allee|route|impasse|quai|cours|zi|za|zac|lieu dit|bp|cedex)\b/;
const BUYER_HEADER = /\b(client|facture a|factur[ee] a|destinataire|adresse de livraison|livre a|adresse de facturation)\b/;

/** La ligne peut-elle être le nom du fournisseur ? */
function nameCandidate(line) {
  const kw = keywordLine(line);
  const letters = (line.match(/\p{L}/gu) || []).length;
  const digits = (line.match(/\d/g) || []).length;
  if (letters < 3 || digits > letters) return false;
  if (NOT_A_NAME.test(kw) || ADDRESS.test(kw)) return false;
  if (/\b\d{5}\b/.test(line) || /@|www\.|https?:|\.(fr|com|net)\b/i.test(line)) return false;
  if (/(\+33|\b0)\s?[1-9](?:[\s.-]?\d{2}){4}/.test(line) || datesIn(line).length) return false;
  return true;
}

const cleanName = (s) =>
  s
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, 60);

/** Fournisseur déjà connu dont le nom figure dans le texte (le plus long l'emporte). */
function knownSupplierIn(text, knownSuppliers) {
  const hay = ` ${merchantKey(text.replace(/\n/g, ' '))} `;
  // merchantKey ne garde que trois mots : on compare au texte entier débarrassé des chiffres.
  const flat = ` ${deaccent(text.toLowerCase())
    .replace(/[^a-z]+/g, ' ')
    .trim()} `;
  let best = null;
  for (const name of knownSuppliers) {
    const key = merchantKey(name);
    if (key.length < 3) continue;
    if ((flat.includes(` ${key} `) || hay.includes(` ${key} `)) && (!best || key.length > merchantKey(best).length)) best = name;
  }
  return best;
}

/** SIREN valides cités (SIREN, SIRET, RCS, n° de TVA FR), hors celui de l'entreprise elle-même. */
function sirensIn(lines, ownSiren) {
  const found = [];
  const push = (siren, confidence, vatNumber) => {
    if (siren === ownSiren || !isValidSiren(siren)) return;
    const known = found.find((f) => f.siren === siren);
    if (!known) found.push({ siren, confidence, vatNumber });
    else if (vatNumber) known.vatNumber = vatNumber;
  };
  for (const raw of lines) {
    const line = fixDigits(raw);
    const kw = keywordLine(raw);
    if (/\b(siret|siren|rcs)\b/.test(kw)) {
      for (const m of line.matchAll(/\d[\d .]{8,20}\d/g)) {
        const digits = m[0].replace(/\D/g, '');
        if (digits.length === 14 || digits.length === 9) push(digits.slice(0, 9), 0.95);
      }
    }
    for (const m of raw.matchAll(/\bFR\s?([0-9A-Z]{2})\s?([0-9OolI|]{3}\s?[0-9OolI|]{3}\s?[0-9OolI|]{3})\b/g)) {
      const fix = (s) => s.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/\s/g, '');
      const key = fix(m[1]);
      const siren = fix(m[2]);
      if (/^\d{2}$/.test(key) && Number(key) === (12 + 3 * (Number(siren) % 97)) % 97) push(siren, 0.95, `FR${key}${siren}`);
    }
  }
  return found;
}

/** Nom, SIREN et n° de TVA du fournisseur. */
function readSupplier(lines, text, { knownSuppliers, ownSiren }) {
  const sirens = sirensIn(lines, ownSiren);
  const siren = sirens[0] ? { value: sirens[0].siren, confidence: sirens[0].confidence } : null;
  const vat = sirens.find((s) => s.vatNumber);
  const vatNumber = vat ? { value: vat.vatNumber, confidence: 0.95 } : null;
  const known = knownSupplierIn(text, knownSuppliers);
  if (known) return { supplier: { value: known, confidence: 0.95 }, siren, vatNumber };
  for (const line of lines.slice(0, 8)) {
    if (BUYER_HEADER.test(keywordLine(line))) break;
    if (!nameCandidate(line)) continue;
    const value = cleanName(line);
    if (value.length < 3) continue;
    return { supplier: { value, confidence: LEGAL_FORM.test(keywordLine(line)) ? 0.8 : 0.6 }, siren, vatNumber };
  }
  return { supplier: null, siren, vatNumber };
}

// ------------------------------------------------------------------ date et numéro

/** Date de la facture : les mots « date », « facture du », « émise le » la désignent ; l'échéance est écartée. */
function readDate(lines, today) {
  let best = null;
  lines.forEach((line, i) => {
    const kw = keywordLine(line);
    for (const value of datesIn(line)) {
      let confidence = 0.6;
      if (/\b(date de facture|date facture|date d emission|facture du|emise le|date de la facture)\b/.test(kw)) confidence = 0.95;
      else if (/\b(echeance|echu|limite|avant le|livraison|valable|validite|periode|expire|naissance|au)\b/.test(kw)) confidence = 0.3;
      else if (/\bdate\b|\ble\b/.test(kw)) confidence = 0.85;
      else if (/\d{1,2}[:h]\d{2}/.test(line)) confidence = 0.75; // ticket : date suivie de l'heure
      if (today && value > today) confidence = Math.min(confidence, 0.4);
      if (!best || confidence > best.confidence || (confidence === best.confidence && i < best.i)) best = { value, confidence, i };
    }
  });
  return best && { value: best.value, confidence: best.confidence };
}

const NUMBER_EXCLUDED =
  /\b(tva|siret|siren|client|commande|cde|tel|telephone|compte|iban|bic|rcs|ape|naf|agrement|lot|carte|tpe|terminal|caisse|magasin|vendeur|page|siege|identifiant)\b/;

const NUMBER_RES = [
  /(facture|fact\.?|invoice|avoir|ticket|re[çc]u|bon)?\s*(?:\bn\s?[°ºo]\.?|\bnum[ée]ro|#|\br[ée]f\.?(?:[ée]rence)?)\s*(?:de\s+(?:facture|ticket)\s*)?:?\s*([A-Z0-9][A-Z0-9\-/_.]*)/gi,
  /(facture|avoir|ticket)\s*:?\s+([A-Z]{0,5}[-/]?\d[A-Z0-9\-/_.]*)/gi,
];

/** Numéro de la facture (ou du ticket). */
function readNumber(lines) {
  let best = null;
  for (const raw of lines) {
    const line = raw.replace(/(?<=[\d/-])[Oo](?=[\d/-]|$)|(?<=\d)[Oo]|[Oo](?=\d)/g, '0');
    for (const m of NUMBER_RES.flatMap((re) => [...line.matchAll(re)])) {
      // Mot qui précède l'étiquette (« SIRET n° », « Client n° ») et étiquette elle-même.
      const previous = line.slice(0, m.index).trim().split(/\s+/).at(-1) || '';
      const before = keywordLine(`${previous} ${m[0].slice(0, m[0].length - m[2].length)}`);
      if (NUMBER_EXCLUDED.test(before)) continue;
      const value = m[2].replace(/[.\-/_]+$/, '');
      if (!/\d/.test(value) || value.length < 2 || datesIn(value).length) continue;
      const label = (m[1] || '').toLowerCase();
      let confidence = 0.55;
      if (/^(facture|fact|invoice|avoir)/.test(label) || /\bfacture\b/.test(before)) confidence = 0.9;
      else if (label) confidence = 0.75;
      if (!best || confidence > best.confidence) best = { value, confidence };
    }
  }
  return best;
}

// ------------------------------------------------------------------ montants

const tolerance = (base) => Math.max(2, Math.round(Math.abs(base) / 2000));
const vatOf = (base, rateBp) => divRound(base * rateBp, 10000);

/** Base, TVA et TTC d'une ligne de TVA au taux donné, d'après la cohérence des montants. */
function vatTriple(amounts, rateBp, hasKeyword) {
  const a = amounts.filter((x) => x > 0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      if (i === j || a[j] >= a[i] || Math.abs(vatOf(a[i], rateBp) - a[j]) > tolerance(a[i])) continue;
      const ttc = a.find((t, k) => k !== i && k !== j && Math.abs(t - (a[i] + a[j])) <= 1);
      return { base: a[i], vat: a[j], ttc: ttc ?? a[i] + a[j], full: ttc !== undefined };
    }
  }
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      if (i === j || a[j] <= a[i]) continue;
      // Base et TTC : la TVA est la différence.
      if (Math.abs(vatOf(a[i], rateBp) - (a[j] - a[i])) <= tolerance(a[i])) return { base: a[i], vat: a[j] - a[i], ttc: a[j], full: true };
    }
  }
  if (a.length === 1 && hasKeyword) return { base: divRound(a[0] * 10000, rateBp), vat: a[0], ttc: null, full: false, estimated: true };
  return null;
}

/** Lignes de TVA : « TVA 20 % 3,90 », tableaux « 20,00 % 16,25 3,25 19,50 », taux écrit sans « % ». */
function readVatLines(fixedLines) {
  const byRate = new Map();
  fixedLines.forEach((line, i) => {
    const kw = keywordLine(line);
    const hasKeyword = /\b(tva|t v a|taxe|taux)\b/.test(kw);
    if (/\b(total ttc|net a payer|a payer)\b/.test(kw)) return;
    let amounts = amountsIn(line);
    // « TVA (20 %) » puis le montant seul sur la ligne suivante (mise en page en colonnes).
    if (!amounts.length && hasKeyword && amountAt(fixedLines, i) !== null) amounts = [amountAt(fixedLines, i)];
    let rates = ratesIn(line).map((r) => ({ r, amounts }));
    // Taux sans « % » (« TVA 20,00 16,25 3,25 ») : retenu seulement si les autres montants le confirment.
    if (!rates.length && hasKeyword)
      rates = amounts
        .filter((x) => OCR_VAT_RATES.includes(x))
        .map((r) => ({ r, amounts: amounts.filter((x, k) => k !== amounts.indexOf(r)) }))
        .filter(({ r, amounts: rest }) => rest.length >= 2 && vatTriple(rest, r, false));
    if (rates.length !== 1) return;
    const { r, amounts: rest } = rates[0];
    const t = vatTriple(rest, r, hasKeyword);
    if (!t) return;
    const prev = byRate.get(r);
    if (!prev || (t.full && !prev.full) || (prev.estimated && !t.estimated)) byRate.set(r, { rateBp: r, ...t });
  });
  return [...byRate.values()].sort((x, y) => y.base - x.base);
}

/** Montant d'une ligne à mot-clé : le dernier de la ligne, sinon le premier de la ligne suivante. */
function amountAt(fixedLines, i) {
  const own = amountsIn(fixedLines[i]);
  if (own.length) return own.at(-1);
  const next = fixedLines[i + 1];
  // Ligne suivante retenue seulement si elle ne porte qu'un montant (pas une ligne d'un tableau de TVA).
  if (next && !/[a-z]{3}|%/i.test(next.replace(/eur|ttc|€/gi, '')) && amountsIn(next).length === 1) return amountsIn(next)[0];
  return null;
}

/** Candidats pour un total (TTC, HT ou TVA) : { value, confidence, i }. */
function totalCandidates(fixedLines, scorer) {
  const out = [];
  fixedLines.forEach((line, i) => {
    const confidence = scorer(keywordLine(line));
    if (!confidence) return;
    const value = amountAt(fixedLines, i);
    if (value !== null && value > 0) out.push({ value, confidence, i });
  });
  return out;
}

const ttcScore = (kw) => {
  if (/\b(sous total|rendu|remise|economie|acompte|deja regle|fidelite|points)\b/.test(kw)) return 0;
  if (/\b(net a payer|total t ?t ?c|montant t ?t ?c|total a payer|reste a payer|total facture)\b/.test(kw)) return 0.9;
  if (/\b(ht|h t|hors tax\w*|tva)\b/.test(kw)) return 0;
  if (/\b(a payer|total eur|total €|montant du)\b/.test(kw) || /^total €/.test(kw)) return 0.8;
  if (/\btota[li]\b/.test(kw)) return 0.65;
  return 0;
};
const htScore = (kw) => {
  if (/\b(ttc|t t c)\b/.test(kw) || /\bsous total\b/.test(kw)) return 0;
  if (/\b(total h ?t|montant h ?t|total hors tax\w*|base h ?t)\b/.test(kw)) return 0.85;
  if (/\b(ht|h t|hors tax\w*)\b/.test(kw) && !/%/.test(kw)) return 0.7;
  return 0;
};
const vatTotalScore = (kw) => (/\b(total t ?v ?a|montant t ?v ?a|total taxes?)\b/.test(kw) && !/%/.test(kw) ? 0.85 : 0);
const PAYMENT = /\b(cb|carte|carte bancaire|especes|cheque|visa|mastercard|paiement|regle|sans contact|montant reel)\b/;

const best = (list) => list.reduce((b, c) => (!b || c.confidence > b.confidence || (c.confidence === b.confidence && c.i > b.i) ? c : b), null);
const field = (value, confidence) => (value === null || value === undefined ? null : { value, confidence: Math.round(confidence * 100) / 100 });

/** Taux le plus proche de TVA / HT (à 0,3 point près), ou null. */
function inferRate(ht, vat) {
  if (!(ht > 0) || vat < 0) return null;
  const r = (vat * 10000) / ht;
  return OCR_VAT_RATES.find((x) => Math.abs(x - r) <= 30) ?? null;
}

/** Totaux, TVA par taux et contrôle de cohérence (HT + TVA ≈ TTC). */
function readAmounts(fixedLines) {
  const warnings = [];
  let vatLines = readVatLines(fixedLines);
  const ttcs = totalCandidates(fixedLines, ttcScore);
  const hts = totalCandidates(fixedLines, htScore);
  const vatTotals = totalCandidates(fixedLines, vatTotalScore);
  const payments = new Set(totalCandidates(fixedLines, (kw) => (PAYMENT.test(kw) ? 0.5 : 0)).map((c) => c.value));
  const sumBase = vatLines.reduce((s, l) => s + l.base, 0);
  const sumVat = vatLines.reduce((s, l) => s + l.vat, 0);

  // TTC : celui qui égale la somme des bases et de la TVA lues l'emporte, puis le mot-clé le plus net.
  let ttc = vatLines.length && ttcs.find((c) => Math.abs(c.value - (sumBase + sumVat)) <= vatLines.length + 1);
  ttc = ttc ? { ...ttc, confidence: 0.95 } : best(ttcs);
  if (ttc && payments.has(ttc.value)) ttc = { ...ttc, confidence: Math.max(ttc.confidence, 0.85) };
  if (!ttc && payments.size) ttc = { value: Math.max(...payments), confidence: 0.5 };
  // Un total n'est « lu » que s'il vient de la pièce ; un total déduit des deux autres ne prouve rien.
  let ht = best(hts);
  if (!ht && vatLines.length && vatLines.every((l) => !l.estimated)) ht = { value: sumBase, confidence: 0.7 };
  let totalVat = best(vatTotals);
  if (vatLines.length) totalVat = { value: sumVat, confidence: Math.max(totalVat?.confidence || 0, vatLines.some((l) => l.estimated) ? 0.5 : 0.75) };
  const readAll = Boolean(ttc && ht && totalVat);

  // Aucune ligne de TVA détaillée : taux déduit des totaux.
  if (!vatLines.length) {
    const base = ht?.value ?? (ttc && totalVat ? ttc.value - totalVat.value : null);
    const vat = totalVat?.value ?? (ttc && ht ? ttc.value - ht.value : null);
    const r = base !== null && vat !== null ? inferRate(base, vat) : null;
    if (r) vatLines = [{ rateBp: r, base, vat, full: true }];
  }
  const vat = totalVat?.value ?? vatLines[0]?.vat;
  if (!ht && ttc && vat !== undefined) ht = { value: ttc.value - vat, confidence: 0.6 };
  if (!ttc && ht && vat !== undefined) ttc = { value: ht.value + vat, confidence: 0.6 };
  if (!totalVat && vat !== undefined) totalVat = { value: vat, confidence: 0.6 };

  let consistent = null;
  if (readAll) {
    consistent = Math.abs(ht.value + totalVat.value - ttc.value) <= Math.max(2, vatLines.length + 1);
    if (!consistent) {
      warnings.push('Les montants lus ne concordent pas (HT + TVA ≠ TTC) : vérifiez le total et le taux de TVA.');
      ttc = { ...ttc, confidence: Math.min(ttc.confidence, 0.5) };
      ht = { ...ht, confidence: Math.min(ht.confidence, 0.5) };
    } else {
      ttc = { ...ttc, confidence: Math.max(ttc.confidence, 0.9) };
      ht = { ...ht, confidence: Math.max(ht.confidence, 0.9) };
      totalVat = { ...totalVat, confidence: Math.max(totalVat.confidence, 0.9) };
    }
  }
  const main = vatLines[0];
  let rateConfidence = main ? (consistent ? 0.9 : main.full ? 0.75 : 0.55) : 0;
  if (vatLines.length > 1) {
    rateConfidence = Math.min(rateConfidence, 0.6);
    warnings.push('Plusieurs taux de TVA sur cette pièce : vérifiez la ventilation proposée.');
  }
  return {
    totalTtc: ttc && field(ttc.value, ttc.confidence),
    totalHt: ht && field(ht.value, ht.confidence),
    totalVat: totalVat && field(totalVat.value, totalVat.confidence),
    vatRateBp: main ? field(main.rateBp, rateConfidence) : null,
    vatLines: vatLines.map(({ rateBp, base, vat: v }) => ({ rateBp, base, vat: v })),
    consistent,
    warnings,
  };
}

// ------------------------------------------------------------------ point d'entrée

/**
 * Champs lus dans le texte d'une facture ou d'un ticket.
 * @param {string} text texte brut de l'OCR
 * @param {{knownSuppliers?: string[], ownSiren?: string, today?: string}} opts fournisseurs déjà
 *   enregistrés (leur orthographe est reprise), SIREN de l'entreprise (jamais pris pour celui du
 *   fournisseur), date du jour (une date future est douteuse)
 */
export function extractInvoice(text, { knownSuppliers = [], ownSiren = '', today = '' } = {}) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const joined = lines.join('\n');
  const fixedLines = lines.map(fixDigits);
  let amounts = readAmounts(fixedLines);
  let docType = lines.slice(0, 15).some((l) => /\bavoir\b/.test(keywordLine(l))) ? field('credit', 0.8) : null;
  // Avoir photographié : montants imprimés en négatif (« -120,00 »), ignorés par la lecture des totaux.
  // Relus en valeur absolue ; la pièce est alors un avoir (saisi en positif, type « Avoir »).
  if (!amounts.totalTtc && fixedLines.some((l) => amountsIn(l).some((a) => a < 0))) {
    const abs = readAmounts(fixedLines.map((l) => l.replace(/(^|[\s(:€])-\s?(?=\d)/g, '$1')));
    if (abs.totalTtc) {
      amounts = abs;
      docType = docType || field('credit', 0.7);
    }
  }
  const result = {
    ...readSupplier(lines, joined, { knownSuppliers, ownSiren }),
    date: readDate(lines, today),
    number: readNumber(lines),
    docType,
    ...amounts,
  };
  if (!result.totalTtc) result.warnings.push('Montant total introuvable : saisissez-le.');
  return result;
}

/** Les champs dont la confiance est sous le seuil (à faire vérifier par l'utilisateur). */
export function fieldsToCheck(result) {
  return ['supplier', 'date', 'number', 'totalTtc', 'vatRateBp'].filter((k) => !result[k] || result[k].confidence < SURE);
}

/**
 * Catégorie proposée pour le fournisseur lu : celle de sa dernière dépense, sinon la règle apprise en
 * banque (core/categorization.js). null si rien n'est connu.
 */
export function suggestExpenseCategory(supplierName, { purchases = [], rules = [] } = {}) {
  const key = merchantKey(supplierName);
  if (!key) return null;
  const last = [...purchases].reverse().find((p) => merchantKey(p.supplier?.name) === key && p.lines?.length);
  if (last) return { categoryId: last.lines[0].categoryId, vatRateBp: last.lines[0].vatRateBp, source: 'dépense précédente' };
  const rule = suggestCategory(rules, { label: supplierName, amount: -1 });
  return rule ? { categoryId: rule.categoryId, vatRateBp: rule.vatRateBp, source: 'banque' } : null;
}
