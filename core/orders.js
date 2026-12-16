/**
 * Bons de commande et bons de livraison : pièces commerciales liées (bon de commande reçu du client ou
 * émis → bon(s) de livraison → facture). Numérotés à l'émission dans leur propre série (« BC-2026-0001 »,
 * « BL-2026-0001 »), ils ne génèrent aucune écriture ni TVA : seule la facture qui en découle compte.
 * Les bons vivent dans le carnet des factures (InvoiceBook, types « order » et « delivery ») ; ces
 * fonctions pures y lisent les liens (orderRef, deliveryRefs, orderLine) et préparent les brouillons.
 */

import { InvoiceError } from './invoices.js?v=c32d147';
import { inheritedColor } from './doc-colors.js?v=c32d147';

/** Sens d'un bon de commande : reçu du client (sa commande) ou émis par l'entreprise (confirmation). */
export const ORDER_DIRECTIONS = { received: 'Reçu du client', issued: 'Émis (confirmation de commande)' };

export const DELIVERY_STATUS = {
  none: { label: 'À livrer', tone: 'info' },
  partial: { label: 'Livré partiellement', tone: 'warning' },
  full: { label: 'Livré totalement', tone: 'success' },
};

const milli = (q) => Math.round(Number(q) * 1000);
const issued = (d) => d.status === 'issued';

/** Bons de livraison rattachés à un bon de commande (émis seulement, sauf `drafts`). */
export function orderDeliveries(book, order, { drafts = false } = {}) {
  if (!order?.number) return [];
  return book.invoices.filter((i) => i.type === 'delivery' && i.orderRef === order.number && (drafts || issued(i)));
}

/** Quantités livrées (en millièmes) par ligne du bon de commande, d'après les bons de livraison émis. */
export function deliveredByLine(book, order) {
  const out = order.lines.map(() => 0);
  for (const bl of orderDeliveries(book, order))
    for (const l of bl.lines) if (Number.isInteger(l.orderLine) && l.orderLine < out.length) out[l.orderLine] += milli(l.qty);
  return out;
}

/** État de livraison d'un bon de commande : 'none', 'partial' ou 'full'. */
export function deliveryStatus(book, order) {
  const done = deliveredByLine(book, order);
  if (done.every((q) => q === 0)) return 'none';
  return order.lines.every((l, i) => done[i] >= milli(l.qty)) ? 'full' : 'partial';
}

/** Lignes restant à livrer (quantité restante), avec l'indice de la ligne commandée. */
export function remainingLines(book, order) {
  const done = deliveredByLine(book, order);
  return order.lines.map((l, i) => ({ ...structuredClone(l), qty: (milli(l.qty) - done[i]) / 1000, orderLine: i })).filter((l) => l.qty > 0);
}

/** Facture (brouillon ou émise) qui reprend ce bon, sinon null. */
export function invoiceOf(book, doc) {
  if (!doc?.number) return null;
  const ref = doc.type === 'delivery' ? (i) => (i.deliveryRefs || []).includes(doc.number) : (i) => i.orderRef === doc.number;
  return book.invoices.find((i) => i.type === 'invoice' && ref(i)) || null;
}

const keep = (src, keys) => Object.fromEntries(keys.filter((k) => src[k]).map((k) => [k, structuredClone(src[k])]));

function mustBeIssued(doc, type, label) {
  if (doc.type !== type || !issued(doc)) throw new InvoiceError(`Seul un ${label} émis se transforme.`);
}

/** Brouillon de bon de livraison pour ce qui reste à livrer d'un bon de commande émis. */
export function createDeliveryFromOrder(book, orderId, { issueDate }) {
  const order = book.get(orderId);
  mustBeIssued(order, 'order', 'bon de commande');
  const lines = remainingLines(book, order);
  if (!lines.length) throw new InvoiceError(`Le bon de commande ${order.number} est déjà livré en totalité.`);
  return book.createDraft({
    type: 'delivery',
    client: structuredClone(order.client),
    lines,
    issueDate,
    dueDate: issueDate,
    orderRef: order.number,
    ...keep(order, ['clientRef', 'lang', 'deliveryAddress']),
  });
}

/**
 * Brouillon de facture reprenant les lignes d'un bon de commande (toute la commande) ou d'un bon de
 * livraison (ce qui a été livré), avec les références du bon de commande et des livraisons.
 */
export function invoiceFromOrder(book, docId, { issueDate, dueDate }) {
  const doc = book.get(docId);
  if (doc.type === 'delivery') {
    mustBeIssued(doc, 'delivery', 'bon de livraison');
    return book.createDraft({
      type: 'invoice',
      client: structuredClone(doc.client),
      lines: doc.lines.map(({ orderLine: _o, ...l }) => structuredClone(l)),
      issueDate,
      dueDate,
      deliveryRefs: [doc.number],
      deliveryDate: doc.dueDate,
      ...keep(doc, ['orderRef', 'clientRef', 'lang', 'deliveryAddress']),
    });
  }
  mustBeIssued(doc, 'order', 'bon de commande');
  const deliveries = orderDeliveries(book, doc).map((d) => d.number);
  return book.createDraft({
    type: 'invoice',
    client: structuredClone(doc.client),
    lines: structuredClone(doc.lines),
    issueDate,
    dueDate,
    orderRef: doc.number,
    ...(deliveries.length ? { deliveryRefs: deliveries } : {}),
    ...keep(doc, ['clientRef', 'lang', 'deliveryAddress']),
  });
}

/**
 * Brouillon de facture d'acompte d'un devis émis (accepté) : `percent` % de la base HT, une ligne par
 * taux de TVA du devis, avec la référence du devis (déduit ensuite de la facture finale).
 */
export function depositFromQuote(book, quoteId, { issueDate, percent = 30 }) {
  const q = book.get(quoteId);
  if (q.type !== 'quote' || q.status !== 'issued') throw new InvoiceError('Seul un devis émis donne lieu à un acompte.');
  if (!(percent > 0 && percent <= 100)) throw new InvoiceError('Le pourcentage d’acompte doit être compris entre 1 et 100 %.');
  const nature = q.lines.some((l) => l.nature === 'biens') ? 'biens' : 'services';
  const lines = q.totals.vatBreakdown
    .filter((v) => v.base > 0)
    .map((v) => ({
      label: `Acompte de ${String(percent).replace('.', ',')} % sur le devis ${q.number}`,
      qty: 1,
      unitPrice: Math.round((v.base * percent) / 100),
      vatRateBp: v.rateBp,
      nature,
    }));
  return book.createDraft({
    type: 'deposit',
    client: structuredClone(q.client),
    lines,
    issueDate,
    dueDate: issueDate,
    quoteRef: q.number,
    ...keep(q, ['lang']),
    ...inheritedColor(book.company, q), // couleur du devis
  });
}
