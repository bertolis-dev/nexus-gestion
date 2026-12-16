/**
 * Accueil de la caisse (#/caisse) : ce qu'on voit en cliquant sur « Caisse », avant la vente. Dans
 * l'ordre d'usage : état de la caisse de ce poste et grand bouton (ouvrir avec le fonds de caisse, ou
 * reprendre la vente), alertes à traiter, le jour en un coup d'œil, accès aux écrans de la caisse,
 * derniers tickets. « Vérifier un produit » (ou un scan n'importe où sur la page) ouvre la fiche d'un
 * article (caisse-article.js). L'écran de vente est à #/caisse/vente (caisse.js) ; calculs dans core/pos/home.js.
 */

import { cartTotals } from '../../core/pos/cart.js?v=c32d147';
import { daySummary, posAlerts } from '../../core/pos/home.js?v=c32d147';
import { PAY_SHORT } from '../../core/pos/payments.js?v=c32d147';
import { parisDate } from '../../core/pos/sale.js?v=c32d147';
import { todayParis } from '../../core/dates.js?v=c32d147';
import { field, html } from '../html.js?v=c32d147';
import { cloudState, eur, ui, ws } from '../state.js?v=c32d147';
import { badge, icon } from '../ui/common.js?v=c32d147';
import { cartLocked, cashierName, isPosManager, parkedCarts, posRegister, posState, registers, useRegister } from '../caisse-state.js?v=c32d147';
import { waitingSales } from '../caisse-offline.js?v=c32d147';
import { show } from '../actions/caisse.js?v=c32d147';
import { checkPanel } from './caisse-article.js?v=c32d147';
import { toast } from '../store.js?v=c32d147';

const time = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const frDay = (day) => day.split('-').reverse().join('/');
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function viewCaisseHome() {
  const st = posState();
  if (!ui.demo && st.available === false)
    return html`<div class="card">
      <p style="margin:0">Le module Caisse n’est pas encore activé sur le serveur : la mise à jour de la base (migration 0037) doit être appliquée.</p>
    </div>`;
  const reg = posRegister();
  if (!reg) return chooseRegister();
  const session = ws.currentSession(reg.id);
  const day = todayParis();
  const mode = reg.mode === 'test' ? 'test' : 'live';
  const sum = daySummary({
    sales: [...ws.pos.sales, ...(ws.posPending || [])],
    returns: ws.pos.returns,
    day,
    mode,
    session,
    sessionSum: session ? ws.sessionSummary(session.id) : null,
  });
  const alerts = posAlerts({
    waiting: waitingSales(),
    attempts: st.attempts || [],
    counted: (st.cart.payments || []).map((p) => p.attemptId).filter(Boolean),
    levels: ws.stockLevels(),
    sessions: ws.pos.sessions,
    registers: registers(),
    registerId: reg.id,
    day,
  });
  return html`<div class="pos-home">
    ${hero(reg, session, day)} ${checkPanel()} ${alertsBlock(alerts)} ${dayBlock(sum, mode)} ${tilesBlock(Boolean(session))} ${recentBlock()}
  </div>`;
}

// ------------------------------------------------------------------ état de la caisse et bouton principal

/** Nom de la personne qui a ouvert la caisse (soi-même, membre connu, sinon « un autre utilisateur »). */
function personName(userId) {
  if (ui.demo || userId === 'demo') return 'Démonstration';
  if (userId && userId === cloudState.session?.user?.id) return cashierName();
  return (ui.members || []).find((m) => m.user_id === userId)?.email || 'un autre utilisateur';
}

function hero(reg, session, day) {
  const many = registers().length > 1;
  const opened = session && parisDate(session.openedAt);
  return html`<section class="pos-home-hero" aria-labelledby="pos-home-state">
    <div class="pos-home-state">
      <h2 id="pos-home-state">
        <span class="pos-bar-dot ${session ? 'is-open' : ''}" aria-hidden="true"></span>
        ${session ? 'Caisse ouverte' : 'Caisse fermée'}
      </h2>
      <dl class="pos-home-facts">
        <div>
          <dt>Caisse de ce poste</dt>
          <dd>
            ${reg.name} ${reg.mode === 'test' ? badge('Mode test : sans effet réel', 'warning') : ''}
            ${many ? html`<button type="button" class="btn-link pos-home-switch" data-action="pos-change-register">Changer de caisse</button>` : ''}
          </dd>
        </div>
        ${
          session
            ? html`<div>
                  <dt>Ouverte</dt>
                  <dd>${opened === day ? `aujourd’hui à ${time(session.openedAt)}` : `le ${frDay(opened)} à ${time(session.openedAt)}`}</dd>
                </div>
                <div>
                  <dt>Par</dt>
                  <dd>${personName(session.openedBy)}</dd>
                </div>
                <div>
                  <dt>Fonds de caisse</dt>
                  <dd>${eur(session.openingFloat)}</dd>
                </div>`
            : lastClosing(reg)
        }
      </dl>
    </div>
    <div class="pos-home-go">${session ? resume() : openForm()}</div>
  </section>`;
}

