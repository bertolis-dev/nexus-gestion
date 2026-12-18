/**
 * Entreprise : forme juridique d'après l'annuaire des entreprises, numéro de TVA intracommunautaire,
 * fiche créée à partir des réponses de l'assistant d'installation (§3.1).
 */

import { firstFiscalYear } from './dates.js?v=6eebe11';
import { registrationFromProfession } from './company-identity.js?v=6eebe11';

/** Formes juridiques prises en charge par Nexus Gestion (contrôlées aussi en base). */
export const SUPPORTED_LEGAL_FORMS = ['EI', 'EURL', 'SARL', 'SAS', 'SASU'];

// Catégories juridiques de l'INSEE : 1xxx = personne physique (entreprise individuelle).
const NATURES = { 5498: 'EURL', 5499: 'SARL', 5710: 'SAS', 5720: 'SASU' };

/** Forme juridique d'après la catégorie juridique INSEE, ou null si elle n'est pas prise en charge. */
export function legalFormFromNature(code) {
  const n = String(code ?? '');
  if (/^1\d{3}$/.test(n)) return 'EI';
  return NATURES[n] || null;
}

/** Fiche issue de l'API Recherche d'entreprises (premier résultat pour ce SIREN). */
export function companyFromSearch(result, siren) {
  if (!result || result.siren !== siren) throw new Error('Aucune entreprise trouvée pour ce SIREN');
  const full = result.nom_complet || '';
  // L'API ajoute le sigle entre parenthèses, même quand il répète le nom (« QONTO (QONTO) »).
  const name = full.replace(/\s*\(([^)]*)\)$/, (m, sigle) => (full.startsWith(sigle) ? '' : m));
  const legalForm = legalFormFromNature(result.nature_juridique);
  const company = { name, address: result.siege?.adresse || '', legalForm };
  if (!legalForm) {
    company.warning = `Nexus Gestion prend en charge les EI, EURL, SARL, SAS et SASU : la forme juridique de cette entreprise (catégorie ${result.nature_juridique || 'inconnue'}) n'en fait pas partie.`;
  }
  return company;
}

/** Numéro de TVA intracommunautaire français : FR + clé (12 + 3 × (SIREN mod 97)) mod 97 + SIREN. */
export const vatNumberFromSiren = (siren) => `FR${String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, '0')}${siren}`;

const MICRO_ACTIVITIES = {
  'bic-vente': 'BIC, ventes de marchandises',
  'bic-services': 'BIC, prestations commerciales ou artisanales',
  bnc: 'BNC, prestations libérales',
};
const PROFESSION_LABELS = { artisan: 'artisan', commercant: 'commerçant', liberal: 'profession libérale' };

/**
 * Réponses de l'étape « Quelques questions » : premier message à afficher s'il manque une réponse,
 * sinon null. Aucune réponse n'est présélectionnée : chacune est demandée explicitement.
 */
export function onboardingAnswersProblem(d = {}) {
  const ei = d.legalForm === 'EI';
  if (ei && d.micro !== 'oui' && d.micro !== 'non') return 'Indiquez si vous êtes micro-entrepreneur (auto-entrepreneur) ou au régime réel.';
  if (ei && !PROFESSION_LABELS[d.profession])
    return 'Indiquez votre activité : artisan, commerçant ou profession libérale (elle décide de votre immatriculation).';
  if (ei && d.micro === 'oui' && !MICRO_ACTIVITIES[d.microActivity])
    return 'Indiquez la catégorie de votre activité déclarée à l’URSSAF : BIC (ventes, prestations commerciales ou artisanales) ou BNC (prestations libérales).';
  if (d.chargesVat !== 'oui' && d.chargesVat !== 'non') return 'Indiquez si vous facturez la TVA à vos clients.';
  if (d.chargesVat === 'oui' && d.vatFrequency !== 'mensuelle' && d.vatFrequency !== 'annuelle')
    return 'Indiquez si vous déclarez la TVA chaque mois ou une fois par an.';
  if (!['biens', 'services', 'mixte'].includes(d.nature)) return 'Indiquez si vous vendez des biens, des services ou les deux.';
  return null;
}

