/**
 * Fiche d'un article ouverte par la douchette hors de l'écran de vente : sur l'accueil de la caisse,
 * le catalogue et le stock (Paramètres › Prestations et articles) et la fiche elle-même, une rafale de
 * frappes suivie d'Entrée (même détection que l'écran de vente, core/pos/scan.js) ouvre la fiche de
 * l'article scanné, ou la page « code inconnu ». Rien n'est capturé quand on tape dans un champ ; dans
 * le formulaire d'article, le scan remplit le code-barres. Vente et inventaire : caisse-keys.js.
 * Aussi les boutons de la fiche (views/caisse-article.js) et « Vérifier un produit ».
 */

import { findByBarcode, isValidBarcode, normalizeBarcode } from '../../core/pos/barcode.js?v=a23c12d';
import { createBurst, productHash, scanTarget, unknownCodeHash } from '../../core/pos/scan.js?v=a23c12d';
import { isPosManager } from '../caisse-state.js?v=a23c12d';
import { render } from '../render.js?v=a23c12d';
import { ui, ws } from '../state.js?v=a23c12d';
import { toast } from '../store.js?v=a23c12d';
import { searchCatalog } from '../views/caisse.js?v=a23c12d';
import { canAddToTicket } from '../views/caisse-article.js?v=a23c12d';
import { actionsTable as caisse } from './caisse.js?v=a23c12d';

const catalog = () => ws.company.catalog || [];

/** Après le changement d'adresse (et l'affichage qui suit) : focus sur l'élément demandé. */
function focusAfterRoute(selector) {
  window.addEventListener('hashchange', () => requestAnimationFrame(() => document.querySelector(selector)?.focus()), { once: true });
}

/** Ouvre la fiche de l'article portant ce code, ou la page « code inconnu ». */
export function openByCode(raw) {
  const item = findByBarcode(catalog(), raw);
  ui.productCheck = null;
  location.hash = item ? productHash(item.id) : unknownCodeHash(normalizeBarcode(raw));
}

/** Scan reçu dans le formulaire d'article (focus sur un de ses boutons ou cases) : le code-barres est rempli. */
function fillBarcode(form, code) {
  const input = form.querySelector('[data-barcode-field]');
  if (!input) return false;
  input.value = normalizeBarcode(code);
  input.focus();
  toast(`Code-barres ${input.value} rempli dans la fiche.`);
  return true;
}

/** Champs où l'on tape du texte (une case à cocher ou un bouton ne reçoivent pas de saisie). */
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]';

const lookupBurst = createBurst({ minLength: 4 }); // codes internes courts acceptés hors des champs

/** Douchette sur les écrans qui ouvrent la fiche (accueil de la caisse, catalogue, fiche). */
export function lookupKeydown(e) {
  if (scanTarget(location.hash) !== 'fiche' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  // Saisie dans un champ (nom, prix, fonds de caisse, code-barres de la fiche…) : jamais capturée.
  if (t?.closest?.(TYPING)) return;
  // Dialogue ouvert (guide, visite) : il garde le clavier.
  if (document.querySelector('[aria-modal="true"]')) return;
  const now = performance.now();
  if (e.key.length === 1) return lookupBurst.char(e.key, now);
  const read = e.key === 'Enter' ? lookupBurst.enter(now) : null;
  if (!read) return;
  e.preventDefault(); // Entrée de la douchette : pas de clic sur le bouton ou le lien qui a le focus
  e.stopPropagation();
  const form = t?.closest?.('form[data-form="catalog-item"]');
  if (form && fillBarcode(form, read.code)) return;
  openByCode(read.code);
}

/** « Vérifier un produit » : code (douchette ou clavier) ou nom de l'article. */
export function checkSubmit(raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  const item = findByBarcode(catalog(), text);
  if (item) return openByCode(text);
  const found = searchCatalog(text);
  if (found.length === 1) {
    ui.productCheck = null;
    location.hash = productHash(found[0].id);
    return;
  }
  const code = normalizeBarcode(text);
  // Rien trouvé et forme d'un code-barres (au moins un chiffre) : page « code inconnu ».
  if (!found.length && isValidBarcode(code) && /\d/.test(code)) return openByCode(code);
  ui.productCheck = { query: text, results: found.map((i) => i.id) };
  ui.focusTarget = '#pos-check-input';
  render();
}

export const actionsTable = {
  'product-check-start': async () => {
    ui.productCheck = { query: '', results: [] };
    ui.focusTarget = '#pos-check-input';
    if (location.hash.replace(/\/$/, '') !== '#/caisse') {
      focusAfterRoute('#pos-check-input');
      location.hash = '#/caisse';
      return;
    }
    render();
  },
  'product-check-stop': async () => {
    ui.productCheck = null;
    render();
    document.querySelector('[data-action="product-check-start"]')?.focus();
  },
  'product-back': async () => {
    location.hash = ui.productFrom || '#/caisse';
  },
  'product-add': async ({ id }) => {
    if (!canAddToTicket()) return toast('Ouvrez d’abord la caisse pour ajouter un article au ticket.', true);
    location.hash = '#/caisse/vente';
    await caisse['pos-add']({ id });
  },
  'product-edit': async ({ id }) => {
    ui.catalogEdit = id;
    ui.catalogDraft = null;
    focusAfterRoute('form[data-form="catalog-item"] [name="label"]');
    location.hash = '#/parametres/catalogue';
  },
  'product-label': async ({ id }) => {
    ui.posLabels = { qty: { [id]: 1 } };
    location.hash = '#/caisse/etiquettes';
  },
  'product-create': async ({ el }) => {
    if (!isPosManager()) return toast('Code inconnu : demandez au responsable.', true);
    ui.catalogEdit = null;
    ui.catalogDraft = { barcode: normalizeBarcode(el.dataset.value) };
    focusAfterRoute('form[data-form="catalog-item"] [name="label"]');
    location.hash = '#/parametres/catalogue';
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', lookupKeydown, true);
  document.addEventListener('submit', (e) => {
    if (e.target.dataset?.form !== 'posx-check') return;
    e.preventDefault();
    checkSubmit(new FormData(e.target).get('code'));
  });
  // Retour de la fiche : vers l'écran d'où on l'a ouverte (accueil de la caisse, catalogue…).
  window.addEventListener('hashchange', (e) => {
    const from = new URL(e.oldURL || location.href).hash;
    if (scanTarget(location.hash) === 'fiche' && /^#\/caisse\/(article|code)-/.test(location.hash) && !/^#\/caisse\/(article|code)-/.test(from))
      ui.productFrom = from || '#/caisse';
  });
}
