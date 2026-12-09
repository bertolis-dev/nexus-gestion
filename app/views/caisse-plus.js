/**
 * Écran de vente, éléments ajoutés : dialogue « Autre paiement » (plusieurs moyens, reste dû),
 * règlements déjà reçus sous le total, carte de fidélité du ticket (client, points, remise) et
 * dialogue d'association d'un client. Actions dans actions/caisse-plus.js.
 */

import { cartTotals } from '../../core/pos/cart.js?v=1641791';
import { PAY_LABELS, PAY_METHODS, amountDue, paidAmount } from '../../core/pos/payments.js?v=1641791';
import { loyaltyRule, maxRewards } from '../../core/pos/loyalty.js?v=1641791';
import { field, html, raw } from '../html.js?v=1641791';
import { eur, ws } from '../state.js?v=1641791';
import { posRegister, posState } from '../caisse-state.js?v=1641791';
import { grossTotal } from '../actions/caisse-plus.js?v=1641791';
import { isOffline } from '../caisse-offline.js?v=1641791';

const fmtInput = (c) => (c / 100).toFixed(2).replace('.', ',');
const HINTS = {
  cash: 'Somme remise par le client : la monnaie est rendue si elle dépasse le reste dû.',
  card: 'Montant envoyé au terminal (une seule carte par ticket).',
  cheque: 'Montant du chèque, au plus le reste dû.',
  voucher: 'Valeur du ou des titres-restaurant, au plus le reste dû : pas de monnaie rendue.',
};

/** Règlements déjà reçus et reste dû, sous le total du panier. */
export function paidSoFar(total) {
  const pays = posState().cart.payments || [];
  if (!pays.length) return '';
  return html`<p class="pos-paid-line">Déjà réglé ${eur(paidAmount(pays))} · <strong>Reste dû ${eur(amountDue(total, pays))}</strong></p>`;
}

export function splitDialog() {
  const st = posState();
  const total = cartTotals(st.cart.lines).totalTtc;
  const pays = st.cart.payments || [];
  const due = amountDue(total, pays);
  const method = st.split.method || 'cash';
  const hasCard = pays.some((p) => p.method === 'card');
  return html`<div class="pos-modal" role="dialog" aria-modal="true" aria-labelledby="pos-split-title">
    <form class="card pos-modal-card" data-form="posx-split" autocomplete="off">
      <h2 id="pos-split-title">Paiement : ${eur(total)}</h2>
      ${
        pays.length
          ? html`<ul class="pos-split-list" aria-label="Règlements reçus">
              ${pays.map(
                (p, i) =>
                  html`<li>
                    <span
                      >${PAY_LABELS[p.method]}${p.change ? html` <span class="text-muted">(remis ${eur(p.given)}, rendu ${eur(p.change)})</span>` : ''}</span
                    >
                    <strong>${eur(p.amount)}</strong>
                    ${p.method === 'card' ? html`<span class="text-muted">débitée</span>` : html`<button type="button" class="btn-link" data-action="pos-split-remove" data-index="${i}" aria-label="Retirer le règlement ${PAY_LABELS[p.method]} de ${eur(p.amount)}">Retirer</button>`}
                  </li>`,
              )}
            </ul>`
          : ''
      }
      <p class="pos-split-due" aria-live="polite">Reste dû <strong>${eur(due)}</strong></p>
      <div class="pos-split-methods" role="group" aria-label="Moyen de paiement">
        ${PAY_METHODS.map(
          (m) =>
            html`<button
              type="button"
              class="pos-tab ${m === method ? 'is-active' : ''}"
              data-action="pos-split-method"
              data-value="${m}"
              aria-pressed="${m === method ? 'true' : 'false'}"
              ${m === 'card' && (hasCard || !posRegister()?.readerId || isOffline()) ? raw('disabled') : ''}
            >
              ${PAY_LABELS[m]}
            </button>`,
        )}
      </div>
      ${field(
        `Montant ${method === 'cash' ? 'remis' : 'payé'} : ${PAY_LABELS[method].toLowerCase()} (€)`,
        html`<input class="input pos-big-input" id="pos-split-amount" name="amount" inputmode="decimal" value="${fmtInput(due)}" autofocus />`,
        { hint: HINTS[method] },
      )}
      <div class="pos-pay">
        <button class="btn btn-primary pos-big" type="submit">${method === 'card' ? 'Envoyer au terminal' : 'Ajouter ce règlement'}</button>
        <button type="button" class="btn btn-secondary" data-action="pos-split-close">Fermer</button>
      </div>
    </form>
  </div>`;
}

