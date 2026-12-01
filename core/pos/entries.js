/**
 * Écritures des ventes de caisse : recette du jour au crédit des ventes (707 biens, 706 services) et
 * de la TVA collectée, au débit de la caisse (530, espèces), des cartes à l'encaissement (5115,
 * versement du prestataire à venir), des chèques à encaisser (5112) ou des titres-restaurant à
 * l'encaissement (5118). Retours en sens inverse. Versement du prestataire : banque et commissions
 * contre 5115. Écart de clôture : 658 (manque) ou 758 (excédent).
 *
 * Choix des comptes :
 *  - 5112 « Chèques à encaisser » (PCG, subdivision de 511 « Valeurs à l'encaissement ») : le chèque
 *    reçu attend sa remise en banque ; la remise solde 5112 contre 512.
 *  - 5118 « Titres-restaurant à l'encaissement » : le titre n'est pas un effet de commerce (5113 est
 *    réservé aux effets, LCR) mais une valeur remise à l'émetteur ou à la centrale de remboursement,
 *    qui verse le montant moins sa commission, comme le prestataire de cartes (5115). On ouvre donc une
 *    subdivision de 511 dans le même esprit ; le versement solde 5118 contre 512 et 627 (commission).
 *  - Remise fidélité : réduction commerciale accordée sur le ticket (pas un moyen de paiement). Les
 *    ventes sont créditées du montant avant remise et la remise est débitée en 7097 (marchandises) ou
 *    7096 (prestations) « Rabais, remises et ristournes accordés » ; la TVA collectée est celle du
 *    ticket, calculée après remise (la base imposable est le prix réellement payé).
 */

import { sum } from '../money.js?v=d765e26';
import { cartTotals, lineTtc } from './cart.js?v=d765e26';
import { htByNature, parisDate } from './sale.js?v=d765e26';

export const CASH_ACCOUNT = '530000';
export const CARD_ACCOUNT = '511500';
export const CHEQUE_ACCOUNT = '511200';
export const VOUCHER_ACCOUNT = '511800';
export const FEES_ACCOUNT = '627000';
export const DISCOUNT_ACCOUNTS = { biens: '709700', services: '709600' };
/** Compte de chaque mode de règlement. */
export const METHOD_ACCOUNTS = { cash: CASH_ACCOUNT, card: CARD_ACCOUNT, cheque: CHEQUE_ACCOUNT, voucher: VOUCHER_ACCOUNT };

function revenueLines(doc, sign) {
  const ht = htByNature(doc.lines, doc.totals);
  const lines = [];
  const credit = (account, amount, label) => {
    if (!amount) return;
    lines.push(sign > 0 ? { account, label, debit: 0, credit: amount } : { account, label, debit: amount, credit: 0 });
  };
  credit('707000', ht.biens, 'Ventes de marchandises (caisse)');
  credit('706000', ht.services, 'Prestations (caisse)');
  credit('445710', doc.totals.totalVat, 'TVA collectée (caisse)');
  return lines;
}

/**
 * Ventes d'un ticket avec remise fidélité : HT avant remise par nature au crédit des ventes, remise HT
 * par nature au débit de 7097 / 7096, TVA du ticket (après remise).
 */
function discountedRevenueLines(sale) {
  const grossLines = sale.lines.map((l) => ({ ...l, loyaltyCents: 0, ttc: lineTtc({ ...l, loyaltyCents: 0 }) }));
  const gross = htByNature(grossLines, cartTotals(grossLines));
  const net = htByNature(sale.lines, sale.totals);
  const lines = [];
  // Montant signé : un écart d'arrondi négatif (1 centime) passe de l'autre côté plutôt qu'en négatif.
  const add = (account, label, debit, credit) => {
    const net = debit - credit;
    if (net) lines.push({ account, label, debit: Math.max(net, 0), credit: Math.max(-net, 0) });
  };
  add('707000', 'Ventes de marchandises (caisse)', 0, gross.biens);
  add('706000', 'Prestations (caisse)', 0, gross.services);
  add(DISCOUNT_ACCOUNTS.biens, 'Remise fidélité sur marchandises (caisse)', gross.biens - net.biens, 0);
  add(DISCOUNT_ACCOUNTS.services, 'Remise fidélité sur prestations (caisse)', gross.services - net.services, 0);
  add('445710', 'TVA collectée (caisse)', 0, sale.totals.totalVat);
  return lines;
}

/** Écriture d'une vente encaissée (un débit par mode de règlement : espèces, carte, chèque, titre-restaurant). */
export function posSaleEntry(sale) {
  const label = `Caisse ticket ${sale.number}`;
  const lines = [];
  for (const [method, account] of Object.entries(METHOD_ACCOUNTS)) {
    const amount = sum(sale.payments.filter((p) => p.method === method).map((p) => p.amount));
    if (amount) lines.push({ account, label, debit: amount, credit: 0 });
  }
  lines.push(...(sale.lines.some((l) => l.loyaltyCents) ? discountedRevenueLines(sale) : revenueLines(sale, 1)));
  return { journal: 'VE', date: sale.date, label, pieceRef: sale.number, pieceDate: sale.date, source: { kind: 'pos-sale', id: sale.id }, lines };
}

/** Écriture d'un retour remboursé (espèces rendues, ou remboursement carte imputé sur le prochain versement). */
export function posReturnEntry(ret) {
  const label = `Caisse retour ${ret.number} (ticket ${ret.saleNumber})`;
  const account = ret.refund.method === 'card' ? CARD_ACCOUNT : CASH_ACCOUNT;
  return {
    journal: 'VE',
    date: ret.date,
    label,
    pieceRef: ret.number,
    pieceDate: ret.date,
    source: { kind: 'pos-return', id: ret.id },
    lines: [...revenueLines(ret, -1), { account, label, debit: 0, credit: ret.totals.totalTtc }],
  };
}

/** Versement du prestataire : montant net reçu en banque, commissions en charge, 5115 soldé du brut. */
export function payoutEntry({ id, date, bankAccount = '512000', net, fees, gross, label }) {
  if (gross !== net + fees) throw new Error('Versement : brut ≠ net + commissions.');
  const lines = [{ account: bankAccount, label, debit: net, credit: 0 }];
  if (fees > 0) lines.push({ account: FEES_ACCOUNT, label: `Commissions ${label}`, debit: fees, credit: 0 });
  if (fees < 0) lines.push({ account: FEES_ACCOUNT, label: `Commissions ${label}`, debit: 0, credit: -fees });
  lines.push({ account: CARD_ACCOUNT, label, debit: 0, credit: gross });
  return { journal: 'BQ', date, label, pieceRef: id, pieceDate: date, source: { kind: 'pos-payout', id }, lines };
}

/** Écart de caisse constaté à la clôture. */
export function closingGapEntry(session) {
  if (!session.gap) return null;
  const date = parisDate(session.closedAt); // clôture à 0 h 30 le 1er janvier : jour (et exercice) de Paris
  const label = `Écart de caisse ${date}`;
  const amount = Math.abs(session.gap);
  const lines =
    session.gap < 0
      ? [
          { account: '658000', label, debit: amount, credit: 0 },
          { account: CASH_ACCOUNT, label, debit: 0, credit: amount },
        ]
      : [
          { account: CASH_ACCOUNT, label, debit: amount, credit: 0 },
          { account: '758000', label, debit: 0, credit: amount },
        ];
  return { journal: 'OD', date, label, pieceRef: `Z-${session.id}`, pieceDate: date, source: { kind: 'pos-closing', id: session.id }, lines };
}
