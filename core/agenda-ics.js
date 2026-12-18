/**
 * Échéances dans l'agenda : export iCalendar (RFC 5545) des échéances de l'échéancier
 * (core/obligations/planning.js, evenementsIcs). Chaque échéance devient un événement à 9 h (fuseau
 * Europe/Paris) avec deux rappels : 7 jours avant et la veille. Les identifiants (UID) sont stables d'un
 * export à l'autre (règle + période + SIREN) : réimporter le fichier met l'agenda à jour sans doublon.
 */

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
 * Fichier .ics des échéances (CRLF, lignes pliées). UID stable : `uid` de l'événement (règle, période et
 * SIREN pour l'échéancier), sinon SIREN, nature, date et rang parmi les échéances de même nature et date.
 * @param {{date, kind, label, detail?, amount?, uid?, category?}[]} events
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
      'Date indicative calculée par Nexus Gestion (reportée au jour ouvré suivant) : à confirmer sur impots.gouv.fr ou urssaf.fr.',
    ]
      .filter(Boolean)
      .join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid ? e.uid.replace(/[^0-9A-Za-z-]/g, '') : `${(siren || 'nexus').replace(/[^0-9A-Za-z]/g, '')}-${key}-${n}`}@nexus-gestion.bertolis.fr`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=Europe/Paris:${day}T090000`,
      `DTEND;TZID=Europe/Paris:${day}T100000`,
      `SUMMARY:${icsEscape(e.label)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      `CATEGORIES:${icsEscape(e.category || CATEGORY[e.kind] || 'Échéance fiscale')}`,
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
