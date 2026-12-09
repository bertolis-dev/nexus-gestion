/**
 * Catalogue des prestations et articles (company.catalog) : désignation, prix unitaire HT en
 * centimes, taux de TVA et nature, proposés pendant la saisie d'une ligne de facture ou de devis.
 */

import { checkBarcode } from './pos/barcode.js?v=db4e67d';

const key = (label) =>
  String(label || '')
    .trim()
    .toLocaleLowerCase('fr');

export class CatalogError extends Error {}

/** Ajoute (ou remplace, même désignation) une prestation ; renvoie le nouveau catalogue trié. */
export function saveCatalogItem(
  catalog = [],
  {
    id,
    label,
    unitPrice,
    vatRateBp,
    nature = 'services',
    tracked = false,
    stockInitial = 0,
    stockAlert = null,
    barcode = '',
    priceTtc = null,
    favorite = false,
    category = '',
  },
) {
  const name = String(label || '').trim();
  if (!name) throw new CatalogError('Indiquez la désignation de la prestation.');
  if (name.length > 200) throw new CatalogError('Désignation trop longue (200 caractères au plus).');
  if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) throw new CatalogError('Prix unitaire illisible (exemple : 1 234,56).');
  if (!Number.isInteger(vatRateBp) || vatRateBp < 0 || vatRateBp > 10000) throw new CatalogError('Taux de TVA invalide.');
  const item = {
    id: id || `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: name,
    unitPrice,
    vatRateBp,
    nature: nature === 'biens' ? 'biens' : 'services',
  };
  // Caisse : code-barres (texte, zéros de tête gardés, unique dans le dossier), prix TTC affiché en magasin, favori.
  const code = checkBarcode(catalog, barcode, { itemId: item.id });
  if (code) item.barcode = code;
  if (priceTtc !== null && priceTtc !== '') {
    if (!Number.isSafeInteger(priceTtc) || priceTtc < 0) throw new CatalogError('Prix TTC illisible (exemple : 12,90).');
    item.priceTtc = priceTtc;
  }
  if (favorite) item.favorite = true;
  // Catégorie libre (onglet de l'écran Caisse : « Papeterie », « Boissons »…).
  const cat = String(category || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (cat.length > 40) throw new CatalogError('Catégorie trop longue (40 caractères au plus).');
  // Même catégorie écrite autrement (« epicerie ») : on reprend l'orthographe déjà utilisée.
  if (cat) item.category = catalogCategories(catalog.filter((c) => c.id !== item.id)).find((c) => categoryKey(c) === categoryKey(cat)) || cat;
  // Article suivi en stock (core/stock.js) : stock de départ et seuil d'alerte facultatif.
  if (tracked) {
    const qty = (v) =>
      Number(
        String(v ?? '')
          .replace(/[\s\u00a0\u202f]/g, '')
          .replace(',', '.'),
      );
    if (!Number.isFinite(qty(stockInitial)) || qty(stockInitial) < 0) throw new CatalogError('Stock de départ illisible.');
    if (stockAlert !== null && stockAlert !== '' && (!Number.isFinite(qty(stockAlert)) || qty(stockAlert) < 0))
      throw new CatalogError('Seuil d’alerte illisible.');
    Object.assign(item, { tracked: true, stockInitial: qty(stockInitial), stockAlert: stockAlert === null || stockAlert === '' ? null : qty(stockAlert) });
  }
  const rest = catalog.filter((c) => c.id !== item.id && key(c.label) !== key(name));
  const same = catalog.find((c) => c.id !== item.id && key(c.label) === key(name));
  if (same && id) throw new CatalogError(`Un autre article s’appelle déjà « ${same.label} ».`);
  return [...rest, item].sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

export const removeCatalogItem = (catalog = [], id) => catalog.filter((c) => c.id !== id);

/** Prestation dont la désignation correspond exactement (casse et espaces ignorés), ou null. */
export function findCatalogItem(catalog = [], label) {
  const k = key(label);
  return (k && catalog.find((c) => key(c.label) === k)) || null;
}

export const categoryKey = (s) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');

/** Catégories du catalogue, sans doublon (casse et accents ignorés), dans l'ordre alphabétique. */
export function catalogCategories(catalog = []) {
  const seen = new Map();
  for (const i of catalog) if (i.category && !seen.has(categoryKey(i.category))) seen.set(categoryKey(i.category), i.category);
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
}
