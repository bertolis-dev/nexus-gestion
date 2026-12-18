/**
 * Jours fériés français (métropole) calculés, sans table à mettre à jour : 1er janvier, lundi de Pâques,
 * 1er mai, 8 mai, Ascension, lundi de Pentecôte, 14 juillet, 15 août, 1er novembre, 11 novembre, 25 décembre.
 * Sert au report des échéances : une date limite qui tombe un samedi, un dimanche ou un jour férié est
 * reportée au premier jour ouvré qui suit. Dates au format « AAAA-MM-JJ », calculs en UTC.
 */

const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

/** Dimanche de Pâques (calendrier grégorien, algorithme de Meeus/Jones/Butcher). */
export function paques(annee) {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(annee, mois, jour);
}

const cache = new Map();

/** Les 11 jours fériés de l'année : [{ date, libelle }], triés par date. */
export function joursFeries(annee) {
  if (cache.has(annee)) return cache.get(annee);
  const [, pm, pj] = paques(annee).split('-').map(Number);
  const liste = [
    { date: iso(annee, 1, 1), libelle: 'Jour de l’an' },
    { date: iso(annee, pm, pj + 1), libelle: 'Lundi de Pâques' },
    { date: iso(annee, 5, 1), libelle: 'Fête du travail' },
    { date: iso(annee, 5, 8), libelle: 'Victoire 1945' },
    { date: iso(annee, pm, pj + 39), libelle: 'Ascension' },
    { date: iso(annee, pm, pj + 50), libelle: 'Lundi de Pentecôte' },
    { date: iso(annee, 7, 14), libelle: 'Fête nationale' },
    { date: iso(annee, 8, 15), libelle: 'Assomption' },
    { date: iso(annee, 11, 1), libelle: 'Toussaint' },
    { date: iso(annee, 11, 11), libelle: 'Armistice 1918' },
    { date: iso(annee, 12, 25), libelle: 'Noël' },
  ].sort((x, y) => x.date.localeCompare(y.date));
  cache.set(annee, liste);
  return liste;
}

/** Vrai si la date est un jour férié. */
export const estFerie = (date) => joursFeries(Number(date.slice(0, 4))).some((j) => j.date === date);

/** Vrai si la date est un jour ouvré (ni samedi, ni dimanche, ni férié). */
export function estOuvre(date) {
  const jour = new Date(`${date}T00:00:00Z`).getUTCDay();
  return jour !== 0 && jour !== 6 && !estFerie(date);
}

/** La date elle-même si elle est ouvrée, sinon le premier jour ouvré qui suit. */
export function jourOuvreSuivant(date) {
  let d = date;
  while (!estOuvre(d)) d = new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return d;
}
