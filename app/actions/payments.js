/**
 * Règlements saisis à la main sur une facture ou un avoir (fiche de la pièce) : ouverture du formulaire,
 * enregistrement, annulation par extourne.
 */

import { parseEuros } from '../../core/money.js?v=8ce4c17';
import { PAYMENT_MODES } from '../../core/workspace/payments.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import { eur, frDate, today, ui, ws } from '../state.js?v=8ce4c17';
import { save, toast } from '../store.js?v=8ce4c17';

const value = (form, sel) => form?.querySelector(sel)?.value?.trim() ?? '';

/** Actions « règlements » : data-action → fonction. */
export const actionsTable = {
  'payment-form-open': async ({ id }) => {
    ui.paymentForm = id;
    await render();
    document.querySelector('[data-pay-amount]')?.focus();
  },
  'payment-form-close': async () => {
    ui.paymentForm = null;
    return render();
  },
  'payment-record': async ({ id }) => {
    const form = document.querySelector(`[data-payment-form="${id}"]`);
    const date = value(form, '[data-pay-date]');
    const mode = value(form, '[data-pay-mode]');
    let amount;
    try {
      amount = parseEuros(value(form, '[data-pay-amount]'));
    } catch {
      return toast('Le montant n’est pas valide (exemple : 120,50).', true);
    }
    if (date > today()) return toast('La date du règlement ne peut pas être dans le futur.', true);
    try {
      ws.recordManualPayment(id, {
        date,
        amount,
        mode,
        reference: value(form, '[data-pay-ref]'),
        bankAccountId: value(form, '[data-pay-bank]') || 'default',
      });
    } catch (err) {
      return toast(err.message, true);
    }
    ui.paymentForm = null;
    save();
    await render();
    const inv = ws.book.get(id);
    const left = Math.abs(ws.book.outstanding(inv));
    return toast(
      `${PAYMENT_MODES[mode].label} de ${eur(amount)} enregistré le ${frDate(date)}.${left ? ` Reste ${inv.type === 'credit' ? 'à rembourser' : 'dû'} : ${eur(left)}.` : inv.type === 'credit' ? ' Avoir remboursé.' : ' Facture payée.'}`,
    );
  },
  'payment-cancel': async ({ id, el }) => {
    const entryId = el.dataset.value;
    if (!confirm('Annuler ce règlement saisi par erreur ? Une écriture d’annulation (extourne) est passée et le reste dû revient.')) return;
    try {
      ws.cancelManualPayment(id, entryId, { date: today() });
    } catch (err) {
      return toast(err.message, true);
    }
    save();
    await render();
    return toast('Règlement annulé : écriture d’extourne enregistrée.');
  },
};
