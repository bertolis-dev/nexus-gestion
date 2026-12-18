/**
 * Actions de l'écran Caisse : scan et panier, espèces, carte (terminal Stripe, ou terminal simulé en
 * démonstration), reprise après coupure, retours, facture sur ticket, ouverture et clôture. Paiement
 * en plusieurs fois, fidélité et écran client : caisse-plus.js ; clavier : caisse-keys.js.
 */

import { findByBarcode, isValidBarcode, normalizeBarcode } from '../../core/pos/barcode.js?v=8ce4c17';
import { addToCart, cartTotals, cashStatus, newCart, removeLine, setDiscount, setQty } from '../../core/pos/cart.js?v=8ce4c17';
import { saveCatalogItem } from '../../core/catalog.js?v=8ce4c17';
import { parseEuros } from '../../core/money.js?v=8ce4c17';
import * as caisse from '../caisse-cloud.js?v=8ce4c17';
import { cartLocked, isPosManager, keepCart, newSaleRef, parkedCarts, posRegister, posState, saveParked, useRegister } from '../caisse-state.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import { cloudState, ui, ws } from '../state.js?v=8ce4c17';
import { save, toast } from '../store.js?v=8ce4c17';
import { searchCatalog } from '../views/caisse.js?v=8ce4c17';
import { afterSale, beforeShow, loyaltyRequest, loyaltyScan, onPartialCard } from './caisse-plus.js?v=8ce4c17';
import { keepSnapshot } from '../caisse-snapshot.js?v=8ce4c17';
import { isOffline, queueAfterError, queueSale, shouldQueue, waitingSales } from '../caisse-offline.js?v=8ce4c17';
import { submitReturn } from './caisse-retour.js?v=8ce4c17';
import { ZERO_TICKET } from '../../core/pos/sale.js?v=8ce4c17';
import { pendingCloseMessage } from '../../core/workspace/pos.js?v=8ce4c17';
import { newClientProblem } from '../../core/clients.js?v=8ce4c17';

const POLL_MS = 1500;
const nowIso = () => new Date().toISOString();
const franchise = () => ({ franchise: ws.company.vatRegime === 'franchise' });
const user = () => cloudState.session?.user?.id || 'demo';
const cents = (text) => {
  const v = String(text ?? '').trim();
  if (!v) return 0;
  try {
    return parseEuros(v);
  } catch {
    return NaN;
  }
};

/** Après chaque affichage de la caisse : le champ de scan reprend le focus (douchette prête). */
export function focusScan() {
  requestAnimationFrame(() => {
    if (!location.hash.startsWith('#/caisse')) return;
    const a = document.activeElement;
    const modal = document.querySelector('.pos-modal-card');
    // Dialogue ouvert : le focus y reste (premier champ, sinon premier bouton).
    if (modal) {
      if (!modal.contains(a)) (modal.querySelector('#pos-given') || modal.querySelector('button:not([disabled])'))?.focus();
      return;
    }
    // Focus perdu par le rendu (corps de page ou titre de l'écran) : retour au champ de scan, douchette prête.
    if (!a || a === document.body || a.tagName === 'H1') (document.getElementById('pos-scan-input') || document.getElementById('pos-inv-input'))?.focus();
  });
}
export const show = () => {
  beforeShow();
  keepCart();
  render();
  focusScan();
  keepSnapshot();
};

function addItem(item, qty = 1) {
  const st = posState();
  if (cartLocked()) return;
  addToCart(st.cart, item, { qty, ...franchise() });
  st.flash = st.cart.lines.findIndex((l) => l.itemId === item.id && !l.discountBp);
  st.query = '';
  st.unknown = null;
  show();
}

export function resetCart() {
  const st = posState();
  st.cart = newCart(newSaleRef());
  st.flash = null;
  st.cash = null;
  st.card = null;
  st.split = null;
  st.fid = null;
}

/**
 * Vente confirmée par la base (ou locale en démonstration) puis écriture comptable par la file habituelle.
 * `loyalty` : carte de fidélité gardée avec une tentative carte reprise (sinon celle du panier en cours).
 */
