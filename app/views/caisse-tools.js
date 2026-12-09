/**
 * Caisse, outils hors vente : statistiques (meilleures ventes, ventes par heure, panier moyen, par
 * jour, semaine ou mois), inventaire à la douchette (compté contre stock théorique, écarts) et
 * étiquettes de codes-barres (nom, prix, code ; codes internes créés pour les articles sans code).
 * Actions dans actions/caisse-tools.js.
 */

import { unitTtcOf } from '../../core/pos/cart.js?v=1dc2b5f';
import { inventoryRows, untrackedCounted } from '../../core/pos/inventory.js?v=1dc2b5f';
import { barcodeSvg, labelSheet } from '../../core/pos/labels.js?v=1dc2b5f';
import { periodRange } from '../../core/pos/stats.js?v=1dc2b5f';
import { field, html, raw } from '../html.js?v=1dc2b5f';
import { eur, today, ui, ws } from '../state.js?v=1dc2b5f';
import { icon, viewHeader } from '../ui/common.js?v=1dc2b5f';
import { inventoryCounts } from '../caisse-state.js?v=1dc2b5f';

const qtyTxt = (q) => Number(q).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const frDay = (d) => d.split('-').reverse().join('/');
const franchise = () => ({ franchise: ws.company.vatRegime === 'franchise' });

// ------------------------------------------------------------------ statistiques

const KINDS = [
  ['day', 'Jour'],
  ['week', 'Semaine'],
  ['month', 'Mois'],
];

