/**
 * Règlements d'un ticket : espèces, carte, chèque, titre-restaurant, seuls ou combinés (paiement en
 * plusieurs fois). La monnaie n'est rendue que sur les espèces : un chèque ou un titre-restaurant ne
 * dépasse jamais le reste dû (un titre-restaurant ne donne pas lieu à rendu de monnaie ; un chèque se
 * libelle au montant exact). Une seule carte par ticket (le prestataire ne
 * garde qu'un paiement confirmé par vente).
 */

import { sum } from '../money.js?v=db4e67d';

export class PaymentError extends Error {}

/** Modes de règlement acceptés, dans l'ordre d'affichage. */
export const PAY_METHODS = ['cash', 'card', 'cheque', 'voucher'];
export const PAY_LABELS = { cash: 'Espèces', card: 'Carte bancaire', cheque: 'Chèque', voucher: 'Titre-restaurant' };
export const PAY_SHORT = { cash: 'Espèces', card: 'Carte', cheque: 'Chèque', voucher: 'Titre-resto' };

/** Montant déjà réglé. */
export const paidAmount = (payments = []) => sum(payments.map((p) => p.amount));

/** Reste dû sur le ticket (jamais négatif). */
export const amountDue = (total, payments = []) => Math.max(0, total - paidAmount(payments));

/** Totaux par mode : { cash, card, cheque, voucher }. */
export function methodTotals(payments = []) {
  const out = Object.fromEntries(PAY_METHODS.map((m) => [m, 0]));
  for (const p of payments) out[p.method] = (out[p.method] || 0) + p.amount;
  return out;
}

/**
 * Règlement partiel ajouté au ticket. Espèces : `amount` est la somme remise ; le règlement retenu est
 * plafonné au reste dû et la différence est rendue. Autres modes : au plus le reste dû.
 * @returns {{ method, amount, given?, change? }}
 */
export function partialPayment(total, payments, { method, amount }) {
  if (!PAY_METHODS.includes(method)) throw new PaymentError('Mode de règlement inconnu.');
  const due = amountDue(total, payments);
  if (!due) throw new PaymentError('Le ticket est déjà entièrement réglé.');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new PaymentError('Montant illisible (exemple : 12,50).');
  if (method === 'cash') {
    if (amount > Math.max(due * 20, due + 50000)) throw new PaymentError('Somme remise anormalement élevée : vérifiez le montant saisi.');
    const kept = Math.min(amount, due);
    return { method, amount: kept, given: amount, change: amount - kept };
  }
  if (method === 'card' && payments.some((p) => p.method === 'card')) throw new PaymentError('Une seule carte par ticket : complétez avec un autre mode.');
  if (amount > due) {
    const left = `${(due / 100).toFixed(2).replace('.', ',')} €`;
    throw new PaymentError(
      method === 'voucher'
        ? `Pas de monnaie rendue sur un titre-restaurant : ${left} au plus.`
        : `Le montant dépasse le reste dû (${left}) : la monnaie n’est rendue que sur les espèces.`,
    );
  }
  return { method, amount };
}

/** Contrôle d'une liste de règlements face au total du ticket (avant l'enregistrement de la vente). */
export function checkPayments(total, payments) {
  if (!payments.length) throw new PaymentError('Règlement manquant.');
  for (const p of payments) {
    if (!PAY_METHODS.includes(p.method)) throw new PaymentError('Mode de règlement inconnu.');
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new PaymentError('Montant de règlement invalide.');
    if (p.method === 'card' && !p.paymentIntentId) throw new PaymentError('Paiement par carte sans confirmation du prestataire.');
    if (p.method === 'cash' && p.given != null && p.given < p.amount) throw new PaymentError('Somme remise insuffisante.');
  }
  if (payments.filter((p) => p.method === 'card').length > 1) throw new PaymentError('Une seule carte par ticket.');
  const paid = paidAmount(payments);
  if (paid !== total) throw new PaymentError(`Règlements (${paid / 100} €) différents du total (${total / 100} €).`);
}
