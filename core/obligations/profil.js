/**
 * Profil fiscal et social (Paramètres › Profil fiscal) : lecture et contrôle du formulaire. Aucun champ
 * nouveau pour ce qui existait déjà (forme juridique, régime d'imposition, catégorie micro, périodicité
 * URSSAF, versement libératoire, régime et périodicité de TVA, début d'activité) ; s'y ajoutent :
 * employeur, jour de la DSN, taux de cotisation et du versement libératoire, date de la déclaration de
 * revenus par année, délais des rappels. Forme et régime d'imposition restent figés dès la première
 * pièce définitive (même règle que la base, migration 0009).
 */

import { SUPPORTED_LEGAL_FORMS, vatNumberFromSiren } from '../company.js?v=ea23db2';
import { isCalendarDate } from '../dates.js?v=ea23db2';
import { ACTIVITY_TYPES } from '../micro.js?v=ea23db2';
import { lireDelais } from './planning.js?v=ea23db2';

/** Taux saisi en pour cent (« 24,6 ») → points de base ; vide → null. */
export function lireTaux(texte, libelle) {
  const v = String(texte ?? '')
    .trim()
    .replace('%', '')
    .replace(',', '.')
    .trim();
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 100) throw new Error(`${libelle} : un pourcentage entre 0 et 100 (exemple : 24,6).`);
  return Math.round(n * 100);
}

/** Année de la prochaine déclaration de revenus : celle en cours jusqu'au 30 juin, sinon la suivante. */
export const anneeDeclarationRevenus = (today) => Number(today.slice(0, 4)) + (today.slice(5) > '06-30' ? 1 : 0);

/**
 * Modifications à apporter à la fiche de l'entreprise d'après le formulaire.
 * @param {Record<string, string>} f valeurs du formulaire
 * @param {Set<string>} presents champs présents (cases cochées comprises)
 * @param {object} c fiche actuelle
 * @param {{ locked: boolean, today: string }} opts
 */
export function lireProfil(f, presents, c, { locked = false, today } = {}) {
  const out = {};
  let taxRegime = c.taxRegime;
  const microActivity = f.microActivity && ACTIVITY_TYPES[f.microActivity] ? f.microActivity : c.microActivity;
  if (!locked && f.legalForm !== undefined) {
    if (!SUPPORTED_LEGAL_FORMS.includes(f.legalForm)) throw new Error('Choisissez une forme juridique (EI, EURL, SARL, SAS ou SASU).');
    out.legalForm = f.legalForm;
    if (f.legalForm === 'EI') taxRegime = f.regime === 'micro' ? (microActivity === 'bnc' ? 'micro-bnc' : 'micro-bic') : 'ir-reel';
    else taxRegime = f.impot === 'ir' ? 'ir-reel' : 'is-reel';
    out.taxRegime = taxRegime;
  }
  const micro = String(taxRegime || '').startsWith('micro');
  if (micro) {
    out.microActivity = microActivity || 'bnc';
    out.urssafFrequency = f.urssafFrequency === 'mensuelle' ? 'mensuelle' : 'trimestrielle';
    out.versementLiberatoire = presents.has('versementLiberatoire');
    out.tauxCotisation = lireTaux(f.tauxCotisation, 'Taux de cotisation');
    out.tauxLiberatoire = out.versementLiberatoire ? lireTaux(f.tauxLiberatoire, 'Taux du versement libératoire') : (c.tauxLiberatoire ?? null);
  }
  if (f.vatRegime !== undefined) {
    if (!['franchise', 'reel-simplifie', 'reel-normal'].includes(f.vatRegime)) throw new Error('Choisissez votre régime de TVA.');
    out.vatRegime = f.vatRegime;
    // Sortie de la franchise : le numéro de TVA intracommunautaire est déduit du SIREN s'il manque.
    if (f.vatRegime !== 'franchise' && !c.vatNumber && /^\d{9}$/.test(c.siren || '')) out.vatNumber = vatNumberFromSiren(c.siren);
  }
  if ((out.vatRegime || c.vatRegime) === 'reel-normal') {
    out.vatPeriodicity = f.vatPeriodicity === 'trimestrielle' ? 'trimestrielle' : 'mensuelle';
    const jour = String(f.vatDeadlineDay ?? '').trim();
    if (jour && (!/^\d+$/.test(jour) || Number(jour) < 15 || Number(jour) > 24))
      throw new Error('Jour limite de la TVA : un jour entre le 15 et le 24 (indiqué dans votre espace professionnel impots.gouv.fr).');
    out.vatDeadlineDay = jour ? Number(jour) : null;
  }
  out.employeur = presents.has('employeur');
  out.dsnJour = f.dsnJour === '5' ? 5 : 15;
  const creation = String(f.activityStart ?? '').trim();
  if (creation && !isCalendarDate(creation)) throw new Error('Date de création invalide : choisissez-la dans le calendrier.');
  out.activityStart = creation || null;
  const dateRevenus = String(f.dateRevenus ?? '').trim();
  if (f.dateRevenus !== undefined) {
    const annee = String(anneeDeclarationRevenus(today));
    if (dateRevenus && (!isCalendarDate(dateRevenus) || !dateRevenus.startsWith(annee)))
      throw new Error(`Date de la déclaration de revenus : une date de l’année ${annee}.`);
    const dates = { ...(c.datesRevenus || {}) };
    if (dateRevenus) dates[annee] = dateRevenus;
    else delete dates[annee];
    out.datesRevenus = dates;
  }
  if (f.rappels !== undefined) out.echeancierRappels = lireDelais(f.rappels);
  return out;
}
