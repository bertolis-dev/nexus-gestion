/**
 * Exports des états comptables (§3.7 « exports Excel et PDF de chaque état »).
 * Format CSV lisible directement par Excel en France : séparateur « ; », virgule décimale, BOM
 * UTF-8 (sans lui, Excel affiche mal les accents), fin de ligne CRLF. Le PDF passe par l'impression
 * du navigateur (feuille de style d'impression de l'application).
 */

import { trialBalance, generalLedger, journalReport } from './reports.js?v=e5d40c4';
import { JOURNALS } from './ledger.js?v=e5d40c4';
import { formatDecimalComma } from './money.js?v=e5d40c4';
import { isCommercial } from './invoices.js?v=e5d40c4';

/**
 * Cellule CSV. Un texte commençant par =, +, -, @, une tabulation ou un retour chariot serait
 * interprété comme une formule par le tableur (injection) : il est préfixé d'une apostrophe. Les
 * montants (« -12,50 ») restent des nombres.
 */
const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const money = (cents) => (cents ? formatDecimalComma(cents) : '');
const frDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

export function toCsv(header, rows) {
  return `\uFEFF${[header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
}

export function trialBalanceCsv(ledger, opts) {
  const tb = trialBalance(ledger, opts);
  const rows = tb.rows.map((r) => [r.account, r.label, money(r.debit), money(r.credit), money(r.soldeDebiteur), money(r.soldeCrediteur)]);
  rows.push(['', 'Total', money(tb.totals.debit), money(tb.totals.credit), money(tb.totals.soldeDebiteur), money(tb.totals.soldeCrediteur)]);
  return toCsv(['Compte', 'Libellé', 'Débit', 'Crédit', 'Solde débiteur', 'Solde créditeur'], rows);
}

export function generalLedgerCsv(ledger, opts) {
  const rows = [];
  for (const block of generalLedger(ledger, opts)) {
    for (const l of block.lines) {
      rows.push([
        block.account,
        block.label,
        frDate(l.date),
        l.journal,
        l.number ?? '',
        l.pieceRef,
        l.label,
        l.aux,
        money(l.debit),
        money(l.credit),
        formatDecimalComma(l.runningBalance),
        l.letter,
      ]);
    }
  }
  return toCsv(['Compte', 'Libellé du compte', 'Date', 'Journal', 'N° écriture', 'Pièce', 'Libellé', 'Tiers', 'Débit', 'Crédit', 'Solde', 'Lettrage'], rows);
}

export function journalsCsv(ledger, opts) {
  const rows = [];
  for (const code of Object.keys(JOURNALS)) {
    for (const e of journalReport(ledger, code, opts)) {
      for (const l of e.lines)
        rows.push([code, JOURNALS[code], e.number ?? 'brouillon', frDate(e.date), e.pieceRef, l.account, l.aux, l.label, money(l.debit), money(l.credit)]);
    }
  }
  return toCsv(['Journal', 'Libellé du journal', 'N° écriture', 'Date', 'Pièce', 'Compte', 'Tiers', 'Libellé', 'Débit', 'Crédit'], rows);
}

const DOC_KIND = { invoice: 'Facture', credit: 'Avoir', deposit: 'Acompte' };
const amount = (cents) => formatDecimalComma(cents || 0);

/**
 * Liste des factures, acomptes et avoirs émis (écran Factures), avec le reste dû. Devis, bons de
 * commande et bons de livraison n'y figurent pas (ce ne sont pas des factures) ; les avoirs sont en
 * négatif, comme les avoirs fournisseurs de purchasesCsv, pour que les colonnes s'additionnent ; un
 * montant nul est écrit « 0,00 » (une cellule vide se lirait « inconnu »).
 */
export function invoicesCsv(book) {
  const rows = book.invoices
    .filter((i) => i.status === 'issued' && !isCommercial(i))
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate) || String(a.number).localeCompare(String(b.number)))
    .map((i) => {
      const sign = i.type === 'credit' ? -1 : 1;
      return [
        DOC_KIND[i.type] || 'Facture',
        i.number,
        frDate(i.issueDate),
        i.type === 'credit' ? '' : frDate(i.dueDate),
        i.client.name,
        i.client.siren || '',
        amount(sign * i.totals.totalHt),
        amount(sign * i.totals.totalVat),
        amount(sign * i.totals.totalTtc),
        // Reste dû d'un avoir déjà signé par outstanding() (négatif : remboursement dû au client).
        amount(book.outstanding(i)),
      ];
    });
  return toCsv(['Type', 'Numéro', 'Date', 'Échéance', 'Client', 'SIREN', 'Total HT', 'TVA', 'Total TTC', 'Reste dû'], rows);
}

/** Liste des dépenses (écran Dépenses). */
export function purchasesCsv(purchases, categoryLabel) {
  const rows = [...purchases]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => {
      const sign = p.type === 'credit' ? -1 : 1;
      const ht = p.lines.reduce((s, l) => s + l.ht, 0);
      return [
        frDate(p.date),
        p.supplier.name,
        p.number || '',
        [...new Set(p.lines.map((l) => categoryLabel(l.categoryId)))].join(', '),
        money(sign * ht),
        money(sign * (p.totalTtc - ht)),
        money(sign * p.totalTtc),
        money(sign * (p.totalTtc - p.paid)),
      ];
    });
  return toCsv(['Date', 'Fournisseur', 'N° de facture', 'Catégorie', 'Total HT', 'TVA', 'Total TTC', 'Reste à payer'], rows);
}
