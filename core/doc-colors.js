/**
 * Couleur des documents de vente (devis, factures, avoirs, bons) : une palette fermée de couleurs
 * présélectionnées, toutes lisibles (texte blanc sur le bandeau du tableau et texte coloré sur fond
 * blanc d'un contraste d'au moins 4,5:1, WCAG AA). Pas de saisie libre : un document reste toujours
 * lisible, à l'écran comme imprimé.
 *
 * La couleur est une présentation, pas une mention légale :
 *  - brouillon : `inv.docColor` (choix sur la pièce), sinon la couleur par défaut de l'entreprise
 *    (`company.docColor`, Paramètres), sinon le bleu marine historique ;
 *  - pièce émise : `company.docColors[id]` (réglage de l'entreprise, synchronisé par
 *    merge_structure_settings) ; la pièce émise est figée en base et son empreinte (signature en ligne)
 *    ne dépend jamais de la couleur. À l'émission, la couleur du brouillon y est reportée ; une pièce
 *    émise sans couleur enregistrée (toutes celles d'avant cette fonction) reste en bleu marine.
 */

/** Couleur historique (rendu inchangé des documents existants). */
export const DEFAULT_DOC_COLOR = 'marine';

/**
 * Palette : couleur principale (bandeau du tableau, titre, nom de l'émetteur, total) et couleur
 * d'accent (filets, puces : décoratifs, jamais porteurs de texte).
 */
export const DOC_COLORS = [
  { id: 'marine', name: 'Bleu marine', main: '#1c2b4a', accent: '#c99a54' },
  { id: 'bleu', name: 'Bleu roi', main: '#1d4ed8', accent: '#7fb2f0' },
  { id: 'turquoise', name: 'Turquoise', main: '#0e6670', accent: '#4fc1b5' },
  { id: 'sapin', name: 'Vert sapin', main: '#1f5135', accent: '#9cc27a' },
  { id: 'anthracite', name: 'Anthracite', main: '#2f3437', accent: '#e0a43a' },
  { id: 'violet', name: 'Violet', main: '#5b2a86', accent: '#c4a7e7' },
  { id: 'framboise', name: 'Framboise', main: '#9d174d', accent: '#f0a6c0' },
  { id: 'bordeaux', name: 'Bordeaux', main: '#7a1f33', accent: '#d4a373' },
  { id: 'terracotta', name: 'Terracotta', main: '#a0442a', accent: '#e9b384' },
];

const BY_ID = new Map(DOC_COLORS.map((c) => [c.id, c]));

/** Identifiant connu de la palette. */
export const isDocColor = (id) => typeof id === 'string' && BY_ID.has(id);

/** Couleur de la palette ; un identifiant inconnu (réglage abîmé, version future) donne le bleu marine. */
export const docColor = (id) => BY_ID.get(id) || BY_ID.get(DEFAULT_DOC_COLOR);

// ---------------------------------------------------------------- contraste (WCAG 2.1)

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Luminance relative d'une couleur « #rrggbb ». */
export function luminance(hex) {
  const [r, g, b] = channels(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste entre deux couleurs (1 à 21). */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------- PDF

// Valeurs exactes du rendu historique (core/facturx.js) : un document en bleu marine reste identique.
const LEGACY_RGB = { marine: { main: [0.11, 0.169, 0.29], accent: [0.788, 0.604, 0.329] } };
const rgb = (hex) => channels(hex).map((v) => Math.round(v * 1000) / 1000);

/** Couleurs du PDF (composantes 0 à 1) : { main, accent }. */
export function pdfColors(id) {
  const c = docColor(id);
  return LEGACY_RGB[c.id] || { main: rgb(c.main), accent: rgb(c.accent) };
}

// ---------------------------------------------------------------- couleur d'une pièce

/** Couleur par défaut de l'entreprise (Paramètres), appliquée aux nouvelles pièces. */
export const companyDocColor = (company) => (isDocColor(company?.docColor) ? company.docColor : DEFAULT_DOC_COLOR);

/** Identifiant de la couleur d'une pièce (brouillon ou émise). */
export function pieceColorId(inv, company) {
  if (inv?.status === 'issued') {
    const stored = company?.docColors?.[inv.id];
    return isDocColor(stored) ? stored : DEFAULT_DOC_COLOR;
  }
  return isDocColor(inv?.docColor) ? inv.docColor : companyDocColor(company);
}

/** Couleur d'une pièce (entrée de la palette). */
export const pieceColor = (inv, company) => docColor(pieceColorId(inv, company));

/** Variables CSS de l'aperçu à l'écran et de la page de signature. */
export const cssVars = (id) => `--doc-main:${docColor(id).main};--doc-accent:${docColor(id).accent}`;

/**
 * Couleur d'une pièce émise, enregistrée dans les réglages de l'entreprise (le bleu marine n'est pas
 * enregistré : c'est la couleur d'une pièce émise sans réglage). Renvoie vrai si le réglage change.
 */
export function storeIssuedColor(company, invoiceId, id) {
  if (!isDocColor(id)) throw new Error('Couleur inconnue.');
  const current = { ...(company.docColors || {}) };
  if ((current[invoiceId] || DEFAULT_DOC_COLOR) === id) return false;
  if (id === DEFAULT_DOC_COLOR) delete current[invoiceId];
  else current[invoiceId] = id;
  if (Object.keys(current).length) company.docColors = current;
  else delete company.docColors;
  return true;
}

/**
 * Émission : la couleur du brouillon (ou celle par défaut de l'entreprise) est reportée dans les
 * réglages de l'entreprise (la pièce figée ne la porte pas : InvoiceBook.issue la retire, et son
 * empreinte n'en dépend pas). `store: false` (réglage non enregistrable par ce compte) : la pièce émise sera en bleu marine.
 */
export function pinIssuedColor(company, draft, issued, { store = true } = {}) {
  const id = pieceColorId({ ...draft, status: 'draft' }, company);
  if (store) storeIssuedColor(company, issued.id, id);
}

/** Couleur reprise d'une pièce émise (devis transformé en facture ou en acompte) : { docColor } ou rien. */
export function inheritedColor(company, source) {
  const stored = company?.docColors?.[source?.id];
  return isDocColor(stored) ? { docColor: stored } : {};
}