function lastClosing(reg) {
  const last = [...ws.pos.sessions].reverse().find((s) => s.closedAt && s.registerId === reg.id);
  if (!last) return '';
  return html`<div>
    <dt>Dernière clôture</dt>
    <dd>le ${frDay(parisDate(last.closedAt))} à ${time(last.closedAt)}</dd>
  </div>`;
}

/** Caisse ouverte : retour à l'écran de vente, avec le panier en cours et les paniers en attente. */
function resume() {
  const lines = posState().cart.lines;
  const count = Math.round(lines.reduce((n, l) => n + l.qty, 0) * 1000) / 1000;
  const parked = parkedCarts().length;
  return html`<a class="btn btn-primary pos-big pos-home-main" href="#/caisse/vente">${icon('coin', 22)} Reprendre la vente</a> ${
      lines.length
        ? html`<p class="pos-home-note">
            Ticket en cours : ${String(count).replace('.', ',')} article${count > 1 ? 's' : ''} · ${eur(cartTotals(lines).totalTtc)}
          </p>`
        : ''
    }
    ${parked ? html`<p class="pos-home-note">${icon('pause', 14)} ${plural(parked, 'panier')} en attente</p>` : ''}`;
}

/** Caisse fermée : fonds de caisse compté puis ouverture ; la vente s'affiche aussitôt (caisse.js, pos-open). */
export function openForm() {
  return html`<form class="pos-home-open" data-form="pos-open">
    <p class="pos-home-note" style="margin:0">
      Comptez le fonds de caisse (les espèces présentes au départ) : il sert au calcul des espèces attendues à la clôture.
    </p>
    ${field('Fonds de caisse (€)', html`<input class="input pos-big-input" name="float" inputmode="decimal" placeholder="Ex. : 150" />`)}
    <button class="btn btn-primary pos-big pos-home-main" type="submit">${icon('coin', 22)} Ouvrir la caisse</button>
  </form>`;
}

