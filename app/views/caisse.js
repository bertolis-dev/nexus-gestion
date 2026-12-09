/**
 * Écran « Caisse » : recherche et douchette à gauche, panier à droite, total TTC et boutons
 * d'encaissement sous le total. Le ticket, l'historique, les retours et la clôture sont dans
 * caisse-docs.js ; paiement en plusieurs fois et fidélité dans caisse-plus.js ; statistiques,
 * inventaire et étiquettes dans caisse-tools.js ; les actions dans actions/caisse*.js.
 */

import { cartTotals, cashStatus, lineTtc, unitTtcOf } from '../../core/pos/cart.js?v=e5d40c4';
import { catalogCategories, categoryKey } from '../../core/catalog.js?v=e5d40c4';
import { field, html, raw } from '../html.js?v=e5d40c4';
import { cloudState, eur, ui, ws } from '../state.js?v=e5d40c4';
import { badge, icon } from '../ui/common.js?v=e5d40c4';
import { POS_ICONS, posIconName } from '../ui/pos-icons.js?v=e5d40c4';
import { cartLocked, isPosManager, posState, posRegister, parkedCarts } from '../caisse-state.js?v=e5d40c4';
import { viewTicket, viewHistory, viewClosing } from './caisse-docs.js?v=e5d40c4';
import { fidDialog, loyaltyPanel, paidSoFar, splitDialog } from './caisse-plus.js?v=e5d40c4';
import { viewInventory, viewLabels, viewStats } from './caisse-tools.js?v=e5d40c4';
import { offlineBar, viewPending, viewPendingTicket } from './caisse-offline.js?v=e5d40c4';
import { OFFLINE_SERVER_UPDATE, isOffline, offlineReady } from '../caisse-offline.js?v=e5d40c4';
import { ZERO_TICKET } from '../../core/pos/sale.js?v=e5d40c4';

const pctTxt = (bp) => `${String(bp / 100).replace('.', ',')} %`;
const qtyTxt = (q) => String(q).replace('.', ',');

export function viewCaisse(arg) {
  const reg = posRegister();
  const sub = Boolean(arg);
  return html`${posBar(reg, sub)}
    <div class="pos-page">${caisseBody(arg)}</div>`;
}

function caisseBody(arg) {
  if (arg === 'historique') return viewHistory();
  if (arg === 'cloture') return viewClosing();
  if (arg === 'stats') return viewStats();
  if (arg === 'inventaire') return viewInventory();
  if (arg === 'etiquettes') return viewLabels();
  if (arg === 'attente') return viewPending();
  if (arg?.startsWith('attente-')) return viewPendingTicket(arg.slice(8));
  if (arg?.startsWith('ticket-')) return viewTicket(arg.slice(7));
  const st = posState();
  const reg = posRegister();
  if (!ui.demo && st.available === false)
    return html`<div class="card">
      <p style="margin:0">Le module Caisse n’est pas encore activé sur le serveur : la mise à jour de la base (migration 0037) doit être appliquée.</p>
    </div>`;
  if (!reg) return chooseRegister();
  const session = ws.currentSession(reg.id);
  if (!session) return openForm(reg);
  return html`${pendingFinalizations(reg)}
    <div class="pos-layout">
      <section class="pos-left" aria-label="Recherche et articles">${scanPanel()}${favorites()}</section>
      <section class="pos-right" aria-label="Panier">${cartPanel(reg)}</section>
    </div>
    ${st.cash ? cashDialog() : ''} ${st.card ? cardDialog(reg) : ''} ${st.split && !st.card && !st.cash ? splitDialog() : ''} ${st.fid ? fidDialog() : ''}`;
}

const cashier = () => {
  if (ui.demo) return 'Démonstration';
  const u = cloudState.session?.user;
  return u?.user_metadata?.full_name || u?.email || '';
};

/**
 * Bandeau du terminal (la caisse s'ouvre en plein écran, sans le menu de l'application) : caisse, état,
 * caissier, date et heure, accès à l'historique et à la clôture, et sortie de la caisse.
 */