/** Fiche de l'entreprise à partir des réponses de l'assistant (régimes fiscal et de TVA déduits). */
export function companyFromOnboarding(d) {
  if (!SUPPORTED_LEGAL_FORMS.includes(d.legalForm)) throw new Error('Choisissez une forme juridique prise en charge (EI, EURL, SARL, SAS ou SASU).');
  const missing = onboardingAnswersProblem(d);
  if (missing) throw new Error(missing);
  const siren = String(d.siren || '').replace(/\s/g, '');
  const ei = d.legalForm === 'EI';
  const micro = ei && d.micro === 'oui';
  const vatRegime = d.chargesVat === 'non' ? 'franchise' : d.vatFrequency === 'annuelle' ? 'reel-simplifie' : 'reel-normal';
  // Micro : catégorie déclarée à l'URSSAF (BIC ou BNC) ; sinon déduite de ce qui est vendu.
  const microActivity = micro ? d.microActivity : d.nature === 'biens' ? 'bic-vente' : 'bnc';
  return {
    name: String(d.name || '').trim(),
    siren,
    address: String(d.address || '').trim(),
    legalForm: d.legalForm,
    capital: '',
    vatRegime,
    vatNumber: vatRegime === 'franchise' ? '' : vatNumberFromSiren(siren),
    vatOnDebits: false,
    taxRegime: micro ? (microActivity === 'bnc' ? 'micro-bnc' : 'micro-bic') : ei ? 'ir-reel' : 'is-reel',
    microActivity,
    defaultNature: d.nature === 'biens' ? 'biens' : 'services',
    fiscalYear: firstFiscalYear({ end: d.fyEnd, activityStart: d.activityStart || null }),
    paymentTermsDays: 30,
    activityStart: d.activityStart || null,
    // Entrepreneur individuel : activité (immatriculation RNE pour un artisan, aucune pour un libéral,
    // RCS et ville du greffe pour un commerçant qui l'a indiquée).
    ...(ei ? { profession: d.profession, ...registrationFromProfession(d.profession, d.greffe) } : {}),
    ...(ei && d.profession === 'artisan' ? { artisan: true } : {}),
  };
}

/** Récapitulatif « Vous êtes : … » avant de terminer l'assistant (une phrase par point). */
export function onboardingSummary(d = {}) {
  const ei = d.legalForm === 'EI';
  const fr = (iso) =>
    String(iso || '')
      .split('-')
      .reverse()
      .join('/');
  const out = [];
  out.push(ei ? 'Entreprise individuelle (EI)' : `Société (${d.legalForm})`);
  if (ei) out.push(d.micro === 'oui' ? `Micro-entrepreneur — ${MICRO_ACTIVITIES[d.microActivity] || 'catégorie à préciser'}` : 'Au régime réel d’imposition');
  if (ei && PROFESSION_LABELS[d.profession]) {
    const reg = { artisan: 'immatriculé au registre national des entreprises', liberal: 'sans immatriculation (SIREN seul)' }[d.profession];
    const greffe = String(d.greffe || '').trim();
    out.push(`Activité : ${PROFESSION_LABELS[d.profession]}${reg ? `, ${reg}` : greffe ? `, RCS ${greffe}` : ', RCS à préciser dans les Paramètres'}`);
  }
  out.push(
    d.chargesVat === 'non'
      ? 'En franchise de TVA : vos factures portent « TVA non applicable, art. 293 B du CGI »'
      : `Vous facturez la TVA et la déclarez ${d.vatFrequency === 'annuelle' ? 'une fois par an (CA12)' : 'chaque mois (CA3)'}`,
  );
  out.push(`Vous vendez ${{ biens: 'des biens', services: 'des services', mixte: 'des biens et des services' }[d.nature] || '—'}`);
  try {
    const fy = firstFiscalYear({ end: d.fyEnd, activityStart: d.activityStart || null });
    out.push(`Premier exercice comptable : du ${fr(fy.start)} au ${fr(fy.end)}`);
  } catch {
    // date de fin invalide : signalée à l'étape 2
  }
  return out;
}

/**
 * Entreprise à ouvrir après la connexion : la seule, ou la dernière ouverte si elle est toujours
 * accessible ; sinon null (l'utilisateur choisit dans la liste).
 */
export function pickStructure(structures, lastId) {
  if (structures.length === 1) return structures[0].id;
  return structures.some((s) => s.id === lastId) ? lastId : null;
}
