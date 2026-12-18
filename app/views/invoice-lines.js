/**
 * Lignes du formulaire de pièce de vente (facture, devis, acompte, avoir, bons) : désignation et
 * description, quantité et unité (heure, jour, forfait, m²…), prix unitaire, remise, TVA, nature.
 * Entreprise en franchise de TVA : ni colonne TVA ni « HT » (le prix saisi est le prix facturé).
 */

import { VAT_RATES_BP } from '../../core/invoices.js?v=8ce4c17';
import { LINE_UNITS, lineUnit } from '../../core/units.js?v=8ce4c17';
import { html, opt, raw } from '../html.js?v=8ce4c17';
import { ICONS } from '../icons.js?v=8ce4c17';
import { pct, ws } from '../state.js?v=8ce4c17';

export function linesSection(d, { franchise }) {
  const priceLabel = franchise ? 'Prix unitaire' : 'Prix unitaire HT';
  return html`<div class="form-section">
    <h3 class="form-subsection-title">Lignes</h3>
    <div class="table-scroll">
      <table class="table lines-table cards-mobile">
        <thead>
          <tr>
            <th style="width:34%">Désignation</th>
            <th>Qté</th>
            <th>Unité</th>
            <th>${priceLabel}</th>
            <th>Remise</th>
            ${franchise ? '' : html`<th>TVA</th>`}
            <th>Nature</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${d.lines.map(
            (l, i) =>
              html`<tr>
                <td class="cards-full" data-label="Désignation">
                  <input
                    class="input"
                    name="lines.${i}.label"
                    list="catalog-list"
                    autocomplete="off"
                    aria-label="Désignation, ligne ${i + 1}"
                    value="${l.label}"
                    placeholder="Ex. : Accompagnement mars"
                  />
                  <textarea
                    class="input line-description"
                    name="lines.${i}.description"
                    rows="2"
                    maxlength="5000"
                    aria-label="Description détaillée, ligne ${i + 1} (facultatif)"
                    placeholder="Description détaillée (facultatif)"
                  >
${l.description || ''}</textarea>
                </td>
                <td style="width:80px" data-label="Quantité">
                  <input
                    class="input"
                    name="lines.${i}.qty"
                    aria-label="Quantité, ligne ${i + 1}"
                    inputmode="decimal"
                    value="${String(l.qty).replace('.', ',')}"
                  />
                </td>
                <td style="width:120px" data-label="Unité">
                  <select class="input" name="lines.${i}.unit" aria-label="Unité, ligne ${i + 1}">
                    ${Object.entries(LINE_UNITS).map(([k, u]) => opt(k, u.label, lineUnit(l) === k))}
                  </select>
                </td>
                <td style="width:130px" data-label="${priceLabel}">
                  <input
                    class="input"
                    name="lines.${i}.priceText"
                    aria-label="${priceLabel}, ligne ${i + 1}"
                    inputmode="decimal"
                    value="${l.priceText}"
                    placeholder="0,00"
                  />
                </td>
                <td style="width:90px" data-label="Remise (%)">
                  <input
                    class="input"
                    name="lines.${i}.discountText"
                    aria-label="Remise en %, ligne ${i + 1}"
                    inputmode="decimal"
                    value="${l.discountText ?? ''}"
                    placeholder="0 %"
                  />
                </td>
                ${
                  franchise
                    ? ''
                    : html`<td style="width:100px" data-label="TVA">
                        <select class="input" name="lines.${i}.vatRateBp" aria-label="TVA, ligne ${i + 1}">
                          ${VAT_RATES_BP.map((r) => opt(r, pct(r), l.vatRateBp === r))}
                        </select>
                      </td>`
                }
                <td style="width:120px" data-label="Nature">
                  <select class="input" name="lines.${i}.nature" aria-label="Nature, ligne ${i + 1}">
                    ${opt('services', 'Service', l.nature === 'services')}${opt('biens', 'Bien', l.nature === 'biens')}
                  </select>
                </td>
                <td style="width:44px" class="cards-action">
                  ${d.lines.length > 1 ? html`<button type="button" class="btn-icon" data-action="line-remove" data-index="${i}" aria-label="Supprimer la ligne">${raw(ICONS.close)}</button>` : ''}
                </td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <datalist id="catalog-list">${(ws.company.catalog || []).map((c) => html`<option value="${c.label}"></option>`)}</datalist>
    <button type="button" class="btn btn-secondary btn-sm" data-action="line-add" style="margin-top:10px">+ Ajouter une ligne</button>
    ${(ws.company.catalog || []).length ? '' : html`<p class="form-hint">Astuce : enregistrez vos prestations habituelles dans <a href="#/parametres/catalogue">Paramètres › Prestations et articles</a> pour les retrouver ici avec leur prix.</p>`}
  </div>`;
}