function periodLabel(kind, range) {
  if (kind === 'day')
    return new Date(`${range.from}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (kind === 'month') return new Date(`${range.from}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return `semaine du ${frDay(range.from)} au ${frDay(range.to)}`;
}

/** Ventes par heure : barres en SVG (décrites pour les lecteurs d'écran) et tableau des heures actives. */
function hoursChart(byHour) {
  const active = byHour.filter((h) => h.tickets);
  if (!active.length) return html`<p class="text-muted" style="margin:0">Aucune vente sur la période.</p>`;
  const first = Math.min(8, active[0].hour);
  const last = Math.max(19, active.at(-1).hour);
  const hours = byHour.slice(first, last + 1);
  const max = Math.max(...hours.map((h) => h.ttc), 1);
  const w = 28;
  const H = 120;
  const desc = active.map((h) => `${h.hour} h : ${h.tickets} ticket${h.tickets > 1 ? 's' : ''}, ${eur(h.ttc)}`).join(' ; ');
  return html`<figure class="pos-stats-figure">
    <svg class="pos-stats-hours" viewBox="0 0 ${hours.length * w} ${H + 18}" role="img" aria-label="Ventes par heure : ${desc}">
      ${hours.map((h, i) => {
        const bh = Math.round((h.ttc / max) * H);
        return raw(
          `<rect x="${i * w + 4}" y="${H - bh}" width="${w - 8}" height="${bh}" rx="3" class="pos-stats-bar"/><text x="${i * w + w / 2}" y="${H + 14}" text-anchor="middle" class="pos-stats-axis">${h.hour}</text>`,
        );
      })}
    </svg>
    <figcaption class="text-muted">Chiffre d’affaires TTC par heure de la journée (heure de Paris).</figcaption>
  </figure>`;
}

function topTable(title, list, key) {
  const max = Math.max(...list.map((i) => i[key]), 1);
  return html`<div class="card table-card" style="min-width:0">
    <h2 style="padding:16px 16px 0">${title}</h2>
    ${
      list.length
        ? html`<div class="table-scroll">
            <table class="table">
              <thead>
                <tr>
                  <th>Article</th>
                  <th class="num">Quantité</th>
                  <th class="num">CA TTC</th>
                </tr>
              </thead>
              <tbody>
                ${list.slice(0, 10).map(
                  (i) =>
                    html`<tr>
                      <td>
                        ${i.label}
                        <span class="pos-stats-meter" aria-hidden="true"><span style="width:${Math.max(2, Math.round((i[key] / max) * 100))}%"></span></span>
                      </td>
                      <td class="num">${qtyTxt(i.qty)}</td>
                      <td class="num">${eur(i.ttc)}</td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>`
        : html`<p class="text-muted" style="padding:0 16px 16px">Aucune vente sur la période.</p>`
    }
  </div>`;
}

export function viewStats() {
  const q = ui.posStats || {};
  const kind = q.kind || 'day';
  const day = q.day || today();
  const range = periodRange(kind, day);
  const st = ws.posStats(range);
  const tile = (label, value) => html`<div class="pos-stats-tile"><span>${label}</span><strong>${value}</strong></div>`;
  return html`${viewHeader('Statistiques de caisse', periodLabel(kind, range))}
    <form class="card pos-stats-nav" data-form="posx-stats">
      <div class="pos-tabs" role="group" aria-label="Période">
        ${KINDS.map(
          ([k, l]) =>
            html`<button
              type="button"
              class="pos-tab ${k === kind ? 'is-active' : ''}"
              data-action="pos-stats-kind"
              data-value="${k}"
              aria-pressed="${k === kind ? 'true' : 'false'}"
            >
              ${l}
            </button>`,
        )}
      </div>
      <div class="pos-stats-when">
        <button type="button" class="btn btn-secondary" data-action="pos-stats-shift" data-value="-1" aria-label="Période précédente">‹</button>
        ${field('Jour de référence', html`<input class="input" type="date" name="day" value="${day}" />`)}
        <button type="button" class="btn btn-secondary" data-action="pos-stats-shift" data-value="1" aria-label="Période suivante">›</button>
        <button class="btn btn-secondary" type="submit">Afficher</button>
      </div>
    </form>
    <div class="pos-stats-tiles">
      ${tile('Tickets', String(st.tickets))} ${tile('Chiffre d’affaires TTC', eur(st.revenueTtc))} ${tile('Panier moyen', eur(st.basket))}
      ${tile('Retours', eur(st.refundsTtc))}
    </div>
    <div class="card">
      <h2 style="margin-top:0">Ventes par heure</h2>
      ${hoursChart(st.byHour)}
    </div>
    <div class="pos-stats-grid">
      ${topTable('Meilleures ventes en quantité', st.items, 'qty')} ${topTable('Meilleures ventes en chiffre d’affaires', st.byRevenue, 'ttc')}
    </div>`;
}

// ------------------------------------------------------------------ inventaire

export function viewInventory() {
  const counts = inventoryCounts();
  const inv = ui.posInv || {};
  const levels = ws.stockLevels();
  const rows = inventoryRows(levels, counts, { zeroMissing: Boolean(inv.zeroMissing) });
  const extra = untrackedCounted(ws.company.catalog, counts);
  const gaps = rows.filter((r) => r.counted != null && r.gap !== 0).length;
  const counted = Object.keys(counts).length;
  return html`${viewHeader('Inventaire à la douchette', 'Scannez chaque article compté : le compté est comparé au stock théorique.')}
    <form class="pos-scan" data-form="posx-inv-scan" autocomplete="off">
      <label for="pos-inv-input" class="pos-scan-label">Scanner un article compté</label>
      <div class="pos-scan-row">
        <span class="pos-scan-icon" aria-hidden="true">${icon('scanFrame', 22)}</span>
        <input class="input pos-scan-input" id="pos-inv-input" name="code" placeholder="Code-barres (douchette) ou nom de l’article, puis Entrée" />
        <button class="btn btn-primary" type="submit">Compter</button>
      </div>
    </form>
    ${
      levels.length
        ? html`<div class="card table-card" style="min-width:0">
            <h2 style="padding:16px 16px 0">
              Comptage (${counted} article${counted > 1 ? 's' : ''} compté${counted > 1 ? 's' : ''}, ${gaps} écart${gaps > 1 ? 's' : ''})
            </h2>
            <div class="table-scroll">
              <table class="table cards-mobile">
                <thead>
                  <tr>
                    <th>Article</th>
                    <th class="num">Théorique</th>
                    <th class="num">Compté</th>
                    <th class="num">Écart</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(
                    (r) =>
                      html`<tr class="${inv.last === r.item.id ? 'pos-flash' : ''}">
                        <td data-label="Article">${r.item.label}${r.item.barcode ? html`<br /><span class="text-muted mono">${r.item.barcode}</span>` : ''}</td>
                        <td class="num" data-label="Théorique">${qtyTxt(r.expected)}</td>
                        <td class="num" data-label="Compté">
                          <input
                            class="input pos-qty"
                            data-inv-count="${r.item.id}"
                            inputmode="decimal"
                            value="${counts[r.item.id] != null ? String(counts[r.item.id]).replace('.', ',') : ''}"
                            placeholder="${inv.zeroMissing ? '0' : '—'}"
                            aria-label="Quantité comptée de ${r.item.label}"
                          />
                        </td>
                        <td class="num ${r.gap < 0 ? 'text-danger' : ''}" data-label="Écart">
                          ${r.counted == null ? 'non compté' : `${r.gap > 0 ? '+' : ''}${qtyTxt(r.gap)}`}
                        </td>
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>
          </div>`
        : html`<div class="card">
            <p style="margin:0">Aucun article n’est suivi en stock : cochez « Suivre le stock » sur les fiches dans Paramètres › Prestations et articles.</p>
          </div>`
    }
    ${extra.length ? html`<p class="form-hint">Comptés mais non suivis en stock (sans effet) : ${extra.map((i) => i.label).join(', ')}.</p>` : ''}
    <form class="card" data-form="posx-inv-save" style="display:flex;flex-direction:column;gap:12px;max-width:620px">
      <h2 style="margin:0">Enregistrer l’inventaire</h2>
      ${field('Date de l’inventaire', html`<input class="input" type="date" name="date" required value="${today()}" />`)}
      <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
        ><input type="checkbox" name="zeroMissing" data-inv-zero ${inv.zeroMissing ? raw('checked') : ''} />Compter à zéro les articles non scannés</label
      >
      <p class="text-muted" style="margin:0">
        Chaque écart devient une correction de stock « Inventaire du … », visible dans Paramètres › Prestations et articles.
      </p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary" type="submit">Enregistrer l’inventaire</button>
        <button type="button" class="btn btn-secondary" data-action="pos-inv-clear">Effacer le comptage</button>
      </div>
    </form>`;
}

// ------------------------------------------------------------------ étiquettes

export function viewLabels() {
  const cat = ws.company.catalog || [];
  const qty = ui.posLabels?.qty || {};
  const priceOf = (i) => unitTtcOf(i, franchise());
  const sheet = labelSheet(
    cat,
    Object.entries(qty).map(([itemId, n]) => ({ itemId, qty: n })),
    priceOf,
  );
  return html`${viewHeader('Étiquettes de codes-barres', 'Choisissez les articles et le nombre d’étiquettes, puis imprimez la planche.')}
    <div class="card table-card no-print" style="min-width:0">
      <div style="display:flex;gap:8px;flex-wrap:wrap;padding:16px 16px 0">
        <button type="button" class="btn btn-secondary btn-sm" data-action="pos-label-all" data-value="1">Une étiquette par article</button>
        <button type="button" class="btn btn-secondary btn-sm" data-action="pos-label-all" data-value="0">Tout remettre à zéro</button>
      </div>
      ${
        cat.length
          ? html`<div class="table-scroll">
              <table class="table cards-mobile">
                <thead>
                  <tr>
                    <th>Article</th>
                    <th>Code-barres</th>
                    <th class="num">Prix TTC</th>
                    <th class="num">Étiquettes</th>
                  </tr>
                </thead>
                <tbody>
                  ${cat.map(
                    (i) =>
                      html`<tr>
                        <td data-label="Article">${i.label}</td>
                        <td data-label="Code-barres" class="mono">
                          ${i.barcode || html`<button type="button" class="btn btn-secondary btn-sm" data-action="pos-label-code" data-id="${i.id}">Créer un code</button>`}
                        </td>
                        <td class="num" data-label="Prix TTC">${eur(priceOf(i))}</td>
                        <td class="num" data-label="Étiquettes">
                          ${
                            i.barcode
                              ? html`<input
                                  class="input pos-qty"
                                  data-label-qty="${i.id}"
                                  inputmode="numeric"
                                  value="${qty[i.id] || ''}"
                                  placeholder="0"
                                  aria-label="Nombre d’étiquettes de ${i.label}"
                                />`
                              : html`<span class="text-muted">sans code</span>`
                          }
                        </td>
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>`
          : html`<p class="text-muted" style="padding:16px">Le catalogue est vide : ajoutez vos articles dans Paramètres › Prestations et articles.</p>`
      }
      <p class="form-hint" style="padding:0 16px 16px;margin:0">
        « Créer un code » attribue un code EAN-13 interne commençant par 20 (plage réservée à l’usage interne, jamais celle d’un fabricant).
      </p>
    </div>
    ${
      sheet.length
        ? html`<div class="card no-print" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <strong>${sheet.length} étiquette${sheet.length > 1 ? 's' : ''}</strong>
              <button type="button" class="btn btn-primary" data-action="print">${icon('printer', 14)} Imprimer les étiquettes</button>
            </div>
            <section class="pos-label-sheet print-area" aria-label="Planche d’étiquettes">
              ${sheet.map(
                (l) =>
                  html`<div class="pos-label">
                    <span class="pos-label-name">${l.label}</span>
                    <span class="pos-label-price">${eur(l.price)}</span>
                    ${raw(barcodeSvg(l.barcode))}
                  </div>`,
              )}
            </section>`
        : ''
    }`;
}
