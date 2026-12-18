/**
 * Planning de l'échéancier : les échéances du moteur (core/obligations/moteur.js) complétées par les
 * données de l'entreprise — faits de contexte (honoraires à déclarer, acomptes dus, impôt sur les
 * sociétés), statuts saisis (company.echeances), déclarations déjà enregistrées ailleurs dans Nexus
 * (URSSAF, y compris « déclarée hors Nexus », et TVA), montants estimés. Fenêtre : 12 mois glissants,
 * plus les échéances récentes encore à régler (« en retard »).
 *
 * Statuts saisis : company.echeances = { [regleId:periode]: { statut, montantPaye, datePaiement, note } },
 * réglage synchronisé de l'entreprise (aucune migration). La clé ne dépend que de la règle et de la
 * période : régénérer le planning (profil modifié, nouveau jour) ne perd aucun statut.
 */

import { addDays, isCalendarDate } from '../dates.js?v=6eebe11';
import { divRound } from '../money.js?v=6eebe11';
import { CONTRIBUTION_RATES_2026 } from '../micro.js?v=6eebe11';
import { corporateTaxSchedule } from '../istax.js?v=6eebe11';
import { das2Beneficiaries } from '../fiscal-calendar.js?v=6eebe11';
import { genererEcheances, profilFiscal } from './moteur.js?v=6eebe11';

export const RAPPELS_DEFAUT = [15, 7, 1, 0];
export const STATUTS = { 'a-venir': 'À venir', declaree: 'Déclarée', payee: 'Payée', 'en-retard': 'En retard' };
const jours = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

// ------------------------------------------------------------------ taux et montant estimé (micro)

/** Taux de cotisations sociales par défaut de la catégorie (points de base), d'après CONTRIBUTION_RATES_2026. */
export function tauxSocialDefaut(activite, retraite = 'general') {
  const s = CONTRIBUTION_RATES_2026.social;
  if (activite === 'bnc') return s.bnc[retraite === 'cipav' ? 'cipav' : 'general'];
  return s[activite] ?? null;
}

/** Taux retenus pour l'estimation : réglés dans le profil fiscal, sinon ceux de la catégorie. */
export function tauxMicro(c = {}) {
  const perso = Number.isSafeInteger(c.tauxCotisation) ? c.tauxCotisation : null;
  const vlPerso = Number.isSafeInteger(c.tauxLiberatoire) ? c.tauxLiberatoire : null;
  return {
    social: (activite) => perso ?? tauxSocialDefaut(activite, c.retraite),
    liberatoire: (activite) => (c.versementLiberatoire ? (vlPerso ?? CONTRIBUTION_RATES_2026.liberatoire[activite] ?? null) : 0),
    personnalise: perso !== null,
  };
}

/**
 * Montant estimé d'une déclaration URSSAF : recettes encaissées de la période (caisse comprise, via
 * microReceipts) × taux de cotisation (+ taux du versement libératoire s'il est choisi).
 */
export function estimationMicro(ws, periode) {
  const c = ws.company;
  const t = tauxMicro(c);
  const parActivite = new Map();
  for (const r of typeof ws.microReceipts === 'function' ? ws.microReceipts() : [])
    if (r.date >= periode.debut && r.date <= periode.fin) parActivite.set(r.activity, (parActivite.get(r.activity) || 0) + r.amount);
  const recettes = Math.max(
    0,
    [...parActivite.values()].reduce((a, b) => a + b, 0),
  );
  if (!recettes) return { montant: 0, recettes: 0, texte: '0 € — déclaration à 0 obligatoire', manque: [] };
  let montant = 0;
  const manque = [];
  for (const [activite, base] of parActivite) {
    if (base <= 0) continue;
    const social = t.social(activite);
    const vl = t.liberatoire(activite);
    if (social === null) manque.push('taux de cotisation');
    if (vl === null) manque.push('taux du versement libératoire');
    montant += divRound(base * ((social || 0) + (vl || 0)), 10000);
  }
  return { montant, recettes, texte: '', manque: [...new Set(manque)] };
}

// ------------------------------------------------------------------ contexte et statuts déjà connus

/** Faits de contexte des règles : impôt sur les sociétés à payer, acomptes de TVA dus, honoraires (DAS2). */
function contexteDe(ws, debut) {
  let is = [];
  try {
    is = corporateTaxSchedule(ws, debut);
  } catch {
    is = []; // dossier incomplet (pas de grand livre) : aucun impôt estimé
  }
  const isDe = (occ) => is.find((o) => o.date === occ.date && (occ.regleId === 'is-solde') === o.label.startsWith('Solde'));
  return {
    is: (occ) => Boolean(isDe({ ...occ, regleId: occ.regle.id })),
    isMontant: (occ) => Math.abs(isDe(occ)?.amount || 0),
    acompteTva: (occ) =>
      (typeof ws.vatAdvanceToPay === 'function' ? ws.vatAdvanceToPay(Number(occ.dateBrute.slice(0, 4)), Number(occ.dateBrute.slice(5, 7))) : 0) > 0,
    das2: (occ) => das2Beneficiaries(ws.purchases || [], { start: occ.periode.debut, end: occ.periode.fin }).length > 0,
  };
}