function posBar(reg, sub) {
  const open = Boolean(reg && ws.currentSession(reg.id));
  const now = new Date();
  const when = `${now.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const title = html`Nexus Caisse${reg ? html` <span class="pos-bar-reg">· ${reg.name}</span>` : ''}`;
  const who = cashier();
  return html`<header class="pos-bar">
    <div class="pos-bar-id">
      <span class="pos-bar-dot ${open ? 'is-open' : ''}" aria-hidden="true"></span>
      ${sub ? html`<span class="pos-bar-title">${title}</span>` : html`<h1 class="pos-bar-title" tabindex="-1">${title}</h1>`}
      ${reg?.mode === 'test' ? badge('Mode test : sans effet réel', 'warning') : ''}
    </div>
    <div class="pos-bar-meta"><span>${open ? 'Caisse ouverte' : 'Caisse fermée'}${who ? ` · ${who}` : ''}</span><span>${when}</span></div>
    <nav class="pos-bar-nav" aria-label="Caisse">
      ${
        sub
          ? html`<a class="pos-bar-btn" href="#/caisse">${icon('undo', 14)} Retour à la vente</a>`
          : html`<a class="pos-bar-btn" href="#/caisse/historique">${icon('clipboard', 14)} Historique</a
              ><a class="pos-bar-btn" href="#/caisse/stats">${icon('chart', 14)} Statistiques</a
              ><a class="pos-bar-btn" href="#/caisse/inventaire">${icon('scanFrame', 14)} Inventaire</a
              ><a class="pos-bar-btn" href="#/caisse/etiquettes">${icon('printer', 14)} Étiquettes</a
              ><button type="button" class="pos-bar-btn" data-action="pos-display-open">${icon('monitor', 14)} Écran client</button
              >${open ? html`<a class="pos-bar-btn" href="#/caisse/cloture">${icon('lock', 14)} Clôture</a>` : ''}`
      }
      <a class="pos-bar-btn pos-bar-quit" href="#/accueil">${icon('exitDoor', 14)} Quitter la caisse</a>
    </nav>
    ${offlineBar()}
  </header>`;
}

function chooseRegister() {
  const regs = (ws.pos.registers || []).filter((r) => r.active);
  return html`<div class="card">
    <h2>Quelle caisse sur ce poste ?</h2>
    ${
      regs.length
        ? html`<p class="text-muted">Choisissez la caisse (et son terminal de paiement) utilisée sur cet ordinateur ou cette tablette.</p>
            <div class="pos-choices">
              ${regs.map((r) => html`<button type="button" class="btn btn-secondary pos-big" data-action="pos-use-register" data-id="${r.id}">${r.name}${r.mode === 'test' ? ' (test)' : ''}</button>`)}
            </div>`
        : html`<p class="text-muted" style="margin:0">
            Aucune caisse n’est encore créée.
            ${isPosManager() ? html`Créez-la dans <a href="#/parametres/caisse">Paramètres › Caisse</a>.` : 'Le dirigeant la crée dans Paramètres › Caisse.'}
          </p>`
    }
  </div>`;
}

function openForm(reg) {
  return html`<form class="card" data-form="pos-open" style="display:flex;flex-direction:column;gap:12px;max-width:520px">
    <h2>Ouvrir la caisse « ${reg.name} »</h2>
    <p class="text-muted" style="margin:0">
      Comptez le fonds de caisse (les espèces présentes au départ) : il sert au calcul des espèces attendues à la clôture.
    </p>
    ${field('Fonds de caisse (€)', html`<input class="input" name="float" inputmode="decimal" placeholder="Ex. : 150" />`)}
    <div><button class="btn btn-primary pos-big" type="submit">Ouvrir la caisse</button></div>
  </form>`;
}

/** Carte payée chez le prestataire mais vente non enregistrée (coupure) : à finaliser sans réencaisser. */
function pendingFinalizations(reg) {
  // Une carte déjà comptée dans le paiement en plusieurs fois en cours n'est pas « à finaliser ».
  const counted = new Set((posState().cart.payments || []).map((p) => p.attemptId).filter(Boolean));
  // Tentative sans montant (ticket à 0,00 €) : rien n'a été débité, rien à finaliser.
  const todo = (posState().attempts || []).filter(
    (a) => a.registerId === reg.id && a.status === 'succeeded' && a.amount > 0 && !a.saleId && !counted.has(a.id),
  );
  if (!todo.length) return '';
  return html`<div class="notice-gold" role="alert" style="margin-bottom:14px">
    <strong>Paiement par carte confirmé, vente non enregistrée</strong> (coupure pendant l’encaissement). Finalisez-la : la carte ne sera pas débitée une
    seconde fois.
    ${todo.map((a) => html` <button type="button" class="btn btn-gold btn-sm" data-action="pos-finalize-attempt" data-id="${a.id}">Finaliser la vente de ${eur(a.amount)}</button>`)}
  </div>`;
}

function scanPanel() {
  const st = posState();
  const locked = cartLocked();
  const results = st.query ? searchCatalog(st.query) : [];
  return html`<form class="pos-scan" data-form="pos-scan" autocomplete="off">
    <label for="pos-scan-input" class="pos-scan-label">Scanner ou rechercher un article</label>
    <div class="pos-scan-row">
      <span class="pos-scan-icon" aria-hidden="true">${icon('scanFrame', 22)}</span>
      <input
        class="input pos-scan-input"
        id="pos-scan-input"
        name="code"
        placeholder="Code-barres (douchette) ou nom de l’article, puis Entrée"
        value="${st.query || ''}"
        ${locked ? raw('disabled') : ''}
        data-pos-scan
      />
      <button class="btn btn-primary" type="submit" ${locked ? raw('disabled') : ''}>Ajouter</button>
    </div>
    ${st.unknown ? unknownCode(st.unknown) : ''}
    ${
      results.length
        ? html`<ul class="pos-results" aria-label="Articles trouvés">
            ${results.map(
              (i) =>
                html`<li>
                  <button type="button" class="pos-result" data-action="${st.unknown && isPosManager() ? 'pos-link-barcode' : 'pos-add'}" data-id="${i.id}">
                    <span>${i.label}${i.barcode ? html` <span class="text-muted mono">${i.barcode}</span>` : ''}</span
                    ><strong>${eur(unitTtcOf(i, franchise()))}</strong>
                  </button>
                </li>`,
            )}
          </ul>`
        : st.query && !st.unknown
          ? html`<p class="text-muted" style="margin:8px 0 0">Aucun article ne correspond à « ${st.query} ».</p>`
          : ''
    }
  </form>`;
}

function unknownCode(code) {
  return html`<div class="pos-unknown" role="alert">
    <strong>Code inconnu : <span class="mono">${code}</span></strong>
    <p style="margin:4px 0">
      ${isPosManager() ? 'Tapez le nom de l’article ci-dessus, puis choisissez-le pour lui associer ce code : il sera ajouté au panier.' : 'Recherchez l’article par son nom ; le responsable pourra lui associer ce code.'}
    </p>
    <button type="button" class="btn-link" data-action="pos-unknown-clear">Fermer</button>
  </div>`;
}

const franchise = () => ({ franchise: ws.company.vatRegime === 'franchise' });

export function searchCatalog(query) {
  const q = String(query || '')
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  if (!q) return [];
  const norm = (s) =>
    String(s || '')
      .toLocaleLowerCase('fr')
      .normalize('NFD')
      .replace(/\p{M}/gu, '');
  return (ws.company.catalog || []).filter((i) => norm(i.label).includes(q) || (i.barcode || '').startsWith(query.trim())).slice(0, 12);
}

// Couleur stable par article (comme les touches de couleur des caisses) : même article, même couleur.
const tint = (label) => [...String(label)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 8, 7);
/**
 * Onglets : Favoris, puis les catégories choisies dans les fiches articles (« Papeterie »…), puis Tous.
 * Sans catégorie dans le catalogue : Produits et Services à la place.
 */
function filters(cat) {
  const cats = catalogCategories(cat);
  const middle = cats.length
    ? cats.map((c) => [`cat:${c}`, c, (i) => Boolean(i.category) && categoryKey(i.category) === categoryKey(c)])
    : [
        ['biens', 'Produits', (i) => i.nature === 'biens'],
        ['services', 'Services', (i) => i.nature !== 'biens'],
      ];
  return [['favoris', 'Favoris', (i) => i.favorite], ...middle, ['tous', 'Tous', () => true]];
}

function favorites() {
  const cat = ws.company.catalog || [];
  if (!cat.length)
    return html`<div class="pos-empty-cat">
      <p style="margin:0">Le catalogue est vide : ajoutez vos articles dans <a href="#/parametres/catalogue">Paramètres › Prestations et articles</a>.</p>
    </div>`;
  const st = posState();
  const tabs = filters(cat).filter(([key, , keep]) => key === 'tous' || cat.some(keep));
  const current = tabs.find(([key]) => key === st.filter) || tabs[0];
  const list = cat.filter(current[2]);
  const locked = cartLocked();
  return html`<div class="pos-catalog">
    <div class="pos-tabs" role="group" aria-label="Catégories d’articles">
      ${tabs.map(
        ([key, label, keep]) =>
          html`<button
            type="button"
            class="pos-tab ${key === current[0] ? 'is-active' : ''}"
            data-action="pos-filter"
            data-value="${key}"
            aria-pressed="${key === current[0] ? 'true' : 'false'}"
          >
            ${key === 'favoris' ? icon('starFilled', 14) : ''}${label}<span class="pos-tab-count">${cat.filter(keep).length}</span>
          </button>`,
      )}
    </div>
    <div class="pos-tiles">
      ${list.map(
        (i) =>
          html`<button type="button" class="pos-tile pos-c${tint(i.label)}" data-action="pos-add" data-id="${i.id}" ${locked ? raw('disabled') : ''}>
            <span class="pos-tile-pic" aria-hidden="true">${raw(POS_ICONS[posIconName(i.label, i.nature)])}</span>
            <span class="pos-tile-label">${i.label}</span>
            <span class="pos-tile-price">${eur(unitTtcOf(i, franchise()))}</span>
          </button>`,
      )}
    </div>
  </div>`;
}

function cartPanel(reg) {
  const st = posState();
  const lines = st.cart.lines;
  const totals = cartTotals(lines);
  const locked = cartLocked();
  const manager = isPosManager();
  const parked = parkedCarts();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  // Hors connexion : pas de carte (le terminal exige le réseau) ; sans la migration 0040, aucun encaissement.
  const off = isOffline();
  // Ticket à 0,00 € (remise de 100 %) : aucun paiement possible (core/pos/sale.js, ZERO_TICKET).
  const zero = lines.length > 0 && !(totals.totalTtc > 0);
  const blocked = (off && !offlineReady()) || zero;
  return html`<div class="pos-cart">
    <div class="pos-paper">
      <div class="pos-cart-head">
        <div>
          <h2>Ticket en cours</h2>
          <span class="pos-cart-count">${lines.length ? `${qtyTxt(Math.round(count * 1000) / 1000)} article${count > 1 ? 's' : ''}` : 'Aucun article'}</span>
        </div>
        ${lines.length ? html`<button type="button" class="pos-head-btn" data-action="pos-clear" ${locked ? raw('disabled') : ''}>${icon('close', 14)} Vider</button>` : ''}
      </div>
      ${
        lines.length
          ? html`<ul class="pos-lines">
                ${lines.map(
                  (l, i) =>
                    html`<li class="pos-line ${st.flash === i ? 'pos-flash' : ''}" ${st.flash === i ? raw('aria-live="polite"') : ''}>
                      <div class="pos-line-top">
                        <span class="pos-line-qty" aria-hidden="true">${qtyTxt(l.qty)}</span>
                        <div class="pos-line-main">
                          <span class="pos-line-label">${l.label}</span>
                          <span class="text-muted pos-line-unit"
                            >${eur(l.unitTtc)} × ${qtyTxt(l.qty)}${l.discountBp ? ` − ${pctTxt(l.discountBp)}` : ''} · TVA ${pctTxt(l.vatRateBp)}</span
                          >
                        </div>
                        <strong class="pos-line-total">${eur(lineTtc(l))}</strong>
                      </div>
                      <div class="pos-line-ctrl">
                        <button
                          type="button"
                          class="btn btn-secondary pos-step"
                          data-action="pos-qty-step"
                          data-index="${i}"
                          data-value="-1"
                          aria-label="Diminuer la quantité de ${l.label}"
                          ${locked ? raw('disabled') : ''}
                        >
                          −
                        </button>
                        <input
                          class="input pos-qty"
                          data-pos-qty="${i}"
                          value="${qtyTxt(l.qty)}"
                          inputmode="decimal"
                          aria-label="Quantité de ${l.label}"
                          ${locked ? raw('disabled') : ''}
                        />
                        <button
                          type="button"
                          class="btn btn-secondary pos-step"
                          data-action="pos-qty-step"
                          data-index="${i}"
                          data-value="1"
                          aria-label="Augmenter la quantité de ${l.label}"
                          ${locked ? raw('disabled') : ''}
                        >
                          +
                        </button>
                        ${manager ? html`<input class="input pos-disc" data-pos-discount="${i}" value="${l.discountBp ? String(l.discountBp / 100).replace('.', ',') : ''}" placeholder="Remise %" inputmode="decimal" aria-label="Remise sur ${l.label} (%)" ${locked ? raw('disabled') : ''} />` : ''}
                        <button
                          type="button"
                          class="btn-icon pos-line-remove"
                          data-action="pos-remove"
                          data-index="${i}"
                          aria-label="Retirer ${l.label} du panier"
                          ${locked ? raw('disabled') : ''}
                        >
                          ${icon('close', 16)}
                        </button>
                      </div>
                    </li>`,
                )}
              </ul>
              <dl class="pos-vat">
                ${totals.byRate.map(
                  (r) =>
                    html`<div>
                      <dt>TVA ${pctTxt(r.rateBp)} sur ${eur(r.ht)} HT</dt>
                      <dd>${eur(r.vat)}</dd>
                    </div>`,
                )}
              </dl>`
          : html`<div class="pos-cart-empty">
              <span class="pos-cart-empty-icon" aria-hidden="true">${icon('scanFrame', 34)}</span>
              <p>Scannez un article ou touchez une tuile à gauche.</p>
            </div>`
      }
    </div>
    <div class="pos-cart-foot">
      ${loyaltyPanel()}
      <div class="pos-total" aria-live="polite"><span>Total TTC</span><strong>${eur(totals.totalTtc)}</strong></div>
      ${paidSoFar(totals.totalTtc)}
      <div class="pos-pay pos-pay-main">
        <button
          type="button"
          class="btn btn-primary pos-big pos-pay-card"
          data-action="pos-card"
          ${!lines.length || locked || !reg.readerId || off || zero ? raw('disabled') : ''}
        >
          ${icon('card', 20)} Carte
        </button>
        <button type="button" class="btn pos-big pos-pay-cash" data-action="pos-cash" ${!lines.length || locked || blocked ? raw('disabled') : ''}>
          ${icon('coin', 20)} Espèces
        </button>
      </div>
      <button type="button" class="btn btn-secondary pos-pay-other" data-action="pos-split" ${!lines.length || st.card || blocked ? raw('disabled') : ''}>
        ${st.cart.payments?.length ? 'Continuer le paiement' : 'Autre paiement (chèque, titre-restaurant, plusieurs moyens)'}
      </button>
      ${
        zero
          ? html`<p class="form-hint pos-zero-hint" role="status">${ZERO_TICKET}</p>`
          : blocked
            ? html`<p class="form-hint pos-offline-hint">${OFFLINE_SERVER_UPDATE}</p>`
            : off
              ? html`<p class="form-hint pos-offline-hint">
                  Hors connexion : paiement par carte indisponible (le terminal exige internet). Espèces, chèque et titre-restaurant restent possibles ; le
                  ticket est provisoire jusqu’à l’envoi.
                </p>`
              : !reg.readerId
                ? html`<p class="form-hint">Aucun terminal associé à cette caisse : paiement carte indisponible (Paramètres › Caisse).</p>`
                : ''
      }
      <div class="pos-park">
        <button type="button" class="pos-park-btn" data-action="pos-park" ${!lines.length || locked ? raw('disabled') : ''}>
          ${icon('pause', 14)} Mettre en attente
        </button>
        ${parked.map(
          (p) =>
            html`<button type="button" class="btn btn-secondary btn-sm" data-action="pos-unpark" data-id="${p.id}" ${locked ? raw('disabled') : ''}>
              Reprendre ${p.label} (${eur(cartTotals(p.lines).totalTtc)})
            </button>`,
        )}
      </div>
    </div>
  </div>`;
}

function cashDialog() {
  const st = posState();
  const total = cartTotals(st.cart.lines).totalTtc;
  const given = st.cash.given;
  const check = cashStatus(given, total);
  const ok = check.ok;
  return html`<div class="pos-modal" role="dialog" aria-modal="true" aria-labelledby="pos-cash-title">
    <form class="card pos-modal-card" data-form="pos-cash">
      <h2 id="pos-cash-title">Paiement en espèces : ${eur(total)}</h2>
      ${field('Somme remise par le client (€)', html`<input class="input pos-big-input" name="given" id="pos-given" inputmode="decimal" value="${st.cash.text || ''}" data-pos-given autofocus />`)}
      <div class="pos-quick">
        ${[total, ...[500, 1000, 2000, 5000, 10000, 20000].map((u) => Math.ceil(total / u) * u)]
          .filter((v, i, a) => (i === 0 || v > total) && a.indexOf(v) === i)
          .slice(0, 4)
          .map((v) => html`<button type="button" class="btn btn-secondary" data-action="pos-cash-quick" data-value="${v}">${eur(v)}</button>`)}
      </div>
      <div class="pos-keypad" role="group" aria-label="Pavé numérique">
        ${['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'back'].map(
          (k) =>
            html`<button
              type="button"
              class="pos-key ${k === 'back' ? 'pos-key-back' : ''}"
              data-action="pos-cash-key"
              data-value="${k}"
              ${k === 'back' ? raw('aria-label="Effacer le dernier chiffre"') : ''}
            >
              ${k === 'back' ? '⌫' : k}
            </button>`,
        )}
      </div>
      <p class="pos-change" aria-live="polite">
        ${ok ? html`Monnaie à rendre : <strong>${eur(check.change)}</strong>` : check.missing ? html`<span class="text-danger">Somme insuffisante : il manque ${eur(check.missing)}</span>` : check.tooHigh ? html`<span class="text-danger">Somme anormalement élevée : vérifiez le montant saisi.</span>` : ''}
      </p>
      <div class="pos-pay">
        <button class="btn btn-primary pos-big" type="submit" ${ok ? '' : raw('disabled')}>Valider le paiement</button>
        <button type="button" class="btn btn-secondary" data-action="pos-cash-cancel">Annuler</button>
      </div>
    </form>
  </div>`;
}

const CARD_TEXT = {
  starting: ['Envoi du montant au terminal…', 'info'],
  pending: ['Le terminal attend le client : carte présentée, insérée ou code saisi.', 'info'],
  succeeded: ['Paiement confirmé par Stripe. Enregistrement de la vente…', 'success'],
  failed: ['Paiement refusé ou interrompu.', 'danger'],
  canceled: ['Paiement annulé.', 'muted'],
  unknown: ['Résultat à vérifier : ne relancez pas de paiement avant la vérification.', 'warning'],
};

function cardDialog(reg) {
  const c = posState().card;
  const [text, kind] = CARD_TEXT[c.status] || CARD_TEXT.pending;
  const final = ['failed', 'canceled'].includes(c.status);
  return html`<div class="pos-modal" role="dialog" aria-modal="true" aria-labelledby="pos-card-title">
    <div class="card pos-modal-card">
      <h2 id="pos-card-title">Paiement par carte : ${eur(c.amount)}</h2>
      <p class="pos-card-status pos-card-${kind}" role="status" aria-live="polite">${text}</p>
      ${c.error ? html`<p class="text-muted" style="margin:0">${c.error}</p>` : ''}
      <div class="pos-pay">
        ${c.status === 'pending' || c.status === 'starting' ? html`<button type="button" class="btn btn-secondary" data-action="pos-card-cancel">Annuler au terminal</button>` : ''}
        ${c.status === 'unknown' ? html`<button type="button" class="btn btn-primary" data-action="pos-card-check">Vérifier auprès de Stripe</button>` : ''}
        ${final ? html`<button type="button" class="btn btn-primary" data-action="pos-card">Réessayer</button><button type="button" class="btn btn-secondary" data-action="pos-card-close">Fermer</button>` : ''}
      </div>
      ${
        (reg.mode === 'test' || reg.demo) && c.status === 'pending'
          ? html`<div class="pos-test-tools">
              <span class="text-muted">${reg.demo ? 'Démonstration (terminal simulé)' : 'Mode test'} :</span>
              <button type="button" class="btn btn-secondary btn-sm" data-action="pos-card-simulate">Simuler une carte acceptée</button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="pos-card-simulate" data-value="declined">Simuler une carte refusée</button>
            </div>`
          : ''
      }
    </div>
  </div>`;
}
