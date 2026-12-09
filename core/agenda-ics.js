/**
 * Échéances fiscales dans l'agenda : export iCalendar (RFC 5545) des échéances calculées par
 * core/fiscal-calendar.js (IS et acomptes, liasse, CFE, comptes annuels…), complétées par la TVA (CA3,
 * acomptes et CA12) et, pour un micro-entrepreneur, l'URSSAF. Chaque échéance devient un événement à
 * 9 h (fuseau Europe/Paris) avec deux rappels : 7 jours avant et la veille. Les identifiants (UID)
 * sont stables d'un export à l'autre : réimporter le fichier met l'agenda à jour sans doublon.
 */

import { fiscalCalendar } from './fiscal-calendar.js?v=ec7637b';

const pad = (n) => String(n).padStart(2, '0');
const endOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Échéances de TVA de la fenêtre [today, until] (réel normal : CA3 ; réel simplifié : acomptes et CA12). */
export function vatDeadlines(ws, today, until) {
  const c = ws.company;
  const out = [];
  const add = (date, label, detail) => date >= today && date <= until && out.push({ date, kind: 'tva', label, detail });
  const declared = new Set((c.vatReturns || []).map((r) => r.from));
  const [y0, m0] = today.split('-').map(Number);
  if (c.vatRegime === 'reel-normal') {
    const quarterly = c.vatPeriodicity === 'trimestrielle';
    const day = pad(c.vatDeadlineDay || 19);
    // Périodes dont l'échéance (mois suivant) peut tomber dans les 13 mois à venir.
    for (let i = -3; i <= 13; i++) {
      const d = new Date(Date.UTC(y0, m0 - 1 + i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      if (quarterly && m % 3 !== 1) continue;
      const from = `${y}-${pad(m)}-01`;
      if (declared.has(from)) continue;
      const lastMonth = quarterly ? m + 2 : m;
      const next = new Date(Date.UTC(y, lastMonth, 1));
      const period = quarterly ? `${(m - 1) / 3 + 1 === 1 ? '1er' : `${(m - 1) / 3 + 1}e`} trimestre ${y}` : `${MONTHS[m - 1]} ${y}`;
      add(
        `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${day}`,
        `Déclaration et paiement de la TVA (CA3) — ${period}`,
        'Déclaration préparée dans l’écran TVA, à déposer et payer sur impots.gouv.fr. Jour limite selon votre entreprise (réglage des paramètres).',
      );
    }
  } else if (c.vatRegime === 'reel-simplifie') {
    // Acomptes seulement s'ils sont dus (CA12 de l'année précédente enregistrée, TVA ≥ 1 000 €) et pas
    // encore payés : même règle que la liste « À faire » (core/workspace/vat.js vatAdvanceToPay).
    const toPay = (y, m) => (typeof ws.vatAdvanceToPay === 'function' ? ws.vatAdvanceToPay(y, m) : 0) > 0;
    for (const y of [y0, y0 + 1]) {
      if (toPay(y, 7))
        add(
          `${y}-07-15`,
          `Acompte de TVA de juillet ${y}`,
          'Réel simplifié : 55 % de la TVA de l’année précédente. Date indicative (entre le 15 et le 24 juillet).',
        );
      if (toPay(y, 12))
        add(
          `${y}-12-15`,
          `Acompte de TVA de décembre ${y}`,
          'Réel simplifié : 40 % de la TVA de l’année précédente. Date indicative (entre le 15 et le 24 décembre).',
        );
    }
    const end = c.fiscalYear?.end;
    if (end)
      for (const e of [`${Number(end.slice(0, 4)) - 1}${end.slice(4)}`, end]) {
        const deadline = e.slice(5) === '12-31' ? `${Number(e.slice(0, 4)) + 1}-05-05` : endOfMonth(Number(e.slice(0, 4)), Number(e.slice(5, 7)) + 3);
        add(
          deadline,
          `Déclaration annuelle de TVA (CA12) ${e.slice(0, 4)}`,
          'Régularisation de l’année, préparée dans l’écran TVA. Date indicative (début mai pour un exercice civil).',
        );
      }
  }
  return out;
}

/** Déclarations URSSAF du micro-entrepreneur encore à faire dans la fenêtre. */
export function urssafDeadlines(ws, today, until) {
  if (!ws.company.taxRegime?.startsWith('micro') || typeof ws.urssafPeriods !== 'function') return [];
  const y = Number(today.slice(0, 4));
  return [...ws.urssafPeriods(y, today), ...ws.urssafPeriods(y + 1, today)]
    .filter((p) => !p.record && p.deadline >= today && p.deadline <= until)
    .map((p) => ({
      date: p.deadline,
      kind: 'urssaf',
      label: `Déclaration et paiement URSSAF — ${p.label}`,
      detail: 'Chiffre d’affaires encaissé à déclarer sur autoentrepreneur.urssaf.fr (montants préparés dans l’écran URSSAF).',
      ...(p.estimate?.total ? { amount: -p.estimate.total } : {}),
    }));
}

/** Toutes les échéances des `days` prochains jours (fiscales, TVA, URSSAF), triées par date. */
export function agendaDeadlines(ws, today, { days = 365 } = {}) {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  return [...fiscalCalendar(ws, today, { days }), ...vatDeadlines(ws, today, until), ...urssafDeadlines(ws, today, until)].sort(
    (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label),
  );
}

// ------------------------------------------------------------------ iCalendar (RFC 5545)

/** Valeur TEXT échappée (§3.3.11) : antislash, point-virgule, virgule, retour à la ligne. */
export function icsEscape(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/**
 * Ligne pliée à 75 octets au plus (§3.1) : les suites commencent par une espace ; un caractère UTF-8
 * n'est jamais coupé.
 */
export function icsFold(line) {
  const out = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const max = out.length ? 74 : 75; // l'espace de continuation compte dans les 75 octets
    if (bytes + size > max) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Paris',
  'X-LIC-LOCATION:Europe/Paris',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const CATEGORY = { tva: 'TVA', urssaf: 'URSSAF', is: 'Impôt sur les sociétés', cfe: 'CFE', 'cfe-initiale': 'CFE' };
const basic = (iso) => iso.replace(/-/g, '');
const utcStamp = (d) => `${d.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
const euros = (cents) =>
  `${String(Math.trunc(Math.abs(cents) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${String(Math.abs(cents) % 100).padStart(2, '0')} €`;

/**
 * Fichier .ics des échéances (CRLF, lignes pliées). UID stable : SIREN, nature, date et rang parmi
 * les échéances de même nature et de même date.
 * @param {{date, kind, label, detail?, amount?}[]} events
 * @param {{ siren?: string, name?: string, now?: Date }} opts
 */
export function buildIcs(events, { siren = '', name = '', now = new Date() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BERTOLIS//Nexus Gestion//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(`Échéances fiscales${name ? ` — ${name}` : ''}`)}`,
    'X-WR-TIMEZONE:Europe/Paris',
    ...VTIMEZONE,
  ];
  const rank = new Map();
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label));
  for (const e of sorted) {
    const key = `${e.kind}-${e.date}`;
    const n = (rank.get(key) || 0) + 1;
    rank.set(key, n);
    const day = basic(e.date);
    const description = [
      e.detail,
      e.amount ? `Montant estimé : ${euros(e.amount)}.` : '',
      'Date indicative calculée par Nexus Gestion : à confirmer sur impots.gouv.fr ou urssaf.fr.',
    ]
      .filter(Boolean)
      .join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${(siren || 'nexus').replace(/[^0-9A-Za-z]/g, '')}-${key}-${n}@nexus-gestion.bertolis.fr`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=Europe/Paris:${day}T090000`,
      `DTEND;TZID=Europe/Paris:${day}T100000`,
      `SUMMARY:${icsEscape(e.label)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      `CATEGORIES:${icsEscape(CATEGORY[e.kind] || 'Échéance fiscale')}`,
      'TRANSP:TRANSPARENT',
      ...[
        ['-P7D', 'dans 7 jours'],
        ['-P1D', 'demain'],
      ].flatMap(([trigger, when]) => [
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsEscape(`Échéance ${when} : ${e.label}`)}`,
        `TRIGGER:${trigger}`,
        'END:VALARM',
      ]),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}