/** Statut déjà connu par ailleurs dans Nexus : déclaration URSSAF enregistrée, TVA déclarée. */
function statutImporte(ws, e) {
  if (e.kind === 'urssaf' && typeof ws._urssafRecordFor === 'function') {
    const r = ws._urssafRecordFor({ from: e.periode.debut, to: e.periode.fin });
    if (!r) return null;
    if (r.elsewhere) return { statut: 'declaree', regle: true, source: 'Déclarée hors Nexus (écran URSSAF)' };
    if (r.paidAt || !r.contributions)
      return { statut: 'payee', montantPaye: r.contributions || 0, datePaiement: r.paidAt || r.declaredAt, source: 'Écran URSSAF' };
    return { statut: 'declaree', montantReel: r.contributions, source: 'Déclarée dans l’écran URSSAF' };
  }
  if ((e.regleId.startsWith('tva-ca3') || e.regleId === 'tva-ca12') && (ws.company.vatReturns || []).some((r) => r.from === e.periode.debut))
    return { statut: 'declaree', regle: true, source: 'Déclarée dans l’écran TVA' };
  return null;
}

/** Statut affiché : payée, déclarée, en retard (date dépassée et non réglée) ou à venir. */
function statutDe(e, saisie, importe, today) {
  const s = saisie?.statut || importe?.statut;
  if (s === 'payee') return 'payee';
  // Déclarée : suffit pour une obligation sans paiement, ou une déclaration réglée hors de l'échéancier.
  if (s === 'declaree' && (!e.regle.paiement || (!saisie?.statut && importe?.regle))) return 'declaree';
  if (e.date < today && !e.regle.information) return 'en-retard';
  return s === 'declaree' ? 'declaree' : 'a-venir';
}

// ------------------------------------------------------------------ planning

/**
 * Échéances de [today − recul, today + jours] triées par date, chacune avec : statut, saisie, importe,
 * montantEstime (centimes ou null), estimationTexte, montantPaye, datePaiement, note, joursRestants.
 * Une échéance passée n'est gardée que si sa période relève des exercices tenus dans Nexus.
 */
export function planning(ws, today, { jours: duree = 365, recul = 92 } = {}) {
  const c = ws.company;
  const profil = profilFiscal(c);
  const debut = addDays(today, -recul);
  const fin = addDays(today, duree);
  const contexte = contexteDe(ws, debut);
  const depuis = ws.archives?.[0]?.fiscalYear.start || c.fiscalYear?.start || '';
  const saisies = c.echeances || {};
  return genererEcheances(profil, { debut, fin, contexte })
    .filter((e) => e.date >= today || (!e.regle.information && e.periode.fin >= depuis))
    .map((e) => {
      const saisie = saisies[e.cle] || null;
      const importe = statutImporte(ws, e);
      const statut = statutDe(e, saisie, importe, today);
      let montantEstime = null;
      let estimationTexte = '';
      if (e.regle.montant === 'cotisations-micro') {
        const est = estimationMicro(ws, e.periode);
        montantEstime = est.montant;
        estimationTexte = est.texte || (est.manque.length ? `sans ${est.manque.join(' ni ')} (à renseigner dans le profil fiscal)` : '');
        if (e.periode.fin >= today && e.periode.debut <= today) estimationTexte = estimationTexte || 'période en cours : montant provisoire';
      } else if (e.regle.montant === 'is') montantEstime = contexte.isMontant(e) || null;
      else if (e.regle.montant === 'tva' && e.periode.debut <= today && typeof ws.prepareVatReturn === 'function') {
        try {
          const solde = ws.prepareVatReturn({ from: e.periode.debut, to: e.periode.fin }).balance;
          montantEstime = solde > 0 ? solde : null;
        } catch {
          montantEstime = null; // période non calculable (régime incomplet) : pas d'estimation
        }
      }
      if (importe?.montantReel) montantEstime = importe.montantReel;
      return {
        ...e,
        statut,
        saisie,
        importe,
        montantEstime,
        estimationTexte,
        montantPaye: saisie?.montantPaye ?? importe?.montantPaye ?? null,
        datePaiement: saisie?.datePaiement || importe?.datePaiement || '',
        note: saisie?.note || '',
        joursRestants: jours(today, e.date),
      };
    });
}

// ------------------------------------------------------------------ statuts saisis

/**
 * Nouvelle valeur de company.echeances après saisie sur une échéance (fonction pure) :
 * { statut: 'declaree' | 'payee' | 'a-venir', montantPaye?, datePaiement?, note? }. « a-venir » efface le statut.
 */
