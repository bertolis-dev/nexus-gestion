/**
 * Zones géographiques pour la TVA. Liste des États membres de l'Union européenne au 01/01/2026
 * (codes ISO 3166-1 alpha-2 ; la Grèce est « GR » en ISO et « EL » dans les numéros de TVA) — à tenir
 * à jour et à valider par l'expert-comptable référent. Monaco fait partie du territoire fiscal français
 * pour la TVA.
 */
export const EU_COUNTRIES_2026 = new Set([
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'HU',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
]);

/** 'FR' (France et Monaco), 'UE' (autre État membre) ou 'HORS_UE'. */
export function tradeZone(country) {
  const c = String(country || 'FR').toUpperCase();
  if (c === 'FR' || c === 'MC') return 'FR';
  return EU_COUNTRIES_2026.has(c) || c === 'EL' ? 'UE' : 'HORS_UE';
}

/**
 * Codes ISO 3166-1 alpha-2 officiellement attribués (249 pays et territoires), plus XK (Kosovo, code
 * provisoire utilisé par l'Union européenne). Un code hors de cette liste (« ZZ », « F », « RF »…)
 * est refusé à la saisie : sinon tradeZone le classerait « hors UE » et la TVA disparaîtrait.
 */
export const ISO_COUNTRIES = new Set(
  (
    'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
    'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
    'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
    'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
    'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
    'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
    'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK'
  ).split(' '),
);

/** Vrai pour un code pays ISO 3166-1 alpha-2 attribué (majuscules ou minuscules). */
export const isIsoCountry = (code) => ISO_COUNTRIES.has(String(code || '').toUpperCase());