export async function finalize(payments, { lines, saleRef, loyalty } = {}) {
  const st = posState();
  const reg = posRegister();
  const session = ws.currentSession(reg.id);
  const theLines = lines || st.cart.lines;
  const id = saleRef || st.cart.id;
  const fid = loyalty !== undefined ? loyalty : loyaltyRequest(id);
  // Hors connexion (ou coupure pendant l'envoi) : vente en file, ticket provisoire (caisse-offline.js).
  if (shouldQueue(payments)) return afterQueued(await queueSale(payments, { lines: theLines, saleRef: id, loyalty: fid }));
  let sale;
  if (ui.demo) {
    sale = ws.recordSale({
      id,
      registerId: reg.id,
      sessionId: session.id,
      cashier: user(),
      at: nowIso(),
      mode: reg.mode,
      lines: theLines,
      payments,
      loyaltyRequest: fid,
    });
  } else {
    let row;
    try {
      row = await caisse.finalizeSale({ id, sessionId: session.id, lines: theLines, payments, loyalty: fid });
    } catch (err) {
      if (queueAfterError(err, payments)) return afterQueued(await queueSale(payments, { lines: theLines, saleRef: id, loyalty: fid }));
      throw err;
    }
    sale = ws.recordSale({ ...row, lines: row.lines, payments: row.payments });
  }
  save();
  st.attempts = (st.attempts || []).filter((a) => a.saleRef !== id);
  st.lastSale = sale.id;
  resetCart();
  toast(`Vente ${sale.number} enregistrée : ${(sale.totals.totalTtc / 100).toFixed(2).replace('.', ',')} €.`);
  afterSale(sale);
  show();
  return sale;
}

/** Vente mise en file hors connexion : panier vidé, ticket provisoire proposé. */
function afterQueued(entry) {
  const st = posState();
  st.lastPending = entry.id;
  resetCart();
  toast(`Hors connexion : vente de ${(entry.totals.totalTtc / 100).toFixed(2).replace('.', ',')} € enregistrée sur ce poste, envoyée au retour du réseau.`);
  afterSale({ ...entry, loyalty: null });
  show();
  return entry;
}

// ------------------------------------------------------------------ carte

async function poll(id) {
  const st = posState();
  while (st.card?.id === id && st.card.status === 'pending') {
    await new Promise((r) => setTimeout(r, POLL_MS));
    if (posState().card?.id !== id) return;
    try {
      st.card = { ...st.card, ...(await caisse.cardStatus(id)) };
    } catch (err) {
      st.card = { ...st.card, status: 'unknown', error: `Connexion perdue (${err.message}) : vérifiez auprès de Stripe avant tout nouvel encaissement.` };
    }
    render();
  }
  if (st.card?.id === id && st.card.status === 'succeeded') await afterCardSuccess(st.card);
}

/** Carte de fidélité d'une tentative : gardée avec elle (base), sinon celle du panier s'il s'agit du même ticket. */
const attemptLoyalty = (attempt) => attempt.loyalty || (attempt.saleRef === posState().cart.id ? loyaltyRequest() : null);

async function afterCardSuccess(attempt) {
  const st = posState();
  // Tentative sans montant (ticket à 0,00 €, ancienne démonstration) : rien n'a été débité, rien à finaliser.
  if (!(attempt.amount > 0)) {
    st.attempts = (st.attempts || []).filter((a) => a.id !== attempt.id);
    st.card = null;
    toast(ZERO_TICKET, true);
    return show();
  }
  if (!st.attempts.some((a) => a.id === attempt.id)) st.attempts.push(attempt);
  // Carte pour une partie du ticket : règlement ajouté, le reste se paie dans « Autre paiement ».
  if (attempt.amount < cartTotals(attempt.cart || st.cart.lines).totalTtc) return onPartialCard(attempt);
  try {
    await finalize([{ method: 'card', amount: attempt.amount, attemptId: attempt.id, paymentIntentId: attempt.paymentIntentId }], {
      lines: attempt.cart || st.cart.lines,
      saleRef: attempt.saleRef,
      loyalty: attemptLoyalty(attempt),
    });
  } catch (err) {
    // Carte débitée, vente pas encore enregistrée : le bandeau « Finaliser » la reprend sans réencaisser.
    st.card = null;
    toast(`Paiement confirmé, mais la vente n’a pas pu être enregistrée (${err.message}). Utilisez « Finaliser la vente ».`, true);
    show();
  }
}

