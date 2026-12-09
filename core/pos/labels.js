/**
 * Codes-barres dessinés en SVG pur (étiquettes d'articles, cartes de fidélité) : EAN-13 pour les codes
 * de 13 chiffres à clé correcte (ou 12 chiffres, clé calculée), Code 128 pour tout autre code (lettres,
 * longueurs libres). Codes internes : EAN-13 commençant par 20 (plage 20 à 29 réservée par GS1 à la
 * circulation restreinte, jamais attribuée à un fabricant ; 29 est gardé pour les cartes de fidélité).
 */

import { gtinCheckOk, normalizeBarcode } from './barcode.js?v=1dc2b5f';
import { ean13CheckDigit } from './loyalty.js?v=1dc2b5f';

export class LabelError extends Error {}

// EAN-13 : jeux A (impair), B (pair) et C (partie droite), 7 modules par chiffre.
const EAN_A = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_B = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_C = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
// Premier chiffre (non dessiné) : choix A/B des six chiffres de gauche.
const EAN_PARITY = ['AAAAAA', 'AABABB', 'AABBAB', 'AABBBA', 'ABAABB', 'ABBAAB', 'ABBBAA', 'ABABAB', 'ABABBA', 'ABBABA'];

/** Code EAN-13 complet (12 chiffres : clé ajoutée ; 13 chiffres : clé vérifiée). */
export function ean13Code(raw) {
  const code = String(raw ?? '').replace(/\s+/g, '');
  if (/^\d{12}$/.test(code)) return code + ean13CheckDigit(code);
  if (/^\d{13}$/.test(code) && gtinCheckOk(code)) return code;
  throw new LabelError('EAN-13 : 12 ou 13 chiffres, clé de contrôle correcte.');
}

/** Motif EAN-13 : 95 modules (« 1 » barre, « 0 » espace), gardes comprises. */
export function ean13Modules(raw) {
  const code = ean13Code(raw);
  const d = [...code].map(Number);
  const parity = EAN_PARITY[d[0]];
  const left = d.slice(1, 7).map((n, i) => (parity[i] === 'A' ? EAN_A : EAN_B)[n]);
  const right = d.slice(7).map((n) => EAN_C[n]);
  return `101${left.join('')}01010${right.join('')}101`;
}

// Code 128 : largeurs (barre, espace, barre…) des 107 symboles ; 103-105 départs A/B/C, 106 arrêt.
// prettier-ignore
const C128 = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
export const CODE128_PATTERNS = C128;
const START_B = 104;
const START_C = 105;
const STOP = 106;

/**
 * Valeurs Code 128 d'un texte (ASCII 32 à 126) : jeu C (deux chiffres par symbole) pour un code tout en
 * chiffres de longueur paire, jeu B sinon ; clé = (départ + Σ valeur × rang) modulo 103.
 */
export function code128Values(text) {
  const s = String(text ?? '');
  if (!s.length || s.length > 48 || !/^[\x20-\x7e]+$/.test(s)) throw new LabelError('Code 128 : 1 à 48 caractères imprimables.');
  const values =
    /^\d+$/.test(s) && s.length % 2 === 0 && s.length >= 4 ? [START_C, ...s.match(/\d\d/g).map(Number)] : [START_B, ...[...s].map((c) => c.charCodeAt(0) - 32)];
  const check = values.reduce((t, v, i) => t + v * (i || 1), 0) % 103;
  return [...values, check, STOP];
}

/** Motif Code 128 en modules (« 1 » barre, « 0 » espace). */
export function code128Modules(text) {
  return code128Values(text)
    .map((v) => [...C128[v]].map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w))).join(''))
    .join('');
}

