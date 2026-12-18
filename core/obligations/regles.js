/**
 * Règles de l'échéancier fiscal et social, pilotées par les données : chaque obligation est décrite ici
 * (qui est concerné, quelle période elle couvre, comment se calcule sa date limite) et le moteur
 * (core/obligations/moteur.js) en tire les échéances. Aucune date n'est codée ailleurs dans l'application.
 *
 * Champs d'une règle :
 *  - id (stable : il entre dans la clé des statuts saisis et dans l'UID des agendas), libelle (modèle :
 *    {periode}, {periodeLongue}, {annee}, {n}, {total}), organisme, kind (famille : tva, urssaf, is, cfe…) ;
 *  - conditions : formes (micro, ei-reel, eurl-sarl, sas-sasu), impot (ir ou is), tva (régimes),
 *    tvaPeriodicite, urssaf (périodicité), employeur, anneeCreation / horsAnneeCreation, champ (réglage
 *    renseigné), contexte (fait connu seulement des données : honoraires à déclarer, acompte dû…) ;
 *  - periodicite : mois, trimestre, annee, exercice ou ponctuelle ;
 *  - date : { type: 'fin-mois-suivant' } | { type: 'jour-mois-suivant', jour, parametre } |
 *    { type: 'trimestres', dates: ['MM-JJ' × 4] } | { type: 'fixe', mois, jour, decalageAnnee, parametre } |
 *    { type: 'apres-cloture', mois, jour ('fin' ou 1-31), jours, siDecembre: 'MM-JJ' } |
 *    { type: 'dates-exercice', dates: ['MM-JJ'…] } | { type: 'champ', champ } ;
 *    une date qui tombe un samedi, un dimanche ou un jour férié est reportée au jour ouvré suivant, sauf
 *    report: false ;
 *  - paiement (une somme est à payer), information (simple repère, jamais « en retard »), montant
 *    (méthode d'estimation : cotisations-micro, tva, is) ;
 *  - lien officiel, source, derniereVerification (null : jamais vérifiée depuis sa reprise), aVerifier.
 *
 * TOUTES LES RÈGLES SONT À FAIRE VÉRIFIER PAR L'EXPERT-COMPTABLE RÉFÉRENT (docs/regles-a-valider.md) :
 * elles reprennent les dates déjà utilisées par l'application, sans en inventer d'autres.
 */

const URSSAF_AE = 'https://www.autoentrepreneur.urssaf.fr';
const IMPOTS_PRO = 'https://www.impots.gouv.fr/professionnel';
const IMPOTS_PART = 'https://www.impots.gouv.fr/particulier';
const SOCIETES = ['eurl-sarl', 'sas-sasu'];
const REEL = ['ei-reel', 'eurl-sarl', 'sas-sasu'];
const COMMUN = { derniereVerification: null, aVerifier: true };

