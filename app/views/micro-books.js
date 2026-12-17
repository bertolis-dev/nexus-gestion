/**
 * Écran URSSAF (micro-entrepreneur) : livre des recettes et registre des achats de l'année affichée,
 * export Excel et version imprimable (zone print-area, un livre à la fois).
 */

import { purchasesRegister, receiptsBook } from '../../core/micro.js?v=a23c12d';
import { html } from '../html.js?v=a23c12d';
import { eur, frDate, today, ui, ws } from '../state.js?v=a23c12d';

const NATURE = { biens: 'Vente', services: 'Prestation' };

/** Année affichée par les livres (année en cours par défaut). */
export const booksYear = () => ui.microYear || Number(today().slice(0, 4));

/** Registre des achats obligatoire : activité de vente de marchandises ou d'hébergement (famille « biens »). */
export const showsPurchases = () => ws.company.microActivity === 'bic-vente';

const range = (year) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

/** Lignes du livre des recettes de l'année. */
export const receiptsOf = (year) => receiptsBook(ws.microReceipts(), range(year));

/** Lignes du registre des achats de l'année. */
export const purchasesOf = (year) => purchasesRegister(ws.microPurchases(), range(year));

function yearNav(year) {
  const first = Math.min(year, ...ws.microReceipts().map((r) => Number(r.date.slice(0, 4))));
  const current = Number(today().slice(0, 4));
  return html`<div class="no-print" style="display:flex;gap:6px;align-items:center">
    ${year > first ? html`<button class="btn btn-secondary btn-sm" data-action="micro-year" data-value="${year - 1}" aria-label="Année ${year - 1}">← ${year - 1}</button>` : ''}
    ${year < current ? html`<button class="btn btn-secondary btn-sm" data-action="micro-year" data-value="${year + 1}" aria-label="Année ${year + 1}">${year + 1} →</button>` : ''}
  </div>`;
}

function head(title, year, book) {
  return html`<div class="view-header-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:16px 16px 0">
    <h2>${title} ${year}</h2>
    <div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap">
      ${yearNav(year)}
      <button class="btn btn-secondary btn-sm" data-action="${book === 'recettes' ? 'export-receipts' : 'export-purchases'}">Exporter (Excel)</button>
      <button class="btn btn-secondary btn-sm" data-action="micro-print" data-value="${book}">Imprimer / PDF</button>
    </div>
  </div>`;
}

const printClass = (book) => (ui.microPrint === book ? 'print-area' : '');

/** Livre des recettes : date, pièce, client, nature, mode de règlement, montant. */
export function receiptsCard() {
  const year = booksYear();
  const book = receiptsOf(year);
  return html`<div class="card table-card ${printClass('recettes')}" data-receipts-book>
    ${head('Livre des recettes', year, 'recettes')}
    ${ui.microPrint === 'recettes' ? html`<p style="padding:0 16px">${ws.company.name}${ws.company.siren ? ` — SIREN ${ws.company.siren}` : ''}</p>` : ''}
    ${
      book.rows.length
        ? html`<div class="table-scroll">
            <table class="table cards-mobile">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Pièce</th>
                  <th>Client</th>
                  <th>Nature</th>
                  <th>Mode</th>
                  <th class="num">Montant</th>
                </tr>
              </thead>
              <tbody>
                ${book.rows.map(
                  (r) =>
                    html`<tr>
                      <td data-label="Date">${frDate(r.date)}</td>
                      <td class="mono" data-label="Pièce">${r.invoiceNumber}</td>
                      <td data-label="Client">${r.clientName}</td>
                      <td data-label="Nature">${NATURE[r.nature] || ''}</td>
                      <td data-label="Mode">${r.method}</td>
                      <td class="num" data-label="Montant">${eur(r.amount)}</td>
                    </tr>`,
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="5">Total</td>
                  <td class="num">${eur(book.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>`
        : html`<div class="empty-state">
            <p class="text-muted">Règlements des factures (rapprochés en banque ou saisis sur la facture) et ventes de caisse apparaissent ici.</p>
          </div>`
    }
  </div>`;
}

/** Registre des achats : date, fournisseur, pièce, nature de l'achat, montant, réglé. */
export function purchasesCard() {
  if (!showsPurchases()) return '';
  const year = booksYear();
  const reg = purchasesOf(year);
  return html`<div class="card table-card ${printClass('achats')}" data-purchases-register>
    ${head('Registre des achats', year, 'achats')}
    ${
      reg.rows.length
        ? html`<div class="table-scroll">
            <table class="table cards-mobile">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Fournisseur</th>
                  <th>Pièce</th>
                  <th>Nature</th>
                  <th>Réglé</th>
                  <th class="num">Montant</th>
                </tr>
              </thead>
              <tbody>
                ${reg.rows.map(
                  (p) =>
                    html`<tr>
                      <td data-label="Date">${frDate(p.date)}</td>
                      <td data-label="Fournisseur">${p.supplierName}</td>
                      <td class="mono" data-label="Pièce">${p.number}</td>
                      <td data-label="Nature">${p.label}</td>
                      <td data-label="Réglé">${p.paid ? 'Oui' : 'Non'}</td>
                      <td class="num" data-label="Montant">${eur(p.amount)}</td>
                    </tr>`,
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="5">Total</td>
                  <td class="num">${eur(reg.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>`
        : html`<div class="empty-state"><p class="text-muted">Les dépenses enregistrées dans « Achats » apparaissent ici.</p></div>`
    }
  </div>`;
}