/** Reprise après rechargement : une tentative en cours sur ce terminal est réaffichée et suivie. */
export function resumeCardAttempt() {
  const st = posState();
  const reg = posRegister();
  if (!reg || st.card) return;
  const open = (st.attempts || []).find((a) => a.registerId === reg.id && ['pending', 'unknown'].includes(a.status));
  if (!open) return;
  // Même panier (rechargement sur ce poste) : règlements déjà reçus et carte de fidélité gardés. Autre
  // poste : la carte de fidélité est reprise de la tentative (la remise fidélité des lignes l'exige).
  if (st.cart.id !== open.saleRef) st.cart = { ...newCart(open.saleRef), lines: open.cart, loyalty: cartLoyalty(open.loyalty) };
  st.card = open;
  if (open.status === 'pending') poll(open.id);
}

/** Carte de fidélité d'une tentative remise sur le panier (nom du client retrouvé, solde inconnu ici). */
export function cartLoyalty(l) {
  if (!l?.card) return null;
  const client = ws.clients.find((c) => c.id === l.clientId);
  return { card: l.card, clientId: l.clientId || null, name: client?.name || `Carte ${l.card}`, balance: 0, rewards: l.rewards || 0 };
}

/**
 * Paiement par carte du ticket, ou d'une partie (paiement en plusieurs fois : `partialAmount`). Un
 * « Réessayer » reprend le même montant partiel.
 */
export async function startCard(ctx, partialAmount = posState().card?.partialAmount ?? null) {
  const st = posState();
  const reg = posRegister();
  if (st.card && !['failed', 'canceled'].includes(st.card.status)) return; // double clic : tentative déjà en cours
  if (isOffline()) return toast('Hors connexion : le paiement par carte exige le réseau. Encaissez en espèces, chèque ou titre-restaurant.', true);
  const amount = partialAmount ?? cartTotals(st.cart.lines).totalTtc;
  if (!(amount > 0)) return toast(ZERO_TICKET, true);
  const extra = { partialAmount };
  st.card = { status: 'starting', amount, ...extra };
  render();
  if (ui.demo) {
    st.card = {
      id: newSaleRef(),
      saleRef: st.cart.id,
      registerId: reg.id,
      status: 'pending',
      amount,
      paymentIntentId: `pi_demo${Date.now()}`,
      cart: structuredClone(st.cart.lines),
      loyalty: loyaltyRequest(),
      ...extra,
    };
    return render();
  }
  st.cancelRequested = false;
  try {
    st.card = { ...(await caisse.cardStart(reg.id, st.cart.id, st.cart.lines, partialAmount, loyaltyRequest())), ...extra };
  } catch (err) {
    st.card = { status: 'failed', amount, error: err.message, ...extra };
    return render();
  }
  if (st.cancelRequested && st.card.status === 'pending') {
    st.cancelRequested = false;
    return actionsTable['pos-card-cancel']();
  }
  render();
  if (st.card.status === 'pending') return poll(st.card.id);
  if (st.card.status === 'succeeded') return afterCardSuccess(st.card);
}

// ------------------------------------------------------------------ actions (clics)