export function marquerEcheance(echeances = {}, cle, { statut, montantPaye, datePaiement, note } = {}) {
  if (!/^[a-z0-9-]+:[A-Za-z0-9-]+$/.test(cle || '')) throw new Error('Échéance inconnue.');
  const avant = echeances[cle] || {};
  const apres = { ...avant };
  if (statut !== undefined) {
    if (!['declaree', 'payee', 'a-venir'].includes(statut)) throw new Error('Statut d’échéance invalide.');
    if (statut === 'a-venir') delete apres.statut;
    else apres.statut = statut;
    if (statut !== 'payee') {
      delete apres.montantPaye;
      delete apres.datePaiement;
    }
  }
  if (montantPaye !== undefined) {
    if (montantPaye !== null && (!Number.isSafeInteger(montantPaye) || montantPaye < 0)) throw new Error('Le montant payé est invalide.');
    if (montantPaye === null) delete apres.montantPaye;
    else apres.montantPaye = montantPaye;
  }
  if (datePaiement !== undefined) {
    if (datePaiement && !isCalendarDate(datePaiement)) throw new Error('La date de paiement est invalide.');
    if (datePaiement) apres.datePaiement = datePaiement;
    else delete apres.datePaiement;
  }
  if (note !== undefined) {
    const n = String(note || '').trim();
    if (n.length > 500) throw new Error('La note est trop longue (500 caractères au plus).');
    if (n) apres.note = n;
    else delete apres.note;
  }
  const out = { ...echeances };
  if (Object.keys(apres).length) out[cle] = apres;
  else delete out[cle];
  return out;
}

// ------------------------------------------------------------------ usages : accueil, rappels, agenda, « À faire »

/** Échéances non réglées (à venir ou en retard). */
export const nonReglees = (liste) => liste.filter((e) => e.statut === 'a-venir' || e.statut === 'en-retard');

/** Montant à provisionner : estimations des échéances non payées (cotisations, TVA, impôt). */
export function aProvisionner(liste) {
  return liste.filter((e) => e.statut !== 'payee' && e.regle.paiement && e.montantEstime > 0).reduce((s, e) => s + e.montantEstime, 0);
}

/** Délais de rappel réglés (jours avant l'échéance), sinon J-15, J-7, J-1 et le jour J. */
export function delaisRappel(c = {}) {
  const d = Array.isArray(c.echeancierRappels) ? c.echeancierRappels.filter((n) => Number.isInteger(n) && n >= 0 && n <= 60) : [];
  return d.length ? [...new Set(d)].sort((a, b) => b - a) : RAPPELS_DEFAUT;
}

/** Texte « 15, 7, 1, 0 » → [15, 7, 1, 0] (jours avant l'échéance, de 0 à 60). */
export function lireDelais(texte) {
  const brut = String(texte || '')
    .split(/[,;\s]+/)
    .filter(Boolean);
  const d = brut.map(Number);
  if (!d.length || d.some((n) => !Number.isInteger(n) || n < 0 || n > 60))
    throw new Error('Délais de rappel : des nombres de jours entre 0 et 60, séparés par des virgules (exemple : 15, 7, 1, 0).');
  return [...new Set(d)].sort((a, b) => b - a);
}

/**
 * Rappels du bandeau d'ouverture : échéances non payées en retard, ou dont le premier délai de rappel
 * est atteint (J-15 par défaut) ; `palier` = délai atteint le plus proche (15, 7, 1 ou 0).
 */
export function rappelsDuJour(liste, delais = RAPPELS_DEFAUT) {
  const max = Math.max(...delais);
  return nonReglees(liste)
    .filter((e) => !e.regle.information && e.joursRestants <= max)
    .map((e) => ({ ...e, palier: e.joursRestants < 0 ? -1 : Math.min(...delais.filter((d) => d >= e.joursRestants)) }));
}

/** Prochaines échéances non réglées pour l'accueil (en retard d'abord, puis par date). */
export const prochaines = (liste, n = 5) => nonReglees(liste).slice(0, n);

/** Événements du fichier .ics : échéances à venir non réglées, UID stable (règle + période + SIREN). */
export function evenementsIcs(liste, { siren = '', today = '' } = {}) {
  const s = String(siren || 'nexus').replace(/[^0-9A-Za-z]/g, '') || 'nexus';
  return liste
    .filter((e) => e.date >= today && e.statut !== 'payee' && !(e.statut === 'declaree' && !e.regle.paiement))
    .map((e) => ({
      date: e.date,
      kind: e.kind,
      label: e.titre,
      category: e.organisme,
      detail: [e.regle.detail, e.estimationTexte, e.regle.lien ? `Site officiel : ${e.regle.lien}` : ''].filter(Boolean).join('\n'),
      ...(e.montantEstime ? { amount: -e.montantEstime } : {}),
      uid: `${e.regleId}-${e.periode.id}-${s}`,
    }));
}

/** Échéances des 15 prochains jours pour « À faire » (hors TVA et URSSAF, qui ont leurs propres rappels). */
export function fiscalTodo(ws, today) {
  return nonReglees(planning(ws, today, { jours: 15, recul: 0 }))
    .filter((e) => !['tva', 'urssaf', 'acre'].includes(e.kind))
    .map((e) => ({
      urgency: 2,
      kind: 'fiscal',
      view: 'echeancier',
      text: `${e.titre} — avant le ${e.date.split('-').reverse().join('/')}`,
    }));
}
