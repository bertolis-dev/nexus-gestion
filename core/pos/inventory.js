/**
 * Inventaire à la douchette : chaque scan compte un article ; le compté est comparé au stock théorique
 * (core/stock.js) et l'écart devient un mouvement de stock « Inventaire » (company.stockMoves, réglage
 * synchronisé, autorisé aux collaborateurs par la migration 0037).
 */

export class InventoryError extends Error {}

const round3 = (q) => Math.round(q * 1000) / 1000;

/** Compte d'un article augmenté (scan) ou fixé (saisie) ; renvoie un nouvel objet { [itemId]: qty }. */
export function countItem(counts, itemId, qty, { set = false } = {}) {
  const q = Number(String(qty).replace(',', '.'));
  if (!Number.isFinite(q) || Math.round(q * 1000) !== q * 1000 || Math.abs(q) > 1e6) throw new InventoryError('Quantité illisible (3 décimales au plus).');
  const next = round3(set ? q : (counts[itemId] || 0) + q);
  if (next < 0) throw new InventoryError('Le compté ne peut pas être négatif.');
  return { ...counts, [itemId]: next };
}

/**
 * Lignes de l'inventaire : un article suivi en stock par ligne, compté ou non. Sans « compter à zéro
 * les articles non scannés », un article non compté est laissé tel quel (pas d'écart).
 * @param levels stockLevels() : [{ item, level }]
 * @returns {{ item, expected, counted: number|null, gap: number }[]}
 */
export function inventoryRows(levels, counts = {}, { zeroMissing = false } = {}) {
  return levels.map(({ item, level }) => {
    const counted = counts[item.id] ?? (zeroMissing ? 0 : null);
    return { item, expected: level, counted, gap: counted == null ? 0 : round3(counted - level) };
  });
}

/** Articles comptés qui ne sont pas suivis en stock (signalés, sans mouvement). */
export const untrackedCounted = (catalog = [], counts = {}) => catalog.filter((i) => !i.tracked && counts[i.id] != null);

/** Mouvements à enregistrer : un par article dont le compté diffère du théorique. */
export function inventoryMoves(rows, { date }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new InventoryError('Indiquez la date de l’inventaire.');
  const reason = `Inventaire du ${date.split('-').reverse().join('/')}`;
  return rows.filter((r) => r.counted != null && r.gap !== 0).map((r) => ({ date, itemId: r.item.id, qty: r.gap, reason }));
}
