/**
 * Moteur de l'échéancier : profil fiscal de l'entreprise, conditions des règles, calcul des dates limites
 * (avec report au jour ouvré suivant) et génération des échéances d'une fenêtre de dates. Pur : ni état,
 * ni accès aux données ; les faits connus seulement des données (honoraires à déclarer, acompte dû…)
 * sont fournis par l'appelant dans `contexte` (core/obligations/planning.js).
 */

import { addDays, nextFiscalYear } from '../dates.js?v=8ce4c17';
import { jourOuvreSuivant } from '../jours-feries.js?v=8ce4c17';
import { REGLES, regle } from './regles.js?v=8ce4c17';

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
/** Dernier jour du mois m (1-12, débordement accepté) de l'année y. */
const finDeMois = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Formes reconnues par le profil fiscal (libellés affichés dans les Paramètres et l'écran Règles). */
export const FORMES = {
  micro: 'Micro-entreprise',
  'ei-reel': 'Entreprise individuelle au réel',
  'eurl-sarl': 'EURL ou SARL',
  'sas-sasu': 'SAS ou SASU',
};

/**
 * Profil fiscal tiré des champs existants de l'entreprise (aucune donnée dupliquée) : forme, catégorie
 * micro, périodicités, régimes, employeur, création, exercice, paramètres réglables.
 */
export function profilFiscal(c = {}) {
  const micro = String(c.taxRegime || '').startsWith('micro');
  const forme = micro ? 'micro' : c.legalForm === 'EI' ? 'ei-reel' : ['EURL', 'SARL'].includes(c.legalForm) ? 'eurl-sarl' : 'sas-sasu';
  return {
    forme,
    categorie: c.microActivity || (c.taxRegime === 'micro-bnc' ? 'bnc' : c.taxRegime === 'micro-bic' ? 'bic-services' : null),
    urssaf: c.urssafFrequency === 'mensuelle' ? 'mensuelle' : 'trimestrielle',
    versementLiberatoire: Boolean(c.versementLiberatoire),
    tva: c.vatRegime || 'franchise',
    tvaPeriodicite: c.vatPeriodicity === 'trimestrielle' ? 'trimestrielle' : 'mensuelle',
    jourTva: Number(c.vatDeadlineDay) || 19,
    impot: c.taxRegime === 'is-reel' ? 'is' : 'ir',
    employeur: Boolean(c.employeur),
    dsnJour: Number(c.dsnJour) === 5 ? 5 : 15,
    creation: c.activityStart || null,
    exercice: c.fiscalYear || null,
    acreEnd: c.acreEnd || null,
    datesRevenus: c.datesRevenus || {},
    siren: String(c.siren || '').replace(/\s/g, ''),
  };
}

/** Vrai si la règle concerne ce profil (hors condition de contexte et d'année de création). */
export function regleConcerne(r, profil) {
  const c = r.conditions || {};
  if (c.formes && !c.formes.includes(profil.forme)) return false;
  if (c.impot && c.impot !== profil.impot) return false;
  if (c.tva && !c.tva.includes(profil.tva)) return false;
  if (c.tvaPeriodicite && c.tvaPeriodicite !== profil.tvaPeriodicite) return false;
  if (c.urssaf && c.urssaf !== profil.urssaf) return false;
  if (c.employeur !== undefined && c.employeur !== profil.employeur) return false;
  if (c.champ && !profil[c.champ]) return false;
  return true;
}

/** Conditions liées à une occurrence : année de création (CFE) et contexte fourni par l'appelant. */
function occurrenceConcernee(r, occ, profil, contexte) {
  const c = r.conditions || {};
  const creation = profil.creation ? Number(profil.creation.slice(0, 4)) : null;
  const annee = Number(occ.periode.fin.slice(0, 4));
  if (c.anneeCreation && annee !== creation) return false;
  // Date de création inconnue : aucune hypothèse (une entreprise ancienne qui débute dans Nexus paie sa CFE).
  if (c.horsAnneeCreation && annee === creation) return false;
  if (c.contexte) return typeof contexte[c.contexte] === 'function' && Boolean(contexte[c.contexte](occ));
  return true;
}

// ------------------------------------------------------------------ périodes

const periodeMois = (y, m) => ({
  id: `${y}-${pad(m)}`,
  debut: iso(y, m, 1),
  fin: finDeMois(y, m),
  libelle: `${MOIS[m - 1]} ${y}`,
  libelleLong: `${MOIS[m - 1]} ${y}`,
});
const periodeTrimestre = (y, q) => ({
  id: `${y}-T${q}`,
  debut: iso(y, q * 3 - 2, 1),
  fin: finDeMois(y, q * 3),
  libelle: `T${q} ${y}`,
  libelleLong: `${q === 1 ? '1er' : `${q}e`} trimestre ${y}`,
  trimestre: q,
});
const periodeAnnee = (y) => ({ id: String(y), debut: `${y}-01-01`, fin: `${y}-12-31`, libelle: String(y), libelleLong: String(y) });
const periodeExercice = (fy) => ({
  id: `EX-${fy.end}`,
  debut: fy.start,
  fin: fy.end,
  libelle: `exercice ${fy.end.slice(0, 4)}`,
  libelleLong: `exercice clos le ${fy.end.split('-').reverse().join('/')}`,
});

/** Exercices voisins de l'exercice en cours : deux précédents, le courant, le suivant. */
function exercices(fy) {
  if (!fy?.start || !fy?.end) return [];
  const anPlusTot = (d, n) => `${Number(d.slice(0, 4)) - n}${d.slice(4)}`;
  return [
    { start: anPlusTot(fy.start, 2), end: addDays(anPlusTot(fy.start, 1), -1) },
    { start: anPlusTot(fy.start, 1), end: addDays(fy.start, -1) },
    fy,
    nextFiscalYear(fy),
  ];
}

/** Périodes candidates d'une règle autour de la fenêtre [debut, fin]. */
function periodes(r, profil, debut, fin) {
  const y0 = Number(debut.slice(0, 4)) - 2;
  const y1 = Number(fin.slice(0, 4)) + 1;
  const out = [];
  if (r.periodicite === 'mois') for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) out.push(periodeMois(y, m));
  else if (r.periodicite === 'trimestre') for (let y = y0; y <= y1; y++) for (let q = 1; q <= 4; q++) out.push(periodeTrimestre(y, q));
  else if (r.periodicite === 'annee') for (let y = y0; y <= y1; y++) out.push(periodeAnnee(y));
  else if (r.periodicite === 'exercice') out.push(...exercices(profil.exercice).map(periodeExercice));
  else if (r.periodicite === 'ponctuelle') out.push({ id: 'unique', debut: '', fin: profil[r.date.champ] || '', libelle: '', libelleLong: '' });
  return out;
}

