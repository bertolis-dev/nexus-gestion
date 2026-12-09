/**
 * Caisse, fonctions ajoutées à l'écran de vente : paiement en plusieurs fois (« Autre paiement » :
 * espèces, carte pour une partie, chèque, titre-restaurant ; reste dû affiché), carte de fidélité
 * (client associé au ticket, points, remise) et afficheur client (seconde fenêtre).
 */

import { cartTotals, lineTtc } from '../../core/pos/cart.js?v=1dc2b5f';
import { amountDue, paidAmount, partialPayment } from '../../core/pos/payments.js?v=1dc2b5f';
import { applyLoyaltyDiscount, clientByCard, isLoyaltyCard, loyaltyRule, maxRewards, newCardCode } from '../../core/pos/loyalty.js?v=1dc2b5f';
import { parseEuros } from '../../core/money.js?v=1dc2b5f';
import { normalizeBarcode } from '../../core/pos/barcode.js?v=1dc2b5f';
import * as caisse from '../caisse-cloud.js?v=1dc2b5f';
import { cartLocked, posRegister, posState } from '../caisse-state.js?v=1dc2b5f';
import { openDisplayWindow, publish, setDisplayProvider } from '../caisse-display.js?v=1dc2b5f';
import { render } from '../render.js?v=1dc2b5f';
import { cloudState, ui, ws } from '../state.js?v=1dc2b5f';
import { save, toast } from '../store.js?v=1dc2b5f';
import { cartLoyalty, finalize, show, startCard } from './caisse.js?v=1dc2b5f';
import { ZERO_TICKET } from '../../core/pos/sale.js?v=1dc2b5f';

const money = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
const rule = () => loyaltyRule(ws.company.posLoyalty);
const regMode = () => posRegister()?.mode || 'live';
const cents = (text) => {
  try {
    return parseEuros(String(text ?? '').trim());
  } catch {
    return NaN;
  }
};

// ------------------------------------------------------------------ fidélité : remise sur les lignes

/** Total du ticket avant remise fidélité. */
export const grossTotal = (lines) => lines.reduce((t, l) => t + lineTtc({ ...l, loyaltyCents: 0 }), 0);

/**
 * Avant chaque affichage : remise fidélité recalculée sur les lignes (le panier a pu changer, le nombre
 * de remises est plafonné par les points et le montant), puis état envoyé à l'afficheur client.
 * Panier figé (paiement commencé) : rien ne bouge.
 */
export function beforeShow() {
  const st = posState();
  const cart = st.cart;
  if (!cartLocked()) {
    const fid = cart.loyalty;
    if (fid) fid.rewards = Math.min(fid.rewards || 0, maxRewards(fid.balance || 0, rule(), grossTotal(cart.lines)));
    const discount = fid ? fid.rewards * rule().rewardCents : 0;
    if (discount || cart.lines.some((l) => l.loyaltyCents)) cart.lines = applyLoyaltyDiscount(cart.lines, discount);
  }
  publish(displayState());
}

/** Fidélité envoyée avec la vente : carte, client, nombre de remises. */
export function loyaltyRequest() {
  const fid = posState().cart.loyalty;
  return fid?.card ? { card: fid.card, clientId: fid.clientId || null, rewards: fid.rewards || 0 } : null;
}

async function balanceOf(card) {
  if (ui.demo) return ws.loyaltyBalance(card, regMode());
  try {
    return Number(await caisse.loyaltyBalance(cloudState.meta.structureId, card, regMode()));
  } catch {
    return ws.loyaltyBalance(card, regMode()); // hors connexion : tickets chargés de l'exercice
  }
}

/** Carte associée au ticket (client du fichier, ou carte seule). */
async function attachCard(card, client) {
  const st = posState();
  if (cartLocked()) return toast('Paiement commencé : la carte de fidélité ne peut plus changer.', true);
  st.cart.loyalty = { card, clientId: client?.id || null, name: client?.name || `Carte ${card}`, balance: await balanceOf(card), rewards: 0 };
  st.fid = null;
  toast(`Carte de fidélité associée : ${st.cart.loyalty.name} (${st.cart.loyalty.balance} points).`);
  show();
}

/** Scan d'une carte de fidélité dans le champ de scan : le client est associé au ticket. */
export async function loyaltyScan(raw) {
  const code = normalizeBarcode(raw);
  if (!rule().enabled || !isLoyaltyCard(code) || ws.company.catalog?.some((i) => i.barcode === code)) return false;
  await attachCard(code, clientByCard(ws.clients, code));
  return true;
}

// ------------------------------------------------------------------ paiement en plusieurs fois

/** Paiement par carte d'une partie du ticket confirmé : règlement ajouté ; vente enregistrée si tout est payé. */
export async function onPartialCard(attempt) {
  const st = posState();
  // Autre ticket (reprise sur un autre poste) : carte de fidélité reprise de la tentative.
  if (attempt.saleRef && st.cart.id !== attempt.saleRef)
    st.cart = { id: attempt.saleRef, lines: attempt.cart, payments: [], loyalty: cartLoyalty(attempt.loyalty), label: '' };
  st.cart.payments ||= [];
  if (!st.cart.payments.some((p) => p.attemptId === attempt.id))
    st.cart.payments.push({ method: 'card', amount: attempt.amount, attemptId: attempt.id, paymentIntentId: attempt.paymentIntentId });
  st.card = null;
  st.split ||= { method: 'cash' };
  return settleIfPaid();
}

