/**
 * Fiche d'un article, en plein écran dans la caisse (#/caisse/article-<id>) : visuel de la tuile, prix
 * TTC en caisse et HT, TVA, code-barres, stock et seuil d'alerte, dernières ventes et mouvements de
 * stock ; « Ajouter au ticket » (caisse ouverte), « Modifier », « Imprimer l'étiquette », « Retour ».
 * Code scanné absent du catalogue : #/caisse/code-<code> (« Créer ce produit » pour le responsable).
 * Ouverte par la douchette hors de l'écran de vente (actions/product-scan.js), par « Vérifier un
 * produit » sur l'accueil de la caisse, ou par le bouton « Fiche » du catalogue. Calculs : core/pos/scan.js.
 */

import { unitTtcOf } from '../../core/pos/cart.js?v=a23c12d';
import { productSheet } from '../../core/pos/scan.js?v=a23c12d';
import { findByBarcode } from '../../core/pos/barcode.js?v=a23c12d';
import { html, raw } from '../html.js?v=a23c12d';
import { eur, pct, ui, ws } from '../state.js?v=a23c12d';
import { badge, icon } from '../ui/common.js?v=a23c12d';
import { POS_ICONS, posIconName } from '../ui/pos-icons.js?v=a23c12d';
import { cartLocked, isPosManager, posRegister, posState } from '../caisse-state.js?v=a23c12d';
import { tint } from './caisse.js?v=a23c12d';

const qty = (q) => Number(q).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const when = (iso) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
const frDay = (day) =>
  String(day || '')
    .split('-')
    .reverse()
    .join('/');

/** Segment d'adresse décodé (un « % » isolé ne fait pas planter l'écran). */
export function fromHash(part) {
  try {
    return decodeURIComponent(part || '');
  } catch {
    return String(part || '');
  }
}

/** Caisse de ce poste ouverte, panier modifiable : l'article peut être ajouté au ticket. */
export function canAddToTicket() {
  const reg = posRegister();
  return Boolean(reg && ws.currentSession(reg.id) && !cartLocked() && (ui.demo || posState().available !== false));
}

const back = html`<button type="button" class="btn btn-secondary pos-article-btn" data-action="product-back">${icon('undo', 18)} Retour</button>`;

export function viewProduct(part) {
  const id = fromHash(part);
  const item = (ws.company.catalog || []).find((i) => i.id === id);
  if (!item)
    return html`<div class="pos-article">
      <h1 class="pos-article-title" tabindex="-1">Article introuvable</h1>
      <p class="pos-article-note">Cet article n’est plus dans le catalogue (retiré entre-temps).</p>
      <div class="pos-article-actions">${back}</div>
    </div>`;
  const franchise = ws.company.vatRegime === 'franchise';
  const sheet = productSheet(item, {
    sales: [...ws.pos.sales, ...(ws.posPending || [])],
    moves: ws.stockMoves || [],
    levels: item.tracked ? ws.stockLevels() : [],
  });
  const fact = (label, value) =>
    html`<div class="pos-article-fact">
      <dt>${label}</dt>
      <dd>${value}</dd>
    </div>`;
  const lvl = sheet.level;
  return html`<article class="pos-article" aria-labelledby="pos-article-title">
    <header class="pos-article-head">
      <span class="pos-tile-pic pos-article-pic pos-c${tint(item.label)}" aria-hidden="true">${raw(POS_ICONS[posIconName(item.label, item.nature)])}</span>
      <div class="pos-article-name">
        <h1 class="pos-article-title" id="pos-article-title" tabindex="-1">${item.label}</h1>
        <p class="pos-article-note">
          ${item.category || 'Sans catégorie'} ·
          ${item.nature === 'biens' ? 'Bien' : 'Service'}${item.favorite ? html` · ${icon('starFilled', 13)} Favori` : ''}
        </p>
      </div>
      <p class="pos-article-price"><span>Prix en caisse</span><strong>${eur(unitTtcOf(item, { franchise }))}</strong><span>TTC</span></p>
    </header>
    <div class="pos-article-actions">
      ${canAddToTicket() ? html`<button type="button" class="btn btn-primary pos-article-btn" data-action="product-add" data-id="${item.id}">${icon('coin', 18)} Ajouter au ticket</button>` : ''}
      <button type="button" class="btn btn-secondary pos-article-btn" data-action="product-edit" data-id="${item.id}">${icon('pencil', 18)} Modifier</button>
      <button type="button" class="btn btn-secondary pos-article-btn" data-action="product-label" data-id="${item.id}">
        ${icon('printer', 18)} Imprimer l’étiquette
      </button>
      ${back}
    </div>
    <dl class="pos-article-facts">
      ${fact('Prix HT', eur(item.unitPrice))} ${fact('TVA', franchise ? 'Sans TVA (franchise)' : pct(item.vatRateBp || 0))}
      ${fact('Code-barres', item.barcode ? html`<span class="mono">${item.barcode}</span>` : html`<span class="text-muted">Aucun</span>`)}
      ${
        lvl
          ? html`${fact('Stock actuel', html`<strong class="pos-article-stock">${qty(lvl.level)}</strong> ${lvl.low ? badge('Stock bas', 'warning') : ''}`)}
            ${fact('Seuil d’alerte', item.stockAlert != null && item.stockAlert !== '' ? qty(item.stockAlert) : html`<span class="text-muted">Aucun</span>`)}`
          : fact('Stock', html`<span class="text-muted">Non suivi</span>`)
      }
    </dl>
    ${salesBlock(sheet.sales)} ${lvl ? movesBlock(sheet.moves) : ''}
  </article>`;
}

