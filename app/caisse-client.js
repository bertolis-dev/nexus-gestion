/**
 * Afficheur client (caisse-client.html, sur l'écran tourné vers le client) : articles du ticket en
 * cours, total en très grand, reste dû pendant un paiement en plusieurs fois, puis « Merci » et la
 * monnaie rendue. Reçoit l'état de la fenêtre de caisse (app/caisse-display.js) par BroadcastChannel,
 * ou à défaut par l'événement « storage » de localStorage.
 */

import { html } from './html.js?v=1dc2b5f';
import { DISPLAY_CHANNEL, DISPLAY_KEY } from './caisse-display.js?v=1dc2b5f';

const root = document.getElementById('pos-display');
const eur = (c) =>
  `${(Number(c || 0) / 100)
    .toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} €`;
const qtyTxt = (q) => String(q).replace('.', ',');

let paidTimer = null;

/**
 * Rendu d'un état reçu de la caisse. « Merci » (état paid) : affiché jusqu'à son heure de fin
 * (`until`, 15 s après la vente), puis retour à l'accueil, même si la caisse n'envoie plus rien
 * (fenêtre de caisse fermée ou en arrière-plan) ; un « Merci » déjà échu n'est pas réaffiché.
 */
export function renderDisplay(state) {
  const shop = state?.shop || '';
  clearTimeout(paidTimer);
  if (state?.type === 'paid' && Number.isFinite(state.until)) {
    const left = state.until - Date.now();
    if (left <= 0) return renderDisplay({ type: 'idle', shop });
    paidTimer = setTimeout(() => renderDisplay({ type: 'idle', shop }), left);
  }
  if (!state || state.type === 'idle' || (state.type === 'cart' && !state.lines?.length)) {
    root.innerHTML = html`<div class="pos-display-idle">
      <h1 class="pos-display-shop">${shop ? `Bienvenue chez ${shop}` : 'Bienvenue'}</h1>
    </div>`.s;
    return;
  }
  if (state.type === 'paid') {
    root.innerHTML = html`<div class="pos-display-thanks">
      <h1 class="pos-display-shop">Merci de votre visite</h1>
      <p class="pos-display-label">Total payé</p>
      <p class="pos-display-total">${eur(state.total)}</p>
      ${
        state.change
          ? html`<p class="pos-display-label">Monnaie rendue</p>
              <p class="pos-display-change">${eur(state.change)}</p>`
          : ''
      }
      ${state.points ? html`<p class="pos-display-points">Fidélité : ${state.points}</p>` : ''}
    </div>`.s;
    return;
  }
  root.innerHTML = html`<div class="pos-display-cart">
    <section class="pos-display-lines" aria-label="Articles">
      <h1 class="pos-display-shop">${shop || 'Votre ticket'}</h1>
      <ul>
        ${state.lines.map(
          (l) =>
            html`<li>
              <span class="pos-display-qty">${qtyTxt(l.qty)} ×</span><span class="pos-display-item">${l.label}</span><strong>${eur(l.ttc)}</strong>
            </li>`,
        )}
      </ul>
    </section>
    <section class="pos-display-sum" aria-label="Total">
      ${state.discount ? html`<p class="pos-display-label">Remise fidélité : −${eur(state.discount)}</p>` : ''}
      <p class="pos-display-label">Total à payer</p>
      <p class="pos-display-total">${eur(state.total)}</p>
      ${
        state.paid
          ? html`<p class="pos-display-label">Déjà réglé : ${eur(state.paid)}</p>
              <p class="pos-display-label">Reste à payer</p>
              <p class="pos-display-due">${eur(state.due)}</p>`
          : ''
      }
    </section>
  </div>`.s;
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(DISPLAY_KEY) || 'null');
  } catch {
    return null;
  }
}

renderDisplay(read());
if (typeof BroadcastChannel !== 'undefined') {
  const channel = new BroadcastChannel(DISPLAY_CHANNEL);
  channel.onmessage = (e) => renderDisplay(e.data);
  channel.postMessage({ type: 'hello' });
}
// Repli : autre navigateur sans BroadcastChannel, ou message manqué.
window.addEventListener('storage', (e) => {
  if (e.key === DISPLAY_KEY) renderDisplay(read());
});