export const REGLES = [
  // ------------------------------------------------------------------ micro-entrepreneur
  {
    id: 'urssaf-micro-trimestrielle',
    libelle: 'Déclaration CA {periode}',
    organisme: 'URSSAF',
    kind: 'urssaf',
    conditions: { formes: ['micro'], urssaf: 'trimestrielle' },
    periodicite: 'trimestre',
    date: { type: 'trimestres', dates: ['04-30', '07-31', '10-31', '01-31'] },
    paiement: true,
    montant: 'cotisations-micro',
    detail: 'Chiffre d’affaires encaissé du trimestre à déclarer, cotisations payées en même temps, sur autoentrepreneur.urssaf.fr.',
    lien: URSSAF_AE,
    source: 'Échéance URSSAF déjà utilisée par l’application (core/micro.js) : dernier jour du mois qui suit le trimestre.',
    ...COMMUN,
  },
  {
    id: 'urssaf-micro-mensuelle',
    libelle: 'Déclaration CA {periode}',
    organisme: 'URSSAF',
    kind: 'urssaf',
    conditions: { formes: ['micro'], urssaf: 'mensuelle' },
    periodicite: 'mois',
    date: { type: 'fin-mois-suivant' },
    paiement: true,
    montant: 'cotisations-micro',
    detail: 'Chiffre d’affaires encaissé du mois à déclarer, cotisations payées en même temps, sur autoentrepreneur.urssaf.fr.',
    lien: URSSAF_AE,
    source: 'Échéance URSSAF déjà utilisée par l’application (core/micro.js) : dernier jour du mois suivant.',
    ...COMMUN,
  },
  {
    id: 'revenus-2042-c-pro',
    libelle: 'Déclaration de revenus {annee} (avec la 2042-C-PRO)',
    organisme: 'Impôts (déclaration personnelle)',
    kind: 'ir',
    conditions: { formes: ['micro', 'ei-reel'] },
    periodicite: 'annee',
    date: { type: 'fixe', mois: 5, jour: 31, decalageAnnee: 1, parametre: 'datesRevenus' },
    paiement: false,
    detail:
      'Revenus professionnels reportés sur votre déclaration personnelle. La date limite dépend de votre département : indiquez-la dans Paramètres › Profil fiscal.',
    lien: IMPOTS_PART,
    source: 'Date déjà utilisée par l’application (core/fiscal-calendar.js) : fin mai, réglable par année.',
    ...COMMUN,
  },
  {
    id: 'acre-fin',
    libelle: 'Fin de l’ACRE',
    organisme: 'URSSAF',
    kind: 'acre',
    conditions: { formes: ['micro'], champ: 'acreEnd' },
    periodicite: 'ponctuelle',
    date: { type: 'champ', champ: 'acreEnd' },
    report: false,
    paiement: false,
    information: true,
    detail: 'Vos cotisations passent ensuite au taux normal : prévoyez-le dans vos prix et votre trésorerie.',
    lien: URSSAF_AE,
    source: 'Rappel déjà présent dans l’application (core/micro.js, acreReminder) : date de votre attestation URSSAF.',
    ...COMMUN,
  },
  // ------------------------------------------------------------------ toutes entreprises
  {
    id: 'cfe',
    libelle: 'Cotisation foncière des entreprises (CFE) {annee}',
    organisme: 'Impôts (SIE)',
    kind: 'cfe',
    conditions: { horsAnneeCreation: true },
    periodicite: 'annee',
    date: { type: 'fixe', mois: 12, jour: 15 },
    paiement: true,
    detail: 'Avis disponible en novembre dans votre espace professionnel impots.gouv.fr ; aucune CFE l’année de création.',
    lien: IMPOTS_PRO,
    source: 'Date déjà utilisée par l’application (core/micro.js CFE_2026, core/fiscal-calendar.js) : 15 décembre, exonérée l’année de création.',
    ...COMMUN,
  },
  {
    id: 'cfe-initiale',
    libelle: 'Déclaration initiale de CFE (formulaire 1447-C-SD)',
    organisme: 'Impôts (SIE)',
    kind: 'cfe-initiale',
    conditions: { anneeCreation: true },
    periodicite: 'annee',
    date: { type: 'fixe', mois: 12, jour: 31 },
    paiement: false,
    detail: 'À déposer avant le 31 décembre de l’année de création : elle sert à calculer la CFE des années suivantes.',
    lien: IMPOTS_PRO,
    source: 'Échéance déjà présente dans l’application (core/fiscal-calendar.js).',
    ...COMMUN,
  },
  // ------------------------------------------------------------------ TVA (dont micro sorti de la franchise)
  {
    id: 'tva-ca3-mensuelle',
    libelle: 'Déclaration et paiement de la TVA (CA3) — {periode}',
    organisme: 'Impôts (SIE)',
    kind: 'tva',
    conditions: { tva: ['reel-normal'], tvaPeriodicite: 'mensuelle' },
    periodicite: 'mois',
    date: { type: 'jour-mois-suivant', jour: 19, parametre: 'jourTva' },
    paiement: true,
    montant: 'tva',
    detail: 'Déclaration préparée dans l’écran TVA, à déposer et payer sur impots.gouv.fr. Jour limite selon votre entreprise (15 au 24).',
    lien: IMPOTS_PRO,
    source: 'Échéance déjà utilisée par l’application (core/workspace/vat.js) : jour limite du mois suivant, 19 par défaut.',
    ...COMMUN,
  },
  {
    id: 'tva-ca3-trimestrielle',
    libelle: 'Déclaration et paiement de la TVA (CA3) — {periodeLongue}',
    organisme: 'Impôts (SIE)',
    kind: 'tva',
    conditions: { tva: ['reel-normal'], tvaPeriodicite: 'trimestrielle' },
    periodicite: 'trimestre',
    date: { type: 'jour-mois-suivant', jour: 19, parametre: 'jourTva' },
    paiement: true,
    montant: 'tva',
    detail: 'Déclaration préparée dans l’écran TVA, à déposer et payer sur impots.gouv.fr. Jour limite selon votre entreprise (15 au 24).',
    lien: IMPOTS_PRO,
    source: 'Échéance déjà utilisée par l’application (core/workspace/vat.js), mois qui suit le trimestre.',
    ...COMMUN,
  },
  {
    id: 'tva-ca12',
    libelle: 'Déclaration annuelle de TVA (CA12) {annee}',
    organisme: 'Impôts (SIE)',
    kind: 'tva',
    conditions: { tva: ['reel-simplifie'] },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 3, jour: 'fin', siDecembre: '05-05' },
    paiement: true,
    detail: 'Régularisation de l’année, préparée dans l’écran TVA. Début mai pour un exercice civil.',
    lien: IMPOTS_PRO,
    source: 'Échéance déjà utilisée par l’application (core/agenda-ics.js) : début mai, sinon fin du 3ᵉ mois après la clôture.',
    ...COMMUN,
  },
  {
    id: 'tva-acompte-juillet',
    libelle: 'Acompte de TVA de juillet {annee}',
    organisme: 'Impôts (SIE)',
    kind: 'tva',
    conditions: { tva: ['reel-simplifie'], contexte: 'acompteTva' },
    periodicite: 'annee',
    date: { type: 'fixe', mois: 7, jour: 15 },
    paiement: true,
    detail: 'Réel simplifié : 55 % de la TVA de l’année précédente. Date indicative (entre le 15 et le 24 juillet).',
    lien: IMPOTS_PRO,
    source: 'Acompte CA12 déjà présent dans l’application (core/workspace/vat.js, vatAdvanceToPay).',
    ...COMMUN,
  },
  {
    id: 'tva-acompte-decembre',
    libelle: 'Acompte de TVA de décembre {annee}',
    organisme: 'Impôts (SIE)',
    kind: 'tva',
    conditions: { tva: ['reel-simplifie'], contexte: 'acompteTva' },
    periodicite: 'annee',
    date: { type: 'fixe', mois: 12, jour: 15 },
    paiement: true,
    detail: 'Réel simplifié : 40 % de la TVA de l’année précédente. Date indicative (entre le 15 et le 24 décembre).',
    lien: IMPOTS_PRO,
    source: 'Acompte CA12 déjà présent dans l’application (core/workspace/vat.js, vatAdvanceToPay).',
    ...COMMUN,
  },
  // ------------------------------------------------------------------ impôt sur les sociétés, comptes annuels
  {
    id: 'is-acomptes',
    libelle: 'Acompte d’impôt sur les sociétés ({n}/{total})',
    organisme: 'Impôts (SIE)',
    kind: 'is',
    conditions: { impot: 'is', contexte: 'is' },
    periodicite: 'exercice',
    date: { type: 'dates-exercice', dates: ['03-15', '06-15', '09-15', '12-15'] },
    paiement: true,
    montant: 'is',
    detail: 'Impôt sur les sociétés, payé en ligne depuis votre espace professionnel impots.gouv.fr.',
    lien: IMPOTS_PRO,
    source: 'Calendrier déjà utilisé par l’application (core/istax.js, IS_SCHEDULE_2026, CGI art. 1668).',
    ...COMMUN,
  },
  {
    id: 'is-solde',
    libelle: 'Solde de l’impôt sur les sociétés {annee}',
    organisme: 'Impôts (SIE)',
    kind: 'is',
    conditions: { impot: 'is', contexte: 'is' },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 4, jour: 15, siDecembre: '05-15' },
    paiement: true,
    montant: 'is',
    detail: 'Impôt sur les sociétés, payé en ligne depuis votre espace professionnel impots.gouv.fr.',
    lien: IMPOTS_PRO,
    source: 'Calendrier déjà utilisé par l’application (core/istax.js) : 15 du 4ᵉ mois après la clôture, 15 mai pour un exercice civil.',
    ...COMMUN,
  },
  {
    id: 'liasse',
    libelle: 'Déclaration de résultats {annee} (liasse fiscale)',
    organisme: 'Impôts (SIE)',
    kind: 'liasse',
    conditions: { formes: REEL },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 3, jour: 'fin', jours: 15, siDecembre: '05-20' },
    paiement: false,
    detail: 'Préparée avec votre expert-comptable à partir du bilan et du compte de résultat (écran Clôture).',
    lien: IMPOTS_PRO,
    source: 'Date déjà utilisée par l’application (core/fiscal-calendar.js, resultsDeadline).',
    ...COMMUN,
  },
  {
    id: 'das2',
    libelle: 'Honoraires versés en {annee} à déclarer (DAS2)',
    organisme: 'Impôts (SIE)',
    kind: 'das2',
    conditions: { formes: REEL, contexte: 'das2' },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 3, jour: 'fin', jours: 15, siDecembre: '05-20' },
    paiement: false,
    detail: 'Plus de 1 200 € versés à un même bénéficiaire (honoraires, commissions) : déclaration en même temps que la liasse.',
    lien: IMPOTS_PRO,
    source: 'Règle déjà présente dans l’application (core/fiscal-calendar.js, das2Beneficiaries).',
    ...COMMUN,
  },
  {
    id: 'comptes-approbation',
    libelle: 'Approbation des comptes {annee}',
    organisme: 'Associés (assemblée)',
    kind: 'ag',
    conditions: { formes: SOCIETES },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 6, jour: 'fin' },
    paiement: false,
    detail: 'Assemblée (ou décision de l’associé unique) dans les 6 mois suivant la clôture.',
    lien: 'https://entreprendre.service-public.fr',
    source: 'Règle déjà présente dans l’application (core/fiscal-calendar.js).',
    ...COMMUN,
  },
  {
    id: 'comptes-depot',
    libelle: 'Dépôt des comptes {annee} au greffe',
    organisme: 'Greffe (guichet unique INPI)',
    kind: 'greffe',
    conditions: { formes: SOCIETES },
    periodicite: 'exercice',
    date: { type: 'apres-cloture', mois: 7, jour: 'fin' },
    paiement: false,
    detail: 'Un mois après l’approbation (deux mois en ligne), sur le guichet unique de l’INPI.',
    lien: 'https://procedures.inpi.fr',
    source: 'Règle déjà présente dans l’application (core/fiscal-calendar.js).',
    ...COMMUN,
  },
  // ------------------------------------------------------------------ employeur
  {
    id: 'dsn',
    libelle: 'Déclaration sociale nominative (DSN) — {periode}',
    organisme: 'URSSAF (net-entreprises)',
    kind: 'dsn',
    conditions: { employeur: true },
    periodicite: 'mois',
    date: { type: 'jour-mois-suivant', jour: 15, parametre: 'dsnJour' },
    paiement: true,
    detail: 'Salaires du mois déclarés sur net-entreprises.fr, cotisations payées à la même date (le 5 ou le 15 selon votre entreprise).',
    lien: 'https://www.net-entreprises.fr',
    source: 'Échéance du 15 déjà utilisée par l’application (core/payroll.js, PAYROLL_DUE_2026) ; le 5 au choix dans le profil.',
    ...COMMUN,
  },
];

/** Règle par identifiant (erreur si elle n'existe pas). */
export function regle(id) {
  const r = REGLES.find((x) => x.id === id);
  if (!r) throw new Error(`Règle d’échéance inconnue : ${id}`);
  return r;
}