/** Tout est réglé : vente enregistrée avec tous les règlements ; sinon le dialogue montre le reste dû. */
async function settleIfPaid() {
  const st = posState();
  const total = cartTotals(st.cart.lines).totalTtc;
  if (amountDue(total, st.cart.payments) > 0) return show();
  const change = st.cart.payments.reduce((t, p) => t + (p.change || 0), 0);
  try {
    await finalize(st.cart.payments, { lines: st.cart.lines, saleRef: st.cart.id });
    if (change) toast(`Monnaie à rendre : ${money(change)}.`);
  } catch (err) {
    toast(err.message, true);
    show();
  }
}

/** Durée du « Merci » sur l'afficheur client. */
export const PAID_MS = 15000;
let paidTimer = null;

/**
 * Après la vente : « Merci » et monnaie rendue sur l'afficheur client, pendant 15 secondes ; ensuite
 * l'afficheur revient à l'accueil (ou au ticket suivant) même si personne ne touche la caisse.
 */
export function afterSale(sale) {
  const change = sale.payments.reduce((t, p) => t + (p.change || 0), 0);
  const l = sale.loyalty;
  const points = l ? `${l.earned} point${l.earned > 1 ? 's' : ''} gagné${l.earned > 1 ? 's' : ''}${l.used ? `, ${l.used} utilisés` : ''}` : '';
  posState().displayPaid = { type: 'paid', shop: ws.company.name, total: sale.totals.totalTtc, change, points, until: Date.now() + PAID_MS };
  clearTimeout(paidTimer);
  paidTimer = setTimeout(() => publish(displayState()), PAID_MS + 50);
}

/** État de l'afficheur client : ticket en cours, ou « Merci » juste après une vente. */
export function displayState() {
  const st = posState();
  const lines = st.cart.lines;
  if (!lines.length && st.displayPaid && st.displayPaid.until > Date.now()) return st.displayPaid;
  if (lines.length) st.displayPaid = null;
  const total = cartTotals(lines).totalTtc;
  const paid = paidAmount(st.cart.payments || []);
  return {
    type: 'cart',
    shop: ws.company.name,
    lines: lines.map((l) => ({ label: l.label, qty: l.qty, ttc: lineTtc(l) })),
    total,
    discount: lines.reduce((t, l) => t + (l.loyaltyCents || 0), 0),
    paid,
    due: Math.max(0, total - paid),
  };
}
setDisplayProvider(displayState);

// ------------------------------------------------------------------ actions (clics)

export const actionsTable = {
  'pos-display-open': async () => {
    if (!openDisplayWindow()) toast('Fenêtre bloquée par le navigateur : autorisez les fenêtres surgissantes pour ce site.', true);
  },
  'pos-split': async () => {
    const st = posState();
    if (!st.cart.lines.length || st.card) return;
    if (!(cartTotals(st.cart.lines).totalTtc > 0)) return toast(ZERO_TICKET, true);
    st.cart.payments ||= [];
    st.split = { method: st.split?.method || 'cash' };
    show();
  },
  'pos-split-method': async ({ el }) => {
    posState().split = { method: el.dataset.value };
    render();
    requestAnimationFrame(() => document.getElementById('pos-split-amount')?.focus());
  },
  'pos-split-close': async () => {
    posState().split = null;
    show();
  },
  'pos-split-remove': async ({ index }) => {
    const st = posState();
    const p = st.cart.payments?.[Number(index)];
    if (!p || p.method === 'card') return; // carte débitée : elle reste (un remboursement passerait par un retour)
    st.cart.payments.splice(Number(index), 1);
    show();
  },
  'pos-fid': async () => {
    if (cartLocked()) return;
    posState().fid = { query: '' };
    show();
  },
  'pos-fid-close': async () => {
    posState().fid = null;
    show();
  },
  'pos-fid-remove': async () => {
    const st = posState();
    if (cartLocked()) return;
    st.cart.loyalty = null;
    show();
  },
  'pos-fid-client': async ({ id }) => {
    const client = ws.clients.find((c) => c.id === id);
    if (!client) return;
    let card = client.loyaltyCard;
    if (!isLoyaltyCard(card)) {
      card = newCardCode(ws.clients);
      ws.saveClient({ ...client, loyaltyCard: card });
      save();
      toast(`Carte n° ${card} créée pour ${client.name}.`);
    }
    await attachCard(
      card,
      ws.clients.find((c) => c.id === id),
    );
  },
  'pos-fid-reward': async ({ el }) => {
    const st = posState();
    const fid = st.cart.loyalty;
    if (!fid || cartLocked()) return;
    const max = maxRewards(fid.balance || 0, rule(), grossTotal(st.cart.lines));
    fid.rewards = Math.max(0, Math.min(max, (fid.rewards || 0) + Number(el.dataset.value)));
    show();
  },
};

// ------------------------------------------------------------------ formulaires

async function onSubmit(e) {
  const form = e.target;
  const kind = form.dataset?.form;
  if (kind !== 'posx-split' && kind !== 'posx-fid') return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  const st = posState();
  if (kind === 'posx-fid') {
    const code = normalizeBarcode(f.query);
    if (isLoyaltyCard(code)) return attachCard(code, clientByCard(ws.clients, code));
    st.fid = { query: String(f.query || '') };
    return render();
  }
  const method = st.split?.method || 'cash';
  const total = cartTotals(st.cart.lines).totalTtc;
  let pay;
  try {
    pay = partialPayment(total, st.cart.payments || [], { method, amount: cents(f.amount) });
  } catch (err) {
    return toast(err.message, true);
  }
  if (method === 'card') return startCard(null, pay.amount);
  st.cart.payments = [...(st.cart.payments || []), pay];
  return settleIfPaid();
}

if (typeof document !== 'undefined') document.addEventListener('submit', onSubmit);