/** Symbologie retenue pour un code : EAN-13 s'il en est un valide, sinon Code 128. */
export function symbologyOf(raw) {
  const code = normalizeBarcode(raw);
  return /^\d{13}$/.test(code) && gtinCheckOk(code) ? 'ean13' : 'code128';
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Barres d'un motif : un rectangle par suite de « 1 ». */
function bars(modules, x0, height, y0 = 0) {
  const out = [];
  for (let i = 0; i < modules.length;) {
    if (modules[i] !== '1') {
      i++;
      continue;
    }
    let j = i;
    while (modules[j] === '1') j++;
    out.push(`<rect x="${x0 + i}" y="${y0}" width="${j - i}" height="${height}"/>`);
    i = j;
  }
  return out.join('');
}

/**
 * Code-barres en SVG (unités = modules, mis à l'échelle par la largeur CSS). Zones blanches de 11
 * modules (EAN) ou 10 (Code 128) de chaque côté, texte lisible sous les barres.
 * @returns {string} balise <svg> autonome, avec role="img" et une description pour les lecteurs d'écran
 */
export function barcodeSvg(raw, { height = 50 } = {}) {
  const code = normalizeBarcode(raw);
  const kind = symbologyOf(code);
  const label = `Code-barres ${kind === 'ean13' ? 'EAN-13' : 'Code 128'} ${code}`;
  if (kind === 'ean13') {
    const m = ean13Modules(code);
    const quiet = 11;
    const w = quiet * 2 + m.length;
    // Gardes (début, milieu, fin) plus longues que les barres de données, comme sur un vrai EAN-13.
    const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
    const data = [...m].map((c, i) => (guard.has(i) ? '0' : c)).join('');
    const guards = [...m].map((c, i) => (guard.has(i) ? c : '0')).join('');
    const text = `<text x="${quiet - 2}" y="${height + 9}" text-anchor="end">${code[0]}</text><text x="${quiet + 3 + 21}" y="${height + 9}" text-anchor="middle">${code.slice(1, 7)}</text><text x="${quiet + 50 + 21}" y="${height + 9}" text-anchor="middle">${code.slice(7)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="barcode" viewBox="0 0 ${w} ${height + 11}" role="img" aria-label="${esc(label)}"><rect width="${w}" height="${height + 11}" fill="#fff"/><g fill="#000">${bars(data, quiet, height - 5)}${bars(guards, quiet, height)}</g><g font-family="monospace" font-size="9" fill="#000">${text}</g></svg>`;
  }
  const m = code128Modules(code);
  const quiet = 10;
  const w = quiet * 2 + m.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="barcode" viewBox="0 0 ${w} ${height + 11}" role="img" aria-label="${esc(label)}"><rect width="${w}" height="${height + 11}" fill="#fff"/><g fill="#000">${bars(m, quiet, height - 4)}</g><text x="${w / 2}" y="${height + 7}" text-anchor="middle" font-family="monospace" font-size="9" fill="#000">${esc(code)}</text></svg>`;
}

/** Prochain code interne EAN-13 (20 + 10 chiffres + clé), non utilisé par le catalogue. */
export function nextInternalEan(catalog = []) {
  const used = catalog.map((i) => i.barcode).filter((b) => /^20\d{11}$/.test(b || ''));
  const max = used.reduce((m, b) => Math.max(m, Number(b.slice(2, 12))), 0);
  if (max >= 9999999999) throw new LabelError('Plus aucun code interne disponible.');
  const body = `20${String(max + 1).padStart(10, '0')}`;
  return body + ean13CheckDigit(body);
}

/**
 * Planche d'étiquettes : une entrée par étiquette à imprimer (article répété selon la quantité
 * demandée, 0 à 500 par article), articles sans code ignorés.
 * @param {{ itemId: string, qty: number }[]} wanted
 */
export function labelSheet(catalog = [], wanted = [], priceOf = (i) => i.unitPrice) {
  const out = [];
  for (const w of wanted) {
    const item = catalog.find((i) => i.id === w.itemId);
    const qty = Number(w.qty);
    if (!item || !item.barcode || !qty) continue;
    if (!Number.isInteger(qty) || qty < 0 || qty > 500) throw new LabelError(`« ${item.label} » : nombre d’étiquettes entre 0 et 500.`);
    for (let k = 0; k < qty; k++) out.push({ itemId: item.id, label: item.label, price: priceOf(item), barcode: item.barcode });
  }
  return out;
}
