/**
 * Fiche d'une facture émise ou d'un avoir : règlements reçus (ou remboursements), saisie d'un règlement
 * à la main (espèces, chèque, virement, carte, autre) et annulation d'un règlement saisi par erreur.
 */

import { PAYMENT_MODES, cancelledEntryIds, parsePaymentRef, paymentModeLabel } from '../../core/workspace/payments.js?v=6eebe11';
import { formatDecimalComma } from '../../core/money.js?v=6eebe11';
import { field, html, opt } from '../html.js?v=6eebe11';
import { eur, frDate, today, ui, ws } from '../state.js?v=6eebe11';
import { badge } from '../ui/common.js?v=6eebe11';

/** Formulaire « Enregistrer un règlement » : reste dû proposé, paiement partiel possible. */
function paymentForm(inv, due) {
  const refund = inv.type === 'credit';
  const banks = ws.bankAccounts;
  return html`<form class="payment-form" data-payment-form="${inv.id}" style="display:flex;flex-direction:column;gap:12px;padding:0 16px 16px">
    <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
      ${field('Date', html`<input class="input" type="date" data-pay-date value="${today()}" max="${today()}" required style="max-width:170px" />`)}
      ${field(
        refund ? 'Montant remboursé (€)' : 'Montant reçu (€)',
        html`<input class="input" data-pay-amount inputmode="decimal" value="${formatDecimalComma(due)}" required style="max-width:150px" />`,
        { hint: `${refund ? 'Reste à rembourser' : 'Reste dû'} : ${eur(due)}. Un montant plus petit enregistre un paiement partiel.` },
      )}
      ${field(
        'Mode',
        html`<select class="input" data-pay-mode style="max-width:190px">
          ${Object.entries(PAYMENT_MODES).map(([k, m]) => opt(k, m.label, k === 'virement'))}
        </select>`,
      )}
      ${field('Référence (facultatif)', html`<input class="input" data-pay-ref maxlength="80" placeholder="N° de chèque, de transaction…" style="max-width:230px" />`)}
      ${
        banks.length > 1
          ? field(
              'Compte bancaire',
              html`<select class="input" data-pay-bank style="max-width:200px">
                ${banks.map((a) => opt(a.id, a.label, a.id === 'default'))}
              </select>`,
              { hint: 'Pour un virement ou une carte.' },
            )
          : ''
      }
    </div>
    <p class="form-hint" style="margin:0">
      ${
        refund
          ? 'Espèces : sorties de la caisse. Chèque, virement, carte : débités du compte bancaire.'
          : 'Espèces : en caisse. Chèque : à remettre en banque. Virement, carte : sur le compte bancaire. La ligne du relevé sera ensuite simplement associée à ce règlement, sans doublon.'
      }
    </p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn btn-primary" data-action="payment-record" data-id="${inv.id}">
        ${refund ? 'Enregistrer le remboursement' : 'Enregistrer le règlement'}
      </button>
      <button type="button" class="btn btn-secondary" data-action="payment-form-close">Annuler</button>
    </div>
  </form>`;
}

/** Carte « Règlements » de la fiche : liste, saisie, annulation. Rien pour un ticket de caisse facturé. */
export function paymentsCard(inv, outstanding) {
  if (inv.saleId) return '';
  const refund = inv.type === 'credit';
  const payments = ws.book.payments[inv.id] || [];
  const due = refund ? -outstanding : outstanding;
  if (!payments.length && due <= 0) return '';
  const cancelled = cancelledEntryIds(payments);
  const open = ui.paymentForm === inv.id && due > 0;
  return html`<div class="card table-card no-print" data-payments-card style="margin-top:20px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:16px">
      <h2 style="margin:0">
        ${refund ? 'Remboursements' : 'Règlements'}
        ${due > 0 ? badge(`${refund ? 'Reste à rembourser' : 'Reste dû'} ${eur(due)}`, 'warning') : badge(refund ? 'Remboursé' : 'Payée', 'success')}
      </h2>
      ${
        due > 0 && !open
          ? html`<button class="btn btn-gold" data-action="payment-form-open" data-id="${inv.id}">
              ${refund ? 'Enregistrer un remboursement' : 'Enregistrer un règlement'}
            </button>`
          : ''
      }
    </div>
    ${open ? paymentForm(inv, due) : ''}
    ${
      payments.length
        ? html`<table class="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Mode</th>
                <th>Référence</th>
                <th class="num">Montant</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${payments.map((p) => {
                const info = parsePaymentRef(p.ref);
                const isCancelled = cancelled.has(p.entryId) && !info.cancelOf;
                return html`<tr data-payment-row>
                  <td>${frDate(p.date)}</td>
                  <td>
                    ${paymentModeLabel(p)}${info.manual ? '' : html` <span class="text-muted">(rapproché en banque)</span>`}${isCancelled ? html` ${badge('Annulé', 'muted')}` : ''}
                  </td>
                  <td>${info.manual && !info.cancelOf ? info.reference : ''}</td>
                  <td class="num">${eur(Math.abs(p.amount))}${p.amount < 0 && !refund ? ' (−)' : ''}</td>
                  <td class="num">
                    ${
                      ws.canCancelPayment(inv.id, p.entryId)
                        ? html`<button class="btn-link" data-action="payment-cancel" data-id="${inv.id}" data-value="${p.entryId}">
                            Annuler ce règlement
                          </button>`
                        : ''
                    }
                  </td>
                </tr>`;
              })}
            </tbody>
          </table>`
        : ''
    }
  </div>`;
}