export const actionsTable = {
  'pos-use-register': async ({ id }) => {
    useRegister(id);
    show();
  },
  'pos-add': async ({ id }) => {
    const item = (ws.company.catalog || []).find((i) => i.id === id);
    if (item) addItem(item);
  },
  'pos-link-barcode': async ({ id }) => {
    const st = posState();
    if (!isPosManager() || !st.unknown) return;
    const item = ws.company.catalog.find((i) => i.id === id);
    try {
      ws.company.catalog = saveCatalogItem(ws.company.catalog, { ...item, barcode: st.unknown });
    } catch (err) {
      return toast(err.message, true);
    }
    save();
    toast(`Code ${st.unknown} associé à « ${item.label} ».`);
    addItem(ws.company.catalog.find((i) => i.id === id));
  },
  'pos-unknown-clear': async () => {
    posState().unknown = null;
    show();
  },
  'pos-qty-step': async ({ index, el }) => {
    const st = posState();
    const l = st.cart.lines[Number(index)];
    const next = Math.round((l.qty + Number(el.dataset.value)) * 1000) / 1000;
    if (next <= 0) removeLine(st.cart, Number(index));
    else l.qty = next;
    st.flash = null;
    show();
  },
  'pos-remove': async ({ index }) => {
    removeLine(posState().cart, Number(index));
    posState().flash = null;
    show();
  },
  'pos-clear': async () => {
    resetCart();
    show();
  },
  'pos-park': async () => {
    const st = posState();
    const list = parkedCarts();
    const at = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    saveParked([...list, { id: st.cart.id, label: `de ${at}`, lines: st.cart.lines, loyalty: st.cart.loyalty || null }]);
    resetCart();
    toast('Panier mis en attente.');
    show();
  },
  'pos-unpark': async ({ id }) => {
    const st = posState();
    const list = parkedCarts();
    const p = list.find((x) => x.id === id);
    const rest = list.filter((x) => x.id !== id);
    const at = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (st.cart.lines.length) rest.push({ id: st.cart.id, label: `de ${at}`, lines: st.cart.lines, loyalty: st.cart.loyalty || null });
    saveParked(rest);
    st.cart = { ...newCart(p.id), lines: p.lines, loyalty: p.loyalty || null };
    show();
  },
  'pos-cash': async () => {
    if (!(cartTotals(posState().cart.lines).totalTtc > 0)) return toast(ZERO_TICKET, true);
    posState().cash = { text: '', given: null };
    show();
  },
  'pos-cash-quick': async ({ el }) => {
    const v = Number(el.dataset.value);
    posState().cash = { text: (v / 100).toFixed(2).replace('.', ','), given: v };
    render();
    requestAnimationFrame(() => document.querySelector('form[data-form="pos-cash"] [type="submit"]')?.focus());
  },
  // Pavé numérique (écran tactile) : même saisie que le clavier, deux décimales au plus.
  'pos-cash-key': async ({ el }) => {
    const st = posState();
    const k = el.dataset.value;
    let t = st.cash?.text || '';
    if (k === 'back') t = t.slice(0, -1);
    else if (k === ',') t = t.includes(',') ? t : `${t || '0'},`;
    else if (!/,\d\d$/.test(t) && t.length < 9) t = t === '0' ? k : t + k;
    const g = cents(t);
    st.cash = { text: t, given: t && Number.isSafeInteger(g) ? g : null };
    render();
  },
  'pos-filter': async ({ el }) => {
    posState().filter = el.dataset.value;
    show();
  },
  'pos-cash-cancel': async () => {
    posState().cash = null;
    show();
  },
  'pos-card': startCard,
  'pos-card-cancel': async () => {
    const st = posState();
    if (!ui.demo && st.card?.status === 'starting') {
      st.cancelRequested = true; // la tentative n'a pas encore d'identifiant : annulée dès sa création
      return render();
    }
    if (ui.demo || !st.card?.id) {
      st.card = { ...st.card, status: 'canceled' };
      return render();
    }
    try {
      st.card = { ...st.card, ...(await caisse.cardCancel(st.card.id)) };
    } catch (err) {
      st.card = { ...st.card, status: 'unknown', error: err.message };
    }
    render();
    if (st.card.status === 'succeeded') await afterCardSuccess(st.card);
  },
  'pos-card-check': async () => {
    const st = posState();
    try {
      st.card = { ...st.card, ...(await caisse.cardStatus(st.card.id)) };
    } catch (err) {
      st.card = { ...st.card, error: err.message };
    }
    render();
    if (st.card.status === 'pending') poll(st.card.id);
    if (st.card.status === 'succeeded') await afterCardSuccess(st.card);
  },
  'pos-card-simulate': async ({ el }) => {
    const st = posState();
    if (st.card?.status !== 'pending') return;
    const declined = el.dataset.value === 'declined';
    if (ui.demo) {
      st.card = { ...st.card, status: declined ? 'failed' : 'succeeded', error: declined ? 'Carte refusée (simulation).' : null };
      render();
      if (!declined) await afterCardSuccess(st.card);
      return;
    }
    try {
      st.card = { ...st.card, ...(await caisse.cardSimulate(st.card.id, declined)) };
    } catch (err) {
      toast(err.message, true);
    }
    render();
  },
  'pos-card-close': async () => {
    posState().card = null;
    show();
  },
  'pos-finalize-attempt': async ({ id }) => {
    const a = posState().attempts.find((x) => x.id === id);
    if (a) await afterCardSuccess(a);
  },
};

