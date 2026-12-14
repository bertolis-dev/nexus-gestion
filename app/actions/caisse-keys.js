/**
 * Clavier de la caisse : douchette USB (mode clavier) sur l'écran de vente et sur l'inventaire,
 * dialogues de paiement (Tab gardé dans le dialogue, Échap pour annuler).
 */

import { posState } from '../caisse-state.js?v=f1ad31e';
import { toast } from '../store.js?v=f1ad31e';
import { actionsTable as base, caisseSubmit } from './caisse.js?v=f1ad31e';
import { actionsTable as plus } from './caisse-plus.js?v=f1ad31e';
import { inventoryScan } from './caisse-tools.js?v=f1ad31e';

// Lu au moment de la touche (imports croisés entre modules de la caisse).
const run = (name) => (base[name] || plus[name])?.();

/** Écran de la caisse qui reçoit la douchette : vente, inventaire, ou aucun. */
function scanScreen() {
  const h = location.hash.replace(/\/$/, '');
  if (h === '#/caisse/vente') return { input: 'pos-scan-input', submit: (code) => caisseSubmit('pos-scan', { code }) };
  if (h === '#/caisse/inventaire') return { input: 'pos-inv-input', submit: inventoryScan };
  return null;
}

/**
 * Douchette USB (mode clavier) : hors d'un champ de saisie, les caractères tapés vont dans le champ de
 * scan et Entrée valide. Dans un champ (quantité, remise, somme remise), la saisie reste ordinaire.
 */
const BURST_MS = 40; // une douchette tape un caractère toutes les quelques millisecondes ; un humain, bien moins vite
let burst = { target: null, before: '', chars: '', last: 0 };

export function caisseKeydown(e) {
  const screen = scanScreen();
  if (!screen || e.ctrlKey || e.metaKey || e.altKey) return;
  const st = posState();
  const busy = Boolean(st.cash || st.card || st.split || st.fid);
  const t = e.target;
  const scan = document.getElementById(screen.input);
  const now = performance.now();
  // Rafale dans un autre champ (quantité, remise, somme remise…) : c'est un scan, pas une saisie.
  if (t !== scan && t.matches?.('input')) {
    if (e.key.length === 1) {
      if (now - burst.last > BURST_MS || burst.target !== t) burst = { target: t, before: t.value, chars: '', last: now };
      burst.chars += e.key;
      burst.last = now;
      return;
    }
    if (e.key === 'Enter' && burst.target === t && burst.chars.length >= 6 && now - burst.last <= BURST_MS * 2) {
      e.preventDefault();
      e.stopPropagation();
      const code = burst.chars;
      t.value = burst.before; // la saisie en cours est rendue telle qu'elle était
      burst = { target: null, before: '', chars: '', last: 0 };
      if (busy && screen.input === 'pos-scan-input') return toast('Paiement en cours : le scan est ignoré.', true);
      return screen.submit(code);
    }
    return;
  }
  if (busy && screen.input === 'pos-scan-input') return;
  if (t.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  if (!scan || scan.disabled) return;
  if (e.key.length === 1) {
    scan.value = ''; // reste d'une recherche précédente : le nouveau code ne s'y colle pas
    scan.focus();
  }
}

/** Dialogues de la caisse : Tab reste dans le dialogue ; Échap annule (espèces, paiement multiple, fidélité) ou ferme une carte terminée. */
function dialogKeys(e) {
  const modal = document.querySelector('.pos-modal-card');
  if (!modal) return;
  const st = posState();
  if (e.key === 'Escape') {
    if (st.card) {
      if (['failed', 'canceled'].includes(st.card.status)) run('pos-card-close');
    } else if (st.cash) run('pos-cash-cancel');
    else if (st.split) run('pos-split-close');
    else if (st.fid) run('pos-fid-close');
    return;
  }
  if (e.key !== 'Tab') return;
  const items = [...modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])')];
  if (!items.length) return;
  const [first, last] = [items[0], items.at(-1)];
  if (!modal.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', caisseKeydown, true);
  document.addEventListener('keydown', dialogKeys);
}