// ------------------------------------------------------------------ dates

/**
 * Dates brutes (avant report) d'une règle pour une période : une seule, sauf « dates-exercice »
 * (acomptes qui tombent pendant l'exercice). [] si la règle ne donne pas de date pour cette période.
 */
export function datesBrutes(r, periode, profil = {}) {
  const d = r.date;
  const [fy, fm] = periode.fin.split('-').map(Number);
  switch (d.type) {
    case 'fin-mois-suivant':
      return [finDeMois(fy, fm + 1)];
    case 'jour-mois-suivant': {
      const jour = Number(profil[d.parametre]) || d.jour;
      return [new Date(Date.UTC(fy, fm, jour)).toISOString().slice(0, 10)];
    }
    case 'trimestres': {
      const [m, j] = d.dates[periode.trimestre - 1].split('-').map(Number);
      return [iso(m > fm ? fy : fy + 1, m, j)];
    }
    case 'fixe': {
      const annee = fy + (d.decalageAnnee || 0);
      const choisie = d.parametre ? profil[d.parametre]?.[String(annee)] : null;
      return [choisie && choisie.startsWith(String(annee)) ? choisie : iso(annee, d.mois, d.jour)];
    }
    case 'apres-cloture': {
      if (d.siDecembre && periode.fin.slice(5) === '12-31') return [`${fy + 1}-${d.siDecembre}`];
      const base = d.jour === 'fin' ? finDeMois(fy, fm + d.mois) : new Date(Date.UTC(fy, fm - 1 + d.mois, d.jour)).toISOString().slice(0, 10);
      return [d.jours ? addDays(base, d.jours) : base];
    }
    case 'dates-exercice': {
      const out = [];
      for (let y = Number(periode.debut.slice(0, 4)); y <= fy; y++)
        for (const md of d.dates) if (`${y}-${md}` >= periode.debut && `${y}-${md}` <= periode.fin) out.push(`${y}-${md}`);
      return out;
    }
    case 'champ':
      return periode.fin ? [periode.fin] : [];
    default:
      throw new Error(`Type de date inconnu : ${d.type}`);
  }
}

/** Date limite effective : reportée au jour ouvré suivant (samedi, dimanche, férié), sauf report: false. */
export const reporter = (r, brute) => (r.report === false ? brute : jourOuvreSuivant(brute));

/** Date limite d'une règle (par identifiant) pour une période { debut, fin } : première occurrence. */
export function dateLimite(regleId, periode, profil = {}) {
  const r = regle(regleId);
  const [brute] = datesBrutes(r, { trimestre: Math.ceil(Number(periode.fin.slice(5, 7)) / 3), ...periode }, profil);
  return reporter(r, brute);
}

/** Toutes les dates limites d'une règle pour une période (acomptes d'IS d'un exercice, par exemple). */
export function datesLimites(regleId, periode, profil = {}) {
  const r = regle(regleId);
  return datesBrutes(r, periode, profil).map((b) => reporter(r, b));
}

const remplir = (modele, v) => modele.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? String(v[k]) : m));

/**
 * Échéances de la fenêtre [debut, fin] pour ce profil, triées par date :
 * { cle, regleId, regle, kind, organisme, titre, periode, dateBrute, date }.
 * La clé (regleId:periode) est stable : elle porte les statuts saisis d'une génération à l'autre.
 */
export function genererEcheances(profil, { debut, fin, contexte = {}, regles = REGLES } = {}) {
  const out = [];
  for (const r of regles) {
    if (!regleConcerne(r, profil)) continue;
    for (const p of periodes(r, profil, debut, fin)) {
      // Rien pour une période terminée avant la création de l'entreprise.
      if (profil.creation && p.fin && p.fin < profil.creation && r.periodicite !== 'ponctuelle') continue;
      const brutes = datesBrutes(r, p, profil);
      brutes.forEach((dateBrute, i) => {
        const date = reporter(r, dateBrute);
        if (date < debut || date > fin) return;
        const periode = brutes.length > 1 ? { ...p, id: `${p.id}-${i + 1}` } : p;
        const occ = { regle: r, periode, date, dateBrute };
        if (!occurrenceConcernee(r, occ, profil, contexte)) return;
        const titre = remplir(r.libelle, {
          periode: p.libelle,
          periodeLongue: p.libelleLong,
          annee: p.fin.slice(0, 4),
          n: i + 1,
          total: brutes.length,
        });
        out.push({ cle: `${r.id}:${periode.id}`, regleId: r.id, regle: r, kind: r.kind, organisme: r.organisme, titre, periode, dateBrute, date });
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre));
}