// ------------------------------------------------------------------ formulaires

/** Formulaires de la caisse ; renvoie true si le formulaire a été traité. */
export async function caisseSubmit(kind, f, fd, form) {
  if (kind === 'pos-scan') {
    const st = posState();
    const raw = String(f.code || '').trim();
    if (!raw) return true;
    if (await loyaltyScan(raw)) return true; // carte de fidélité scannée : client associé au ticket
    const item = findByBarcode(ws.company.catalog, raw);
    if (item) {
      addItem(item);
      return true;
    }
    const found = searchCatalog(raw);
    const code = normalizeBarcode(raw);
    if (found.length === 1 && !/^\d+$/.test(code) && !st.unknown) {
      addItem(found[0]);
      return true;
    }
    // Code lu par la douchette mais absent du catalogue : affiché, avec la recherche de l'article.
    if (/^\d{6,}$/.test(code) && isValidBarcode(code)) {
      st.unknown = code;
      st.query = '';
    } else st.query = raw;
    show();
    return true;
  }
  if (kind === 'pos-cash') {
    const st = posState();
    const total = cartTotals(st.cart.lines).totalTtc;
    if (!(total > 0)) return toast(ZERO_TICKET, true) || true;
    const given = cents(f.given);
    if (!Number.isSafeInteger(given) || given < total) return toast('Somme remise insuffisante.', true) || true;
    if (cashStatus(given, total).tooHigh) return toast('Somme remise anormalement élevée : vérifiez le montant saisi.', true) || true;
    try {
      await finalize([{ method: 'cash', amount: total, given, change: given - total }]);
    } catch (err) {
      toast(err.message, true);
    }
    return true;
  }
  if (kind === 'pos-open') {
    const float = cents(f.float);
    if (!Number.isSafeInteger(float) || float < 0) return toast('Fonds de caisse illisible (exemple : 150 ou 150,50).', true) || true;
    const reg = posRegister();
    try {
      if (ui.demo) ws.openSession({ registerId: reg.id, user: user(), at: nowIso(), openingFloat: float });
      else {
        const s = await caisse.openSession(reg.id, float);
        if (!ws.pos.sessions.some((x) => x.id === s.id)) ws.pos.sessions.push(s);
      }
      save();
      toast('Caisse ouverte.');
      // Ouverte depuis l'accueil de la caisse : l'écran de vente suit aussitôt.
      if (!location.hash.startsWith('#/caisse/vente')) location.hash = '#/caisse/vente';
    } catch (err) {
      toast(err.message, true);
    }
    show();
    return true;
  }
  if (kind === 'pos-close') {
    const counted = cents(f.counted);
    if (!isPosManager()) return toast('La clôture est faite par le responsable.', true) || true;
    if (!Number.isSafeInteger(counted) || counted < 0) return toast('Montant compté illisible.', true) || true;
    if (waitingSales().length) return toast(pendingCloseMessage(waitingSales()), true) || true;
    const waiting = parkedCarts().length + (posState().cart.lines.length ? 1 : 0);
    if (
      !confirm(
        `${waiting ? `${waiting} panier${waiting > 1 ? 's' : ''} en cours ou en attente ne ${waiting > 1 ? 'seront' : 'sera'} pas encaissé${waiting > 1 ? 's' : ''}. ` : ''}La clôture est définitive. Clôturer la caisse ?`,
      )
    )
      return true;
    try {
      if (ui.demo) ws.closeRegister(form.dataset.id, { countedCash: counted, at: nowIso(), user: user() });
      else ws.applySessionClose(await caisse.closeSession(form.dataset.id, counted));
      save();
      toast('Caisse clôturée.');
    } catch (err) {
      toast(err.message, true);
    }
    render();
    return true;
  }
  if (kind === 'pos-return') return submitReturn(f, fd, form);
  if (kind === 'pos-invoice') {
    const saleId = form.dataset.id;
    // Nouveau client créé sur place (aucun client enregistré, ou « + Nouveau client » choisi).
    if (!ws.clients.length || f.clientId === '__new') {
      const data = { type: f.type || '', name: (f.name || '').trim(), address: (f.address || '').trim(), country: 'FR' };
      if (data.type === 'B2B') data.siren = (f.siren || '').replace(/\s/g, '');
      const problem = newClientProblem(data);
      if (problem) {
        ui.posInvoice = { ...f, saleId, clientId: f.clientId || '__new', error: problem.message };
        render();
        return true;
      }
      f.clientId = ws.saveClient(data).id;
    }
    try {
      const draft = ws.invoiceFromSale(saleId, f.clientId, new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }));
      ui.posInvoice = null;
      save();
      if (!ui.demo) await caisse.linkInvoice(form.dataset.id, draft.id);
      ui.draft = null;
      location.hash = `#/ventes/modifier-${draft.id}`;
      toast('Facture préparée à partir du ticket : vérifiez-la, puis émettez-la.');
    } catch (err) {
      toast(err.message, true);
    }
    render();
    return true;
  }
  if (kind === 'pos-history') {
    ui.posHistory = { date: f.date, text: f.text };
    render();
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ saisies et douchette

/** Quantité, remise et somme remise : mises à jour sans perdre le focus du champ. */
export function caisseInput(e) {
  const t = e.target;
  const st = posState();
  if (t.matches?.('[data-pos-given]')) {
    const total = cartTotals(st.cart.lines).totalTtc;
    const given = cents(t.value);
    st.cash = { text: t.value, given: Number.isSafeInteger(given) ? given : null };
    const box = document.querySelector('.pos-change');
    const check = cashStatus(given, total);
    const ok = check.ok;
    const money = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
    if (box)
      box.innerHTML = ok
        ? `Monnaie à rendre : <strong>${money(check.change)}</strong>`
        : check.missing
          ? `<span class="text-danger">Somme insuffisante : il manque ${money(check.missing)}</span>`
          : check.tooHigh
            ? '<span class="text-danger">Somme anormalement élevée : vérifiez le montant saisi.</span>'
            : '';
    const btn = t.form?.querySelector('[type="submit"]');
    if (btn) btn.disabled = !ok;
    return true;
  }
  return false;
}

export function caisseChange(e) {
  const t = e.target;
  // Facture sur ticket : client existant ou nouveau (particulier / entreprise), saisie conservée.
  if (t.matches?.('[data-pos-invoice]') && t.form) {
    const saleId = t.form.dataset.id;
    const prev = ui.posInvoice?.saleId === saleId ? ui.posInvoice : {};
    ui.posInvoice = { ...prev, ...Object.fromEntries(new FormData(t.form)), saleId, error: '' };
    ui.focusTarget = `[data-pos-invoice="${t.dataset.posInvoice}"]${t.type === 'radio' ? `[value="${CSS.escape(t.value)}"]` : ''}`;
    render();
    return true;
  }
  const st = posState();
  try {
    if (t.matches?.('[data-pos-qty]')) setQty(st.cart, Number(t.dataset.posQty), t.value);
    else if (t.matches?.('[data-pos-discount]') && isPosManager()) setDiscount(st.cart, Number(t.dataset.posDiscount), t.value || '0');
    else return false;
  } catch (err) {
    toast(err.message, true);
  }
  st.flash = null;
  show();
  return true;
}

// Écouteurs propres à la caisse (les autres formulaires restent dans events.js ; clavier et douchette
// dans caisse-keys.js).
if (typeof document !== 'undefined') {
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!form.dataset?.form?.startsWith('pos-')) return;
    e.preventDefault();
    const fd = new FormData(form);
    caisseSubmit(form.dataset.form, Object.fromEntries(fd), fd, form);
  });
  document.addEventListener('input', caisseInput);
  document.addEventListener('change', caisseChange);
}
