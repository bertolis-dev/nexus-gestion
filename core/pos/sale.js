/**
 * Ventes de caisse : ticket figé (lignes, prix et taux appliqués, totaux, règlements), retours liés
 * au ticket d'origine, ouverture et clôture de caisse. Une vente n'est jamais modifiée : une
 * correction est un retour (opération en moins) rattaché à la vente.
 */

import { divRound, sum } from '../money.js?v=e5d40c4';
import { cartTotals, lineTtc } from './cart.js?v=e5d40c4';
import { PaymentError, checkPayments, methodTotals } from './payments.js?v=e5d40c4';

export class SaleError extends Error {}

/**
 * Ticket à 0,00 € (remise de 100 %) : refusé, ici comme par la base (un règlement d'au moins un centime
 * est exigé). Une vente porte un règlement : sans encaissement il n'y a ni recette à enregistrer ni
 * ticket à remettre ; un article offert est une sortie de stock, pas une vente.
 */
export const ZERO_TICKET =
  'Ticket à 0,00 € : rien à encaisser. Retirez la remise ; un article offert se note en correction de stock (« Entrée ou correction de stock », sous le catalogue).';

/**
 * Retour qui compte comme rendu (quantités, plafond carte, stock, facture du ticket) : tous, sauf ceux
 * dont le remboursement carte a été refusé par le prestataire — le client n'a rien reçu, le retour peut
 * être refait (en espèces par exemple). Même règle dans la base (migration 0037, pos_record_return).
 */
export const countsAsReturned = (r) => r.refund?.status !== 'failed';

/** Quantité rendue : positive, 3 décimales au plus (comme les quantités du ticket). */
const qtyOk = (q) => q > 0 && Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6;

const pad = (n, w) => String(n).padStart(w, '0');
/** Jour de l'opération à l'heure de Paris (une vente à 23 h 30 reste sur sa journée). */
export const parisDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** Numéro de ticket ou de retour : T2026-000001 / R2026-000001 (TEST- devant en mode test). */
export const ticketNumber = (prefix, year, n, mode = 'live') => `${mode === 'test' ? 'TEST-' : ''}${prefix}${year}-${pad(n, 6)}`;

/**
 * Vente prête à enregistrer, à partir des lignes du panier et des règlements confirmés.
 * Vente faite hors connexion (core/pos/offline.js) : `localAt` (date et heure sur le poste) fixe le jour
 * de la vente ; `at` reste l'heure d'enregistrement par la base.
 * @param {{ lines, payments: { method: 'cash'|'card'|'cheque'|'voucher', amount, given?, change?, attemptId?, paymentIntentId? }[], loyalty? }} p
 */
export function buildSale({ id, number, registerId, sessionId, cashier, at, mode = 'live', lines, payments, loyalty = null, localAt = null, offline = null }) {
  if (!lines.length) throw new SaleError('Le panier est vide.');
  const totals = cartTotals(lines);
  if (lines.some((l) => !Number.isSafeInteger(l.loyaltyCents || 0) || l.loyaltyCents < 0 || lineTtc(l) < 0)) throw new SaleError('Remise fidélité invalide.');
  if (!(totals.totalTtc > 0)) throw new SaleError(ZERO_TICKET);
  if (!loyalty && lines.some((l) => l.loyaltyCents)) throw new SaleError('Remise fidélité sans carte de fidélité.');
  try {
    checkPayments(totals.totalTtc, payments);
  } catch (err) {
    if (err instanceof PaymentError) throw new SaleError(err.message);
    throw err;
  }
  return {
    id,
    number,
    registerId,
    sessionId,
    cashier,
    at,
    date: parisDate(localAt || at),
    ...(localAt ? { localAt } : {}),
    ...(offline ? { offline: structuredClone(offline) } : {}),
    mode,
    lines: lines.map((l) => ({ ...l, ttc: lineTtc(l) })),
    totals,
    payments: structuredClone(payments),
    ...(loyalty ? { loyalty: structuredClone(loyalty) } : {}),
    invoiceId: null,
  };
}

/**
 * Quantités et montants déjà rendus par ligne de la vente : { [lineIndex]: { qty, ttc } }. Un retour
 * dont le remboursement a été refusé ne compte pas (countsAsReturned).
 */
export function returnedByLine(sale, returns = []) {
  const out = {};
  for (const r of returns.filter((x) => x.saleId === sale.id && countsAsReturned(x))) {
    for (const l of r.lines) {
      const o = (out[l.lineIndex] ||= { qty: 0, ttc: 0 });
      o.qty = Math.round((o.qty + l.qty) * 1000) / 1000;
      o.ttc += l.ttc;
    }
  }
  return out;
}

/**
 * Retour (complet ou partiel) sur un ticket : quantités contrôlées contre ce qui reste à rendre ;
 * le dernier retour d'une ligne reprend exactement le reste de son montant (pas d'écart d'arrondi).
 * @param {{ lineIndex: number, qty: number, resellable: boolean }[]} wanted
 */
