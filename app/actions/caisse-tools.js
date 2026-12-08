/**
 * Caisse, outils hors vente : inventaire à la douchette (#/caisse/inventaire), étiquettes de
 * codes-barres (#/caisse/etiquettes) et statistiques (#/caisse/stats).
 */

import { findByBarcode, normalizeBarcode } from '../../core/pos/barcode.js?v=9e679df';
import { countItem } from '../../core/pos/inventory.js?v=9e679df';
import { nextInternalEan } from '../../core/pos/labels.js?v=9e679df';
import { shiftPeriod } from '../../core/pos/stats.js?v=9e679df';
import { saveCatalogItem } from '../../core/catalog.js?v=9e679df';
import { inventoryCounts, saveInventoryCounts } from '../caisse-state.js?v=9e679df';
import { render } from '../render.js?v=9e679df';
import { today, ui, ws } from '../state.js?v=9e679df';
import { save, toast } from '../store.js?v=9e679df';
import { searchCatalog } from '../views/caisse.js?v=9e679df';

const focusInv = () => requestAnimationFrame(() => document.getElementById('pos-inv-input')?.focus());

// ------------------------------------------------------------------ inventaire

/** Scan (ou nom tapé) sur l'écran d'inventaire : l'article compte pour un de plus. */
export function inventoryScan(raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  const found = findByBarcode(ws.company.catalog, text) || (searchCatalog(text).length === 1 ? searchCatalog(text)[0] : null);
  ui.posInv = { ...(ui.posInv || {}), query: '' };
  if (!found) {
    toast(`Code inconnu : ${normalizeBarcode(text)}. Associez-le à l’article dans Paramètres › Prestations et articles.`, true);
  } else {
    saveInventoryCounts(countItem(inventoryCounts(), found.id, 1));
    ui.posInv.last = found.id;
    if (!found.tracked) toast(`« ${found.label} » n’est pas suivi en stock : compté sans effet.`, true);
  }
  render();
  focusInv();
}

// ------------------------------------------------------------------ actions (clics)

export const actionsTable = {
  'pos-inv-clear': async () => {
    if (!confirm('Effacer tout le comptage en cours ?')) return;
    saveInventoryCounts({});
    ui.posInv = {};
    render();
    focusInv();
  },
  'pos-label-code': async ({ id }) => {
    const item = ws.company.catalog.find((i) => i.id === id);
    if (!item || item.barcode) return;
    const barcode = nextInternalEan(ws.company.catalog);
    try {
      ws.company.catalog = saveCatalogItem(ws.company.catalog, { ...item, barcode });
    } catch (err) {
      return toast(err.message, true);
    }
    save();
    toast(`Code interne ${barcode} créé pour « ${item.label} ».`);
    render();
  },
  'pos-label-all': async ({ el }) => {
    const qty = Number(el.dataset.value) || 0;
    ui.posLabels = { qty: Object.fromEntries((ws.company.catalog || []).filter((i) => i.barcode).map((i) => [i.id, qty])) };
    render();
  },
  'pos-stats-kind': async ({ el }) => {
    ui.posStats = { ...(ui.posStats || { day: today() }), kind: el.dataset.value };
    render();
  },
  'pos-stats-shift': async ({ el }) => {
    const st = ui.posStats || { kind: 'day', day: today() };
    ui.posStats = { ...st, day: shiftPeriod(st.kind || 'day', st.day || today(), Number(el.dataset.value)) };
    render();
  },
};

// ------------------------------------------------------------------ formulaires et saisies

function onSubmit(e) {
  const form = e.target;
  const kind = form.dataset?.form;
  if (!['posx-inv-scan', 'posx-inv-save', 'posx-stats'].includes(kind)) return;
  e.preventDefault();
  const fd = new FormData(form);
  const f = Object.fromEntries(fd);
  if (kind === 'posx-inv-scan') return inventoryScan(f.code);
  if (kind === 'posx-stats') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(f.day || '')) ui.posStats = { ...(ui.posStats || { kind: 'day' }), day: f.day };
    return render();
  }
  const counts = inventoryCounts();
  const zeroMissing = fd.has('zeroMissing');
  if (!Object.keys(counts).length) return toast('Rien n’a encore été compté.', true);
  if (!confirm(`Enregistrer l’inventaire du ${String(f.date).split('-').reverse().join('/')} ? Les écarts deviennent des corrections de stock.`)) return;
  try {
    const moves = ws.recordInventory(counts, { date: f.date, zeroMissing });
    save();
    saveInventoryCounts({});
    ui.posInv = {};
    toast(moves.length ? `Inventaire enregistré : ${moves.length} correction${moves.length > 1 ? 's' : ''} de stock.` : 'Inventaire enregistré : aucun écart.');
  } catch (err) {
    toast(err.message, true);
  }
  render();
}

/** Compté saisi à la main, nombre d'étiquettes, case « compter à zéro » : sans perdre la page. */
function onChange(e) {
  const t = e.target;
  if (t.matches?.('[data-inv-count]')) {
    try {
      const raw = String(t.value).trim();
      const counts = { ...inventoryCounts() };
      if (raw === '') delete counts[t.dataset.invCount];
      saveInventoryCounts(raw === '' ? counts : countItem(counts, t.dataset.invCount, raw, { set: true }));
    } catch (err) {
      toast(err.message, true);
    }
    return render();
  }
  if (t.matches?.('[data-inv-zero]')) {
    ui.posInv = { ...(ui.posInv || {}), zeroMissing: t.checked };
    return render();
  }
  if (t.matches?.('[data-label-qty]')) {
    const n = Math.max(0, Math.min(500, Math.round(Number(String(t.value).replace(',', '.')) || 0)));
    ui.posLabels = { qty: { ...(ui.posLabels?.qty || {}), [t.dataset.labelQty]: n } };
    render();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('submit', onSubmit);
  document.addEventListener('change', onChange);
}