/** Carte de fidélité du ticket : client, points, remises utilisables ; ou bouton pour associer un client. */
export function loyaltyPanel() {
  const rule = loyaltyRule(ws.company.posLoyalty);
  if (!rule.enabled) return '';
  const st = posState();
  const fid = st.cart.loyalty;
  const locked = Boolean(st.card) || Boolean(st.cart.payments?.length);
  if (!fid)
    return html`<div class="pos-fid">
      <button type="button" class="pos-park-btn" data-action="pos-fid" ${!st.cart.lines.length || locked ? raw('disabled') : ''}>Carte de fidélité</button>
      <span class="text-muted">ou scannez la carte du client</span>
    </div>`;
  const max = maxRewards(fid.balance || 0, rule, grossTotal(st.cart.lines));
  return html`<div class="pos-fid">
    <div class="pos-fid-who">
      <strong>${fid.name}</strong> <span class="text-muted mono">${fid.card}</span><br />
      <span>${fid.balance} point${fid.balance > 1 ? 's' : ''}</span
      >${fid.rewards ? html` · <span>remise de ${eur(fid.rewards * rule.rewardCents)} (−${fid.rewards * rule.rewardPoints} points)</span>` : ''}
    </div>
    <div class="pos-fid-ctrl">
      ${
        max || fid.rewards
          ? html`<button
                type="button"
                class="btn btn-secondary btn-sm"
                data-action="pos-fid-reward"
                data-value="-1"
                ${!fid.rewards || locked ? raw('disabled') : ''}
                aria-label="Une remise fidélité de moins"
              >
                −
              </button>
              <span>${fid.rewards || 0} remise${(fid.rewards || 0) > 1 ? 's' : ''} de ${eur(rule.rewardCents)}</span>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-action="pos-fid-reward"
                data-value="1"
                ${(fid.rewards || 0) >= max || locked ? raw('disabled') : ''}
                aria-label="Une remise fidélité de plus"
              >
                +
              </button>`
          : html`<span class="text-muted">Remise à partir de ${rule.rewardPoints} points</span>`
      }
      <button type="button" class="btn-link" data-action="pos-fid-remove" ${locked ? raw('disabled') : ''}>Retirer la carte</button>
    </div>
  </div>`;
}

/** Associer un client au ticket : recherche par nom ou numéro de carte (scannée ou tapée). */
export function fidDialog() {
  const q = String(posState().fid.query || '')
    .trim()
    .toLocaleLowerCase('fr');
  const list = ws.clients.filter((c) => !q || c.name.toLocaleLowerCase('fr').includes(q) || (c.loyaltyCard || '').includes(q)).slice(0, 8);
  return html`<div class="pos-modal" role="dialog" aria-modal="true" aria-labelledby="pos-fid-title">
    <div class="card pos-modal-card">
      <h2 id="pos-fid-title">Carte de fidélité</h2>
      <form data-form="posx-fid" class="pos-scan-row" autocomplete="off">
        <label for="pos-fid-query" class="pos-scan-label">Nom du client ou numéro de carte</label>
        <input
          class="input"
          id="pos-fid-query"
          name="query"
          value="${posState().fid.query || ''}"
          placeholder="Nom du client ou n° de carte (scannez-la)"
          autofocus
        />
        <button class="btn btn-secondary" type="submit">Chercher</button>
      </form>
      ${
        list.length
          ? html`<ul class="pos-results" aria-label="Clients">
              ${list.map(
                (c) =>
                  html`<li>
                    <button type="button" class="pos-result" data-action="pos-fid-client" data-id="${c.id}">
                      <span>${c.name}</span><span class="text-muted mono">${c.loyaltyCard || 'Créer la carte'}</span>
                    </button>
                  </li>`,
              )}
            </ul>`
          : html`<p class="text-muted" style="margin:0">Aucun client ne correspond. Créez la fiche dans l’écran Clients.</p>`
      }
      <div class="pos-pay"><button type="button" class="btn btn-secondary" data-action="pos-fid-close">Fermer</button></div>
    </div>
  </div>`;
}
