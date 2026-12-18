/**
 * Écran « home ».
 */

import { html, raw } from '../html.js?v=6eebe11';
import { ICONS } from '../icons.js?v=6eebe11';
import { isMicro } from '../render.js?v=6eebe11';
import { cloudState, eur, today, ui, ws } from '../state.js?v=6eebe11';
import { allocationCard } from './closing.js?v=6eebe11';
import { franchiseBanner } from './micro.js?v=6eebe11';
import { forecastCard } from './forecast.js?v=6eebe11';
import { activityCard } from './stats.js?v=6eebe11';
import { echeancesWidget } from './echeancier-widgets.js?v=6eebe11';

// ------------------------------------------------------------------ accueil

/** Cotisations URSSAF estimées de l'année, sur le chiffre d'affaires encaissé jusqu'à aujourd'hui. */
function microContributions(day) {
  try {
    return ws
      .urssafPeriods(Number(day.slice(0, 4)), day)
      .filter((p) => p.from <= day)
      .reduce((s, p) => s + (p.record?.contributions ?? p.estimate?.total ?? 0), 0);
  } catch {
    return 0; // activité non renseignée : l'écran URSSAF explique quoi compléter
  }
}

export function viewHome() {
  const t = today();
  const d = ws.dashboard(t);
  const todo = ws.todo(t);
  const kpi = (iconName, value, label, href, hero) =>
    html`<a class="kpi-card${hero ? ' kpi-card-hero' : ''}" href="${href}" style="text-decoration:none;color:inherit"
      ><div class="kpi-icon">${raw(ICONS[iconName])}</div>
      <div class="kpi-value">${eur(value)}</div>
      <div class="kpi-label">${label}</div></a
    >`;
  const todoIcon = { cash: 'coin', bank: 'card', late: 'bell', draft: 'pencil', receipt: 'paperclip', vat: 'percent', urssaf: 'scale' };
  return html` <div class="dashboard-hero">
      <div class="dashboard-hero-text">
        <h1>Accueil</h1>
        <p>Voici ce qui demande votre attention aujourd'hui.</p>
      </div>
      <div class="dashboard-hero-actions">
        <a class="btn btn-gold btn-sm" href="#/ventes/nouvelle">Créer une facture</a
        ><a class="btn btn-ghost-light btn-sm" href="#/ventes/nouveau-devis">Créer un devis</a
        ><a class="btn btn-ghost-light btn-sm" href="#/depenses">Ajouter une dépense</a>
      </div>
    </div>
    ${franchiseBanner()} ${setupCard()}
    ${
      ui.backupPaused
        ? html`<div class="notice-gold" role="status" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <span><strong>Sauvegarde automatique en pause</strong> : le navigateur demande de réautoriser l’accès au dossier de sauvegarde.</span>
            <button type="button" class="btn btn-gold btn-sm" data-action="backup-resume">Autoriser et sauvegarder</button>
          </div>`
        : ''
    }
    <div class="kpi-grid">
      ${kpi('coin', d.cash, 'Trésorerie', '#/banque', true)} ${kpi('receipt', d.receivable, 'Ce que mes clients me doivent', '#/ventes/factures')}
      ${kpi('trendingUp', d.revenue, "Chiffre d'affaires de l'exercice", '#/ventes/factures')}
      ${
        // Micro-entrepreneur : pas de résultat comptable (abattement forfaitaire) ; ses cotisations URSSAF estimées.
        isMicro()
          ? kpi('scale', microContributions(t), `Cotisations URSSAF estimées ${t.slice(0, 4)}`, '#/urssaf')
          : kpi('chart', d.result, 'Résultat estimé', ui.mode === 'avance' ? '#/compta' : '#/depenses')
      }
    </div>
    ${echeancesWidget()} ${isMicro() ? '' : allocationCard()}
    <div class="card action-center">
      <h2>À faire</h2>
      ${
        todo.length
          ? html`<div class="action-center-list">
              ${todo.map(
                (i) =>
                  html` <button
                    type="button"
                    class="action-center-item${i.kind === 'cash' ? ' action-center-urgent' : ''}"
                    ${i.action ? html`data-action="${i.action}"` : html`data-href="#/${i.view}${i.id ? `/${i.id}` : i.period ? `/${i.period}` : ''}"`}
                  >
                    <span class="action-center-icon">${raw(ICONS[todoIcon[i.kind] || 'info'])}</span>
                    <span class="action-center-label">${i.text}${i.amount != null ? ` — ${eur(i.amount)}` : ''}</span>
                    <span class="action-center-arrow">→</span>
                  </button>`,
              )}
            </div>`
          : html`<p class="text-muted">Tout est à jour. Rien à faire pour le moment.</p>`
      }
    </div>
    ${activityCard()} ${forecastCard()}`;
}

const SETUP_KEY = () => `nexus-premiers-pas-masques-${cloudState.meta?.structureId || 'local'}`;

/** Premiers pas d'un nouveau dossier : ce qui reste à régler pour facturer et suivre sa trésorerie. */
export function setupSteps() {
  const c = ws.company;
  return [
    { done: Boolean(c.siren && c.address), label: 'Compléter les coordonnées de l’entreprise (SIREN, adresse)', href: '#/parametres' },
    { done: Boolean(c.iban), label: 'Ajouter votre IBAN, pour être payé par virement', href: '#/parametres' },
    { done: Boolean(c.logo), label: 'Ajouter votre logo sur les factures', href: '#/parametres' },
    { done: ws.clients.length > 0, label: 'Créer votre premier client', href: '#/clients' },
    { done: ws.book.invoices.some((i) => i.status === 'issued'), label: 'Émettre votre première facture', href: '#/ventes/nouvelle' },
    { done: ws.transactions.length > 0, label: 'Importer un relevé bancaire', href: '#/banque' },
  ];
}

function setupCard() {
  if (ui.demo) return '';
  const steps = setupSteps();
  const done = steps.filter((s) => s.done).length;
  let hidden = false;
  try {
    hidden = localStorage.getItem(SETUP_KEY()) === '1';
  } catch {
    // Stockage indisponible (navigation privée) : la liste reste affichée.
  }
  if (done === steps.length || hidden) return '';
  return html`<div class="card setup-card" style="margin-bottom:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
      <h2 style="margin:0">Premiers pas · ${done} sur ${steps.length}</h2>
      <button type="button" class="btn-link" data-action="setup-hide">Masquer</button>
    </div>
    <div class="setup-progress" role="progressbar" aria-label="Premiers pas" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${done}">
      <span style="width:${Math.round((done / steps.length) * 100)}%"></span>
    </div>
    <ul class="setup-list">
      ${steps.map(
        (s) =>
          html`<li class="${s.done ? 'is-done' : ''}">
            <span class="setup-check" aria-hidden="true">${s.done ? raw(ICONS.check) : ''}</span>
            ${s.done ? html`<span>${s.label}</span>` : html`<a href="${s.href}">${s.label}</a>`}
            <span class="visually-hidden">${s.done ? ' : fait' : ' : à faire'}</span>
          </li>`,
      )}
    </ul>
  </div>`;
}
