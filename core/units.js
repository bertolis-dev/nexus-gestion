/**
 * Unités des lignes de vente (heure, jour, forfait, m², kg…) : choisies sur chaque ligne, imprimées
 * à côté de la quantité (aperçu, PDF, page de signature) et transmises dans la facture électronique
 * avec leur code de la recommandation n° 20 de la CEE-ONU (attribut unitCode de BilledQuantity).
 *
 * Une ligne sans unité (anciennes pièces, articles de caisse) reste « unité » (C62), comme avant.
 */

/** Unités proposées : libellé du formulaire, abréviations imprimées (singulier, pluriel) et code CEE-ONU. */
export const LINE_UNITS = {
  unite: { label: 'Unité', fr: ['', ''], en: ['', ''], code: 'C62' },
  heure: { label: 'Heure', fr: ['h', 'h'], en: ['h', 'h'], code: 'HUR' },
  jour: { label: 'Jour', fr: ['jour', 'jours'], en: ['day', 'days'], code: 'DAY' },
  semaine: { label: 'Semaine', fr: ['semaine', 'semaines'], en: ['week', 'weeks'], code: 'WEE' },
  mois: { label: 'Mois', fr: ['mois', 'mois'], en: ['month', 'months'], code: 'MON' },
  forfait: { label: 'Forfait', fr: ['forfait', 'forfaits'], en: ['lump sum', 'lump sums'], code: 'LS' },
  m: { label: 'Mètre (m)', fr: ['m', 'm'], en: ['m', 'm'], code: 'MTR' },
  m2: { label: 'Mètre carré (m²)', fr: ['m²', 'm²'], en: ['m²', 'm²'], code: 'MTK' },
  m3: { label: 'Mètre cube (m³)', fr: ['m³', 'm³'], en: ['m³', 'm³'], code: 'MTQ' },
  km: { label: 'Kilomètre (km)', fr: ['km', 'km'], en: ['km', 'km'], code: 'KMT' },
  kg: { label: 'Kilogramme (kg)', fr: ['kg', 'kg'], en: ['kg', 'kg'], code: 'KGM' },
  t: { label: 'Tonne (t)', fr: ['t', 't'], en: ['t', 't'], code: 'TNE' },
  l: { label: 'Litre (l)', fr: ['l', 'l'], en: ['l', 'l'], code: 'LTR' },
};

/** Unité connue d'une ligne ('unite' par défaut). */
export const lineUnit = (line) => (LINE_UNITS[line?.unit] ? line.unit : 'unite');

/** Code CEE-ONU (rec. 20) de l'unité d'une ligne : C62 (« unité ») par défaut. */
export const unitCode = (line) => LINE_UNITS[lineUnit(line)].code;

/** Abréviation imprimée après la quantité (« h », « jours », « m² ») ; '' pour l'unité simple. */
export function unitSuffix(line, lang = 'fr') {
  const u = LINE_UNITS[lineUnit(line)];
  const [one, many] = u[lang === 'en' ? 'en' : 'fr'];
  const q = Math.abs(Number(line?.qty) || 0);
  // Français : pluriel à partir de 2 (« 1,5 jour ») ; anglais : dès que la quantité diffère de 1.
  return (lang === 'en' ? q !== 1 : q >= 2) ? many : one;
}

/** Quantité suivie de son unité : « 3 h », « 2,5 jours », « 1 forfait », « 4 » (unité simple). */
export function qtyWithUnit(line, lang = 'fr') {
  const q = lang === 'en' ? String(line?.qty ?? '') : String(line?.qty ?? '').replace('.', ',');
  const s = unitSuffix(line, lang);
  return s ? `${q} ${s}` : q;
}
