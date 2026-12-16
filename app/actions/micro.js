/**
 * Écran « micro ».
 */

import { toCsv } from '../../core/exports.js?v=c32d147';
import { formatDecimalComma, parseEuros } from '../../core/money.js?v=c32d147';
import { render } from '../render.js?v=c32d147';
import { frDate, today, ui, ws } from '../state.js?v=c32d147';
import { download, save, toast } from '../store.js?v=c32d147';
import { booksYear, purchasesOf, receiptsOf } from '../views/micro-books.js?v=c32d147';

/** Actions « micro » : data-action → fonction. */
export const actionsTable = {
  'urssaf-declare-open': async ({ el }) => {
    ui.urssafDeclare = el.dataset.from;
    return render();
  },
  'urssaf-declare-cancel': async () => {
    ui.urssafDeclare = null;
    return render();
  },
  'urssaf-copy': async ({ el }) => {
    try {
      await navigator.clipboard.writeText(el.dataset.amount);
      toast(`Montant copié : ${el.dataset.amount} €`);
    } catch {
      toast(`Montant à déclarer : ${el.dataset.amount} €`);
    }
    return;
  },
  'urssaf-declare': async ({ el }) => {
    const p = ws.urssafPeriods(Number(el.dataset.from.slice(0, 4)), today()).find((x) => x.from === el.dataset.from);
    const raw = document.querySelector('[data-urssaf-contributions]').value.trim();
    if (!raw) return toast('Indiquez le montant des cotisations calculé par l’URSSAF (0 si aucun chiffre d’affaires).', true);
    try {
      ws.recordUrssafDeclaration({ from: p.from, to: p.to, turnover: p.turnover, contributions: parseEuros(raw), date: today() });
    } catch (err) {
      return toast(err.message.startsWith('Montant invalide') ? 'Le montant des cotisations n’est pas valide.' : err.message, true);
    }
    ui.urssafDeclare = null;
    save();
    render();
    return toast(`Déclaration ${p.label} enregistrée.`);
  },
  'urssaf-elsewhere-open': async ({ el }) => {
    ui.urssafElsewhere = el.dataset.from;
    ui.urssafDeclare = null;
    return render();
  },
  'urssaf-elsewhere-cancel': async () => {
    ui.urssafElsewhere = null;
    return render();
  },
  'urssaf-elsewhere': async ({ el }) => {
    const p = ws.urssafPeriods(Number(el.dataset.from.slice(0, 4)), today()).find((x) => x.from === el.dataset.from);
    const raw = document.querySelector('[data-urssaf-elsewhere-amount]')?.value.trim() || '';
    let turnover = null;
    try {
      if (raw) turnover = parseEuros(raw);
      ws.markUrssafDeclaredElsewhere({ from: p.from, to: p.to, turnover, date: today() });
    } catch (err) {
      return toast(err.message.startsWith('Montant invalide') ? 'Le montant déclaré n’est pas valide.' : err.message, true);
    }
    ui.urssafElsewhere = null;
    save();
    render();
    return toast(`${p.label} marquée comme déclarée hors Nexus.`);
  },
  'micro-year': async ({ el }) => {
    ui.microYear = Number(el.dataset.value);
    return render();
  },
  'micro-print': async ({ el }) => {
    // Un livre à la fois : seule sa carte porte la zone d'impression le temps de l'impression.
    ui.microPrint = el.dataset.value;
    await render();
    try {
      window.print();
    } finally {
      ui.microPrint = null;
      await render();
    }
  },
  'export-receipts': async () => {
    // Même format protégé que les autres exports (guillemets, formules neutralisées, montants à virgule).
    const year = booksYear();
    const rows = receiptsOf(year).rows.map((r) => [
      frDate(r.date),
      r.invoiceNumber,
      r.clientName,
      r.nature === 'biens' ? 'Vente' : 'Prestation',
      r.method,
      formatDecimalComma(r.amount),
    ]);
    return download(`livre-des-recettes-${year}.csv`, toCsv(['Date', 'Pièce', 'Client', 'Nature', 'Mode', 'Montant'], rows), 'text/csv;charset=utf-8');
  },
  'export-purchases': async () => {
    const year = booksYear();
    const rows = purchasesOf(year).rows.map((p) => [frDate(p.date), p.supplierName, p.number, p.label, p.paid ? 'Oui' : 'Non', formatDecimalComma(p.amount)]);
    return download(`registre-des-achats-${year}.csv`, toCsv(['Date', 'Fournisseur', 'Pièce', 'Nature', 'Réglé', 'Montant'], rows), 'text/csv;charset=utf-8');
  },
};