export function buildReturn(sale, previous, { id, number, at, user, reason, wanted, refundMethod }) {
  if (sale.mode !== 'live' && sale.mode !== 'test') throw new SaleError('Vente inconnue.');
  const motive = String(reason || '').trim();
  if (!motive) throw new SaleError('Indiquez le motif du retour.');
  const done = returnedByLine(sale, previous);
  const lines = [];
  const asked = wanted.filter((w) => Number(w.qty));
  if (new Set(asked.map((w) => w.lineIndex)).size !== asked.length) throw new SaleError('Une même ligne apparaît deux fois dans le retour.');
  for (const w of wanted) {
    const line = Number.isInteger(w.lineIndex) && w.lineIndex >= 0 ? sale.lines[w.lineIndex] : null;
    if (!line) throw new SaleError('Ligne de ticket inconnue.');
    const qty = Number(w.qty);
    if (!qty) continue;
    if (!qtyOk(qty)) throw new SaleError(`« ${line.label} » : quantité rendue invalide (un nombre positif, 3 décimales au plus).`);
    const already = done[w.lineIndex] || { qty: 0, ttc: 0 };
    const left = Math.round((line.qty - already.qty) * 1000) / 1000;
    if (!(qty > 0) || qty > left)
      throw new SaleError(
        `« ${line.label} » : ${String(left).replace('.', ',')} au plus ${left > 1 ? 'peuvent encore être rendus' : 'peut encore être rendu'}.`,
      );
    const ttc = qty === left ? line.ttc - already.ttc : Math.min(partialTtc(line, qty), line.ttc - already.ttc);
    lines.push({
      lineIndex: w.lineIndex,
      itemId: line.itemId,
      label: line.label,
      qty,
      ttc,
      vatRateBp: line.vatRateBp,
      nature: line.nature,
      resellable: Boolean(w.resellable),
    });
  }
  if (!lines.length) throw new SaleError('Choisissez au moins un article à rendre.');
  const totals = returnTotals(lines);
  // Retour à 0,00 € (quantité infime, article offert) : rien à rembourser, pas de numéro de retour.
  if (!(totals.totalTtc > 0)) throw new SaleError('Montant rendu nul : augmentez la quantité (un retour rembourse au moins 0,01 €).');
  const cardPaid = sum(sale.payments.filter((p) => p.method === 'card').map((p) => p.amount));
  const cardRefunded = sum(previous.filter((r) => r.saleId === sale.id && r.refund.method === 'card' && countsAsReturned(r)).map((r) => r.refund.amount));
  if (refundMethod === 'card' && totals.totalTtc > cardPaid - cardRefunded)
    throw new SaleError('Le remboursement sur carte dépasse ce qui reste du paiement par carte de ce ticket.');
  return {
    id,
    number,
    saleId: sale.id,
    saleNumber: sale.number,
    registerId: sale.registerId,
    at,
    date: parisDate(at),
    mode: sale.mode,
    user,
    reason: motive.slice(0, 200),
    lines,
    totals,
    refund: { method: refundMethod === 'card' ? 'card' : 'cash', amount: totals.totalTtc, status: refundMethod === 'card' ? 'pending' : 'done' },
  };
}

/**
 * Montant d'une quantité partielle d'une ligne : prix et remise en % recalculés sur la quantité, part de
 * remise fidélité au prorata de la quantité (jamais négatif).
 */
export function partialTtc(line, qty) {
  const own = lineTtc({ ...line, qty, loyaltyCents: 0 });
  const loyalty = divRound((line.loyaltyCents || 0) * Math.round(qty * 1000), Math.round(line.qty * 1000));
  return Math.max(0, own - loyalty);
}

/** Totaux d'un retour, même méthode que le ticket (TVA extraite du TTC par taux). */
export function returnTotals(lines) {
  const t = cartTotals(lines.map((l) => ({ ...l, unitTtc: l.ttc, qty: 1, discountBp: 0 })));
  return t;
}

/**
 * Récapitulatif d'une session de caisse : ventes et retours par mode (espèces, carte, chèque,
 * titre-restaurant), espèces attendues (fonds initial + ventes en espèces − remboursements en espèces).
 */
export function sessionSummary(session, sales, returns) {
  const mine = sales.filter((s) => s.sessionId === session.id);
  const back = returns.filter((r) => mine.some((s) => s.id === r.saleId) || r.sessionId === session.id);
  const by = methodTotals(mine.flatMap((s) => s.payments));
  const refunded = (method) => sum(back.filter((r) => r.refund.method === method && r.refund.status === 'done').map((r) => r.refund.amount));
  const cash = by.cash;
  const cashOut = refunded('cash');
  return {
    tickets: mine.length,
    salesTtc: sum(mine.map((s) => s.totals.totalTtc)),
    salesHt: sum(mine.map((s) => s.totals.totalHt)),
    salesVat: sum(mine.map((s) => s.totals.totalVat)),
    cash,
    card: by.card,
    cheque: by.cheque,
    voucher: by.voucher,
    refundsCash: cashOut,
    refundsCard: refunded('card'),
    returns: back.length,
    expectedCash: (session.openingFloat || 0) + cash - cashOut,
  };
}

/** Clôture : espèces comptées, écart avec l'attendu. */
export function closeSession(session, summary, { countedCash, at, user }) {
  if (session.closedAt) throw new SaleError('Cette caisse est déjà clôturée.');
  if (!Number.isSafeInteger(countedCash) || countedCash < 0) throw new SaleError('Montant compté illisible.');
  return { ...session, closedAt: at, closedBy: user, countedCash, expectedCash: summary.expectedCash, gap: countedCash - summary.expectedCash, summary };
}

/** Répartition du HT d'un taux entre biens et services, au prorata du TTC (reste sur la dernière nature). */
export function htByNature(lines, totals) {
  const out = { biens: 0, services: 0 };
  for (const r of totals.byRate) {
    const ofRate = lines.filter((l) => l.vatRateBp === r.rateBp);
    const ttcRate = sum(ofRate.map((l) => l.ttc));
    const biens = sum(ofRate.filter((l) => l.nature === 'biens').map((l) => l.ttc));
    const htBiens = ttcRate ? divRound(r.ht * biens, ttcRate) : 0;
    out.biens += htBiens;
    out.services += r.ht - htBiens;
  }
  return out;
}