export function chooseRegister() {
  const regs = registers();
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

// ------------------------------------------------------------------ alertes, chiffres du jour

function alertsBlock(alerts) {
  if (!alerts.length) return '';
  return html`<section class="pos-home-block" aria-labelledby="pos-home-alerts">
    <h2 id="pos-home-alerts">À traiter</h2>
    <ul class="pos-home-alerts">
      ${alerts.map(
        (a) =>
          html`<li class="pos-home-alert is-${a.level}" data-alert="${a.id}">
            <span class="pos-home-alert-icon" aria-hidden="true">${icon(a.level === 'info' ? 'info' : 'warningTriangle', 18)}</span>
            <span class="pos-home-alert-text">${a.text}</span>
            ${a.href ? html`<a class="pos-home-alert-link" href="${a.href}">${a.link}</a>` : ''}
          </li>`,
      )}
    </ul>
  </section>`;
}

function dayBlock(sum, mode) {
  const figure = (label, value, hint = '') =>
    html`<div class="pos-home-figure">
      <dt>${label}</dt>
      <dd><strong>${value}</strong>${hint ? html`<span>${hint}</span>` : ''}</dd>
    </div>`;
  return html`<section class="pos-home-block" aria-labelledby="pos-home-day">
    <div class="pos-home-head">
      <h2 id="pos-home-day">Aujourd’hui${mode === 'test' ? ' (ventes de test)' : ''}</h2>
      <a class="pos-home-more" href="#/caisse/stats">${icon('chart', 14)} Statistiques détaillées</a>
    </div>
    <dl class="pos-home-figures">
      ${figure('Chiffre d’affaires TTC', eur(sum.revenueTtc), sum.refundsTtc ? `retours déduits (${eur(sum.refundsTtc)})` : '')}
      ${figure('Tickets', String(sum.tickets), sum.pending ? `dont ${sum.pending} hors connexion` : '')} ${figure('Panier moyen', eur(sum.basket))}
      ${
        sum.expectedCash !== null
          ? figure('Espèces attendues dans le tiroir', eur(sum.expectedCash), `dont ${eur(sum.openingFloat)} de fonds de caisse`)
          : figure('Espèces attendues dans le tiroir', '—', 'caisse fermée')
      }
      ${figure('Retours du jour', String(sum.returns), sum.returns ? eur(sum.refundsTtc) : '')}
    </dl>
  </section>`;
}

// ------------------------------------------------------------------ accès aux écrans, derniers tickets

function tilesBlock(open) {
  const manager = isPosManager();
  const tiles = [
    { href: '#/caisse/vente', icon: 'coin', title: 'Vente', text: open ? 'Scanner et encaisser' : 'Ouvrez d’abord la caisse' },
    { action: 'product-check-start', icon: 'search', title: 'Vérifier un produit', text: 'Scanner pour voir prix, stock et ventes' },
    { href: '#/caisse/historique', icon: 'clipboard', title: 'Historique des tickets', text: 'Tickets, retours et remboursements, factures' },
    {
      href: '#/caisse/cloture',
      icon: 'lock',
      title: 'Clôture de caisse',
      text: !manager ? 'Récapitulatif ; clôture par le responsable' : open ? 'Compter le tiroir et clôturer' : 'Dernières clôtures',
    },
    { href: '#/caisse/stats', icon: 'chart', title: 'Statistiques', text: 'Meilleures ventes, ventes par heure' },
    { href: '#/caisse/inventaire', icon: 'scanFrame', title: 'Inventaire', text: 'Compter le stock à la douchette' },
    { href: '#/caisse/etiquettes', icon: 'printer', title: 'Étiquettes code-barres', text: 'Nom, prix et code-barres à imprimer' },
    { action: 'pos-display-open', icon: 'monitor', title: 'Écran client', text: 'Seconde fenêtre tournée vers le client' },
    ...(manager ? [{ href: '#/parametres/caisse', icon: 'gear', title: 'Paramètres de la caisse', text: 'Caisses, terminal, fidélité' }] : []),
    { action: 'guide-help', icon: 'helpCircle', title: 'Aide', text: 'Guide de la caisse' },
  ];
  const inner = (t) =>
    html`<span class="pos-home-tile-icon" aria-hidden="true">${icon(t.icon, 22)}</span><span class="pos-home-tile-title">${t.title}</span
      ><span class="pos-home-tile-text">${t.text}</span>`;
  return html`<nav class="pos-home-block" aria-labelledby="pos-home-tiles">
    <h2 id="pos-home-tiles">Écrans de la caisse</h2>
    <ul class="pos-home-tiles">
      ${tiles.map(
        (t) =>
          html`<li>
            ${t.href ? html`<a class="pos-home-tile" href="${t.href}">${inner(t)}</a>` : html`<button type="button" class="pos-home-tile" data-action="${t.action}">${inner(t)}</button>`}
          </li>`,
      )}
    </ul>
  </nav>`;
}

function recentBlock() {
  const list = [...ws.pos.sales].sort((a, b) => String(b.localAt || b.at).localeCompare(String(a.localAt || a.at))).slice(0, 5);
  if (!list.length) return '';
  return html`<section class="pos-home-block" aria-labelledby="pos-home-recent">
    <div class="pos-home-head">
      <h2 id="pos-home-recent">Derniers tickets</h2>
      <a class="pos-home-more" href="#/caisse/historique">Tout l’historique</a>
    </div>
    <ul class="pos-home-recent">
      ${list.map((s) => {
        const rets = ws.pos.returns.filter((r) => r.saleId === s.id).length;
        const when = s.date === todayParis() ? time(s.localAt || s.at) : `${frDay(s.date)} ${time(s.localAt || s.at)}`;
        return html`<li>
          <a class="pos-home-ticket" href="#/caisse/ticket-${s.id}">
            <span class="mono">${s.number}</span>
            <span class="pos-home-ticket-meta">${when} · ${s.payments.map((p) => PAY_SHORT[p.method] || p.method).join(' + ')}</span>
            <strong>${eur(s.totals.totalTtc)}</strong>
          </a>
          ${s.mode === 'test' ? badge('Test', 'warning') : ''}${rets ? badge(plural(rets, 'retour'), 'info') : ''}
        </li>`;
      })}
    </ul>
  </section>`;
}

// ------------------------------------------------------------------ actions

export const actionsTable = {
  /** Autre caisse sur ce poste (plusieurs caisses) : retour au choix, sauf pendant un paiement. */
  'pos-change-register': async () => {
    if (cartLocked()) return toast('Paiement en cours : terminez-le avant de changer de caisse.', true);
    useRegister(null);
    show();
  },
};