function salesBlock(list) {
  return html`<section class="pos-article-block" aria-labelledby="pos-article-sales">
    <h2 id="pos-article-sales">Dernières ventes en caisse</h2>
    ${
      list.length
        ? html`<ul class="pos-article-list">
            ${list.map((s) => {
              const inner = html`<span class="mono">${s.number || 'En attente d’envoi'}</span
                ><span class="pos-article-meta">${when(s.at) || frDay(s.date)} · ${qty(s.qty)} vendu${s.qty > 1 ? 's' : ''}</span
                ><strong>${eur(s.ttc)}</strong>`;
              return html`<li>
                ${s.pending ? html`<span class="pos-article-row">${inner}</span>` : html`<a class="pos-article-row" href="#/caisse/ticket-${s.id}">${inner}</a>`}
                ${s.mode === 'test' ? badge('Test', 'warning') : ''}
              </li>`;
            })}
          </ul>`
        : html`<p class="pos-article-note">Aucune vente en caisse pour l’instant.</p>`
    }
  </section>`;
}

function movesBlock(list) {
  return html`<section class="pos-article-block" aria-labelledby="pos-article-moves">
    <h2 id="pos-article-moves">Derniers mouvements de stock</h2>
    ${
      list.length
        ? html`<ul class="pos-article-list">
            ${list.map(
              (m) =>
                html`<li>
                  <span class="pos-article-row"
                    ><span>${frDay(m.date)}</span><span class="pos-article-meta">${m.reason}</span><strong>${m.qty > 0 ? '+' : ''}${qty(m.qty)}</strong></span
                  >
                </li>`,
            )}
          </ul>`
        : html`<p class="pos-article-note">Aucune entrée ni correction saisie (les ventes sont déduites toutes seules).</p>`
    }
  </section>`;
}

/** Code scanné ou tapé, absent du catalogue : le responsable crée l'article, code déjà rempli. */
export function viewUnknownCode(part) {
  const code = fromHash(part);
  // Code associé entre-temps (autre onglet, retour arrière) : la fiche directement.
  const item = findByBarcode(ws.company.catalog, code);
  if (item) return viewProduct(encodeURIComponent(item.id));
  return html`<div class="pos-article">
    <div class="pos-article-unknown" role="alert">
      <h1 class="pos-article-title" tabindex="-1">Code inconnu</h1>
      <p class="pos-article-code mono">${code}</p>
      <p class="pos-article-note">${isPosManager() ? 'Aucun article du catalogue ne porte ce code-barres.' : 'Code inconnu : demandez au responsable.'}</p>
    </div>
    <div class="pos-article-actions">
      ${isPosManager() ? html`<button type="button" class="btn btn-primary pos-article-btn" data-action="product-create" data-value="${code}">${icon('package', 18)} Créer ce produit</button>` : ''}
      <button type="button" class="btn btn-secondary pos-article-btn" data-action="product-check-start">
        ${icon('scanFrame', 18)} Vérifier un autre produit
      </button>
      ${back}
    </div>
  </div>`;
}

/**
 * « Vérifier un produit » sur l'accueil de la caisse : champ prêt pour la douchette, ou code ou nom
 * tapé ; plusieurs articles trouvés par le nom : liste à choisir.
 */
export function checkPanel() {
  const c = ui.productCheck;
  if (!c) return '';
  const found = (c.results || []).map((id) => (ws.company.catalog || []).find((i) => i.id === id)).filter(Boolean);
  return html`<section class="pos-home-block pos-check" aria-labelledby="pos-check-title">
    <div class="pos-home-head">
      <h2 id="pos-check-title">${icon('scanFrame', 18)} Vérifier un produit</h2>
      <button type="button" class="btn-link pos-check-close" data-action="product-check-stop">Fermer</button>
    </div>
    <form class="pos-scan" data-form="posx-check" autocomplete="off">
      <label for="pos-check-input" class="pos-scan-label">Scannez l’article, ou tapez son code ou son nom</label>
      <div class="pos-scan-row">
        <span class="pos-scan-icon" aria-hidden="true">${icon('scanFrame', 22)}</span>
        <input class="input pos-scan-input" id="pos-check-input" name="code" value="${c.query || ''}" placeholder="En attente d’un scan…" />
        <button class="btn btn-primary" type="submit">Voir la fiche</button>
      </div>
    </form>
    ${
      found.length
        ? html`<ul class="pos-results" aria-label="Articles trouvés">
            ${found.map(
              (i) =>
                html`<li>
                  <a class="pos-result" href="#/caisse/article-${encodeURIComponent(i.id)}"
                    ><span>${i.label}${i.barcode ? html` <span class="text-muted mono">${i.barcode}</span>` : ''}</span
                    ><strong>${eur(unitTtcOf(i, { franchise: ws.company.vatRegime === 'franchise' }))}</strong></a
                  >
                </li>`,
            )}
          </ul>`
        : c.query
          ? html`<p class="pos-article-note" role="status">Aucun article ne correspond à « ${c.query} ».</p>`
          : ''
    }
  </section>`;
}
