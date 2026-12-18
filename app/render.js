/**
 * Rendu général : choix de l’écran, cadre de l’application, recherche globale, repères d’accessibilité.
 */

import { autoBackup } from './backup-folder.js?v=6eebe11';
import { html, raw } from './html.js?v=6eebe11';
import { ICONS } from './icons.js?v=6eebe11';
import { featureBySlug, featureSlug, features, loadFeatures, viewFeature, viewLanding } from './site/landing.js?v=6eebe11';
import { cloudState, eur, frDate, ui, ws } from './state.js?v=6eebe11';
import { getTheme } from './store.js?v=6eebe11';
import { syncStatusHtml } from './sync-ui.js?v=6eebe11';
import { LOGO, badge, brand } from './ui/common.js?v=6eebe11';
import { viewAuth, viewMfa, viewSessionError, viewStructurePicker } from './views/auth.js?v=6eebe11';
import { viewBank } from './views/bank.js?v=6eebe11';
import { viewClosing } from './views/closing.js?v=6eebe11';
import { viewCompta } from './views/compta.js?v=6eebe11';
import { viewExpenses } from './views/expenses.js?v=6eebe11';
import { viewHome } from './views/home.js?v=6eebe11';
import { viewUrssaf } from './views/micro.js?v=6eebe11';
import { viewOnboarding } from './views/onboarding.js?v=6eebe11';
import { runRecurring, viewSales } from './views/sales.js?v=6eebe11';
import { viewSettings } from './views/settings.js?v=6eebe11';
import { viewClients } from './views/clients.js?v=6eebe11';
import { viewPilotage } from './views/pilotage.js?v=6eebe11';
import { viewCaisse } from './views/caisse.js?v=6eebe11';
import { focusScan } from './actions/caisse.js?v=6eebe11';
import { viewVat } from './views/vat.js?v=6eebe11';
import { viewEcheancier } from './views/echeancier.js?v=6eebe11';
import { bandeauEcheances } from './views/echeancier-widgets.js?v=6eebe11';

// ------------------------------------------------------------------ rendu général

export const $ = (id) => document.getElementById(id);

export function show(rootId) {
  if (rootId !== 'app-shell') document.body.classList.remove('pos-fullscreen');
  $('landing-root').style.display = rootId === 'landing-root' ? 'block' : 'none';
  $('login-root').style.display = rootId === 'login-root' ? 'flex' : 'none';
  $('app-shell').style.display = rootId === 'app-shell' ? 'flex' : 'none';
}

/**
 * Écrans du cadre de connexion (connexion, double authentification, choix ou création d'entreprise) :
 * titre de l'onglet mis à jour ; focus sur le contrôle demandé (ui.focusTarget), sinon, à chaque
 * changement d'écran, sur le premier champ (ou le titre), pour les utilisateurs du clavier et des lecteurs d'écran.
 */
function showLogin(view, key) {
  show('login-root');
  const root = $('login-root');
  root.innerHTML = view.s;
  const h1 = root.querySelector('h1');
  document.title = h1 ? `${h1.textContent.trim()} · Nexus Gestion` : LANDING_TITLE;
  const target = ui.focusTarget;
  ui.focusTarget = null;
  let el = target ? root.querySelector(target) : null;
  if (!el && ui.lastLoginScreen !== key) {
    const fields = [...root.querySelectorAll('[autofocus], input:not([type="hidden"]):not([type="radio"]), input[type="radio"]:checked, select, textarea')];
    el = fields.find((f) => !f.disabled) || h1;
    if (el === h1 && h1) h1.tabIndex = -1;
  }
  ui.lastLoginScreen = key;
  el?.focus({ preventScroll: el === h1 });
}

export function render() {
  if (ui.booting) {
    show('login-root');
    $('login-root').innerHTML = html`<div class="login-card">
      <div class="login-logo">${brand}</div>
      <p class="text-muted" role="status">${ui.bootMessage || 'Chargement…'}</p>
      ${ui.bootMessage ? html`<button type="button" class="btn btn-secondary" data-action="demo">Voir la démonstration en attendant</button>` : ''}
    </div>`.s;
    ui.lastLoginScreen = 'booting';
    return;
  }
  if (ui.auth.view === 'new-password' && cloudState.session) return showLogin(viewAuth(), 'auth:new-password');
  if (ws && (ui.demo || cloudState.session) && !ui.mfa && !ui.sessionError) {
    ui.screen = 'app';
    ui.lastLoginScreen = null;
    show('app-shell');
    return renderApp();
  }
  if (cloudState.session) {
    // Compte impossible à ouvrir : l'erreur et « Réessayer », jamais l'assistant (doublon d'entreprise).
    if (ui.sessionError) return showLogin(viewSessionError(), 'session-error');
    if (ui.mfa) return showLogin(viewMfa(), `mfa:${ui.mfa.step}`);
    if (ui.picking) return showLogin(viewStructurePicker(), 'picker');
    return showLogin(viewOnboarding(), `onboarding:${ui.ob.step}`);
  }
  if (ui.screen === 'login') return showLogin(viewAuth(), `auth:${ui.auth.view}`);
  ui.lastLoginScreen = null;
  if (!features) {
    loadFeatures().then(() => render());
    return;
  }
  show('landing-root');
  const slug = featureSlug();
  document.title = slug ? `${featureBySlug(slug).title} · Nexus Gestion` : LANDING_TITLE;
  $('landing-root').innerHTML = (slug ? viewFeature(slug) : viewLanding()).s;
}

export const LANDING_TITLE = document.title;

// ------------------------------------------------------------------ application (cadre Nexus RH)

export const routes = {
  accueil: viewHome,
  ventes: viewSales,
  depenses: viewExpenses,
  banque: viewBank,
  tva: viewVat,
  urssaf: viewUrssaf,
  compta: viewCompta,
  cloture: viewClosing,
  parametres: viewSettings,
  clients: viewClients,
  pilotage: viewPilotage,
  echeancier: viewEcheancier,
  caisse: viewCaisse,
};

export function route() {
  const [name = 'accueil', arg] = location.hash.replace(/^#\/?/, '').split('/');
  // Caisse ouverte hors connexion sur la copie de l'appareil : seules les pages de la caisse.
  if (ui.posOfflineBoot && name !== 'caisse') return { name: 'caisse', arg: undefined };
  return { name: routes[name] ? name : 'accueil', arg };
}

export const isMicro = () => ws.company.taxRegime?.startsWith('micro');

export function navItems() {
  const items = [
    { key: 'accueil', label: 'Accueil', icon: 'home' },
    // Factures : onglet Factures explicitement (après le menu « Devis », #/ventes rouvrirait les devis).
    { key: 'ventes', label: 'Factures', icon: 'receipt', href: '#/ventes/factures' },
    // Devis : entrée à part dans le menu (même écran que les factures, onglet « Devis »).
    { key: 'devis', label: 'Devis', icon: 'document', href: '#/ventes/devis' },
    // Module Caisse (ventes au comptoir), activé dans Paramètres › Caisse.
    ...(ws.company.posEnabled ? [{ key: 'caisse', label: 'Caisse', icon: 'coin' }] : []),
    { key: 'clients', label: 'Clients', icon: 'people' },
    { key: 'depenses', label: 'Dépenses', icon: 'paperclip' },
    { key: 'banque', label: 'Banque', icon: 'card' },
    ...(isMicro() ? [{ key: 'urssaf', label: 'URSSAF et seuils', icon: 'scale' }] : []),
    // Micro-entrepreneur qui facture la TVA : il la déclare aussi.
    ...(!isMicro() || ws.company.vatRegime !== 'franchise' ? [{ key: 'tva', label: 'TVA', icon: 'percent' }] : []),
    { key: 'pilotage', label: 'Pilotage', icon: 'trendingUp' },
    { key: 'echeancier', label: 'Échéancier', icon: 'calendar' },
  ];
  if (ui.mode === 'avance' && !isMicro())
    items.push({ section: 'Expert' }, { key: 'compta', label: 'Comptabilité', icon: 'chart' }, { key: 'cloture', label: 'Clôture', icon: 'lock' });
  // Mode standard : la clôture reste accessible, en langage courant.
  else if (!isMicro()) items.push({ key: 'cloture', label: 'Préparer ma clôture', icon: 'lock' });
  return items;
}

/**
 * Téléphone : barre du bas avec les écrans de tous les jours (accueil, factures, caisse ou clients, dépenses)
 * et « Menu », qui ouvre le menu complet en feuille. Les raccourcis suivent le menu (module Caisse activé ou non).
 */
function mobileTabbar(name, arg) {
  const items = navItems().filter((i) => i.key);
  const pick = ['accueil', 'ventes', ws.company.posEnabled ? 'caisse' : 'clients', 'depenses'].map((k) => items.find((i) => i.key === k)).filter(Boolean);
  const short = { accueil: 'Accueil', ventes: 'Factures', caisse: 'Caisse', clients: 'Clients', depenses: 'Dépenses' };
  return html`${pick.map(
      (i) =>
        html`<button
          type="button"
          class="mobile-tab ${navActive(i, name, arg) ? 'active' : ''}"
          data-href="${i.href || `#/${i.key}`}"
          aria-label="${i.label}"
          ${navActive(i, name, arg) ? raw('aria-current="page"') : ''}
        >
          <span class="mobile-tab-icone">${raw(ICONS[i.icon])}</span><span class="mobile-tab-libelle">${short[i.key]}</span>
        </button>`,
    )}<button type="button" class="mobile-tab" data-action="toggle-nav" aria-label="Menu complet" aria-expanded="false">
      <span class="mobile-tab-icone">${raw(ICONS.menu)}</span><span class="mobile-tab-libelle">Menu</span>
    </button>`;
}

/** Entrée du menu en cours : « Devis » et « Factures » partagent l'écran des ventes (onglet Devis ou non). */
function navActive(item, name, arg) {
  if (name !== 'ventes') return name === item.key;
  // Le menu est dessiné avant l'écran : l'onglet demandé dans l'adresse (#/ventes/devis) prime.
  // Une pièce ouverte (#/ventes/<id>, création ou modification) : son type décide (un devis allume « Devis »).
  const created = {
    nouvelle: 'factures',
    'nouvel-acompte': 'factures',
    'nouveau-devis': 'devis',
    'nouveau-bon-commande': 'commandes',
    'nouveau-bon-livraison': 'commandes',
  };
  const id = arg?.startsWith('modifier-') ? arg.slice(9) : arg;
  const doc = id && !created[id] ? ws.book.invoices.find((i) => i.id === id) : null;
  const tab = ['factures', 'devis', 'commandes'].includes(arg) ? arg : created[arg] || (doc ? (doc.type === 'quote' ? 'devis' : 'factures') : ui.salesTab);
  if (item.key === 'devis') return tab === 'devis';
  return item.key === 'ventes' && tab !== 'devis';
}

/** Rôle affiché dans le menu du compte (rôle réel dans l'entreprise ouverte). */
const ROLE_LABELS = { dirigeant: 'Dirigeant', expert: 'Expert-comptable', collaborateur: 'Collaborateur' };

export function initials(name) {
  return (name || 'N')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function renderApp() {
  runRecurring();
  const { name, arg } = route();
  const shell = $('app-shell');
  // Caisse : page à part, en plein écran (sans menu ni barre du haut), comme un terminal de magasin.
  document.body.classList.toggle('pos-fullscreen', name === 'caisse');
  if (!shell.dataset.ready) {
    shell.innerHTML = html` <a class="skip-link" href="#view-root">Aller au contenu</a>
      <aside id="sidebar">
        <div class="sidebar-logo">
          ${LOGO}<span class="logo-text">Nexus <span class="brand-suffix">Gestion</span></span>
        </div>
        <div id="nav-backdrop" class="nav-backdrop" data-action="close-nav" hidden></div>
        <nav id="sidebar-nav" aria-label="Menu principal"></nav>
        <div id="sidebar-nav-pinned"></div>
      </aside>
      <div id="main-column">
        <header id="topbar">
          <button type="button" class="topbar-brand" data-href="#/accueil" aria-label="Accueil Nexus Gestion">${LOGO}</button>
          <button type="button" id="btn-mobile-nav-toggle" class="mobile-nav-toggle" data-action="toggle-nav" aria-label="Menu" aria-expanded="false">
            ${raw(ICONS.menu)}
          </button>
          <div class="topbar-search">
            <input
              type="text"
              id="global-search-input"
              class="input"
              placeholder="Rechercher une facture, un client, une dépense... (Ctrl+K)"
              autocomplete="off"
              role="combobox"
              aria-label="Rechercher une facture, un client, une dépense"
              aria-autocomplete="list"
              aria-expanded="false"
              aria-controls="global-search-results"
            />
            <div id="global-search-results" class="search-results" role="listbox" aria-label="Résultats de recherche"></div>
          </div>
          <div class="topbar-user">
            <button class="btn-icon" data-action="guide-help" title="Aide sur cet écran" aria-label="Aide sur cet écran (guide)">
              ${raw(ICONS.helpCircle)}
            </button>
            <button
              class="btn-icon"
              data-action="reload"
              title="Mettre à jour (données et application)"
              aria-label="Mettre à jour les données et l’application"
            >
              ${raw(ICONS.refresh)}
            </button>
            <div class="user-menu-wrapper">
              <button
                class="avatar avatar-initials"
                id="btn-user-menu"
                data-action="user-menu"
                title="Mon compte"
                aria-haspopup="true"
                aria-expanded="false"
                aria-controls="user-menu-panel"
              ></button>
              <div id="user-menu-panel" class="user-menu-panel"></div>
            </div>
          </div>
        </header>
        <main id="view-root"></main>
      </div>
      <!-- Téléphone uniquement (gestion.css, 860 px) : barre de navigation du bas, comme Nexus RH. -->
      <nav id="mobile-tabbar" class="mobile-tabbar" aria-label="Navigation principale"></nav>`.s;
    shell.dataset.ready = '1';
  }
  $('sidebar-nav').innerHTML = html`${navItems().map((item) =>
    item.section
      ? html`<div class="nav-section-label">${item.section}</div>`
      : html`<button
          class="nav-item ${navActive(item, name, arg) ? 'active' : ''}"
          data-href="${item.href || `#/${item.key}`}"
          ${navActive(item, name, arg) ? raw('aria-current="page"') : ''}
        >
          <span class="nav-icon">${raw(ICONS[item.icon])}</span><span class="nav-label">${item.label}</span>
        </button>`,
  )}`.s;
  $('sidebar-nav').classList.remove('open');
  $('nav-backdrop').hidden = true;
  $('mobile-tabbar').innerHTML = mobileTabbar(name, arg).s;
  $('sidebar-nav-pinned').innerHTML = syncStatusHtml().s;
  $('btn-user-menu').textContent = initials(ws.company.name);
  $('user-menu-panel').innerHTML = html` <div class="user-menu-header">
      <div class="user-menu-name">${ws.company.name}</div>
      ${ui.demo ? badge('Démonstration', 'primary') : ROLE_LABELS[cloudState.role] ? badge(ROLE_LABELS[cloudState.role], 'primary') : ''}
      <span class="text-muted" style="font-size:12px;">${cloudState.session?.user?.email || ''}</span>
    </div>
    <div class="theme-toggle-group" role="group" aria-label="Thème de l'application">
      ${[
        ['system', 'Système'],
        ['light', 'Clair'],
        ['dark', 'Sombre'],
      ].map(
        ([v, l]) =>
          html`<button type="button" class="theme-toggle-btn ${getTheme() === v ? 'active' : ''}" data-action="theme" data-value="${v}">${l}</button>`,
      )}
    </div>
    <div class="user-menu-divider"></div>
    <button type="button" class="user-menu-item" data-action="guide-open">Guide de l’application</button>
    <button type="button" class="user-menu-item" data-href="#/parametres">Paramètres</button>
    ${!ui.demo && ui.structures?.length > 1 ? html`<button type="button" class="user-menu-item" data-action="structure-switch">Changer d’entreprise</button>` : ''}
    <button type="button" class="user-menu-item" data-action="${ui.demo ? 'demo-exit' : 'sign-out'}">
      ${ui.demo ? 'Quitter la démonstration' : 'Se déconnecter'}
    </button>`.s;
  $('view-root').innerHTML = html`${bandeauEcheances(name)}${routes[name](arg)}`.s;
  focusableScrollRegions($('view-root'));
  enhanceKeyboard($('view-root'));
  markInvalidFields($('view-root'));
  announceScreen(`${name}/${arg || ''}`);
  if (name === 'caisse') focusScan();
  // Sauvegarde automatique du jour dans le dossier choisi (Paramètres › Mes données), sans bloquer l'affichage.
  void autoBackup(renderApp);
  // La mise en page (polices, barre latérale) peut encore changer : second passage à l'image suivante.
  requestAnimationFrame(() => focusableScrollRegions($('view-root')));
}

/** Champ du formulaire de facture visé par un problème de conformité (sélecteur), s'il est affiché. */
export function issueTarget(fieldName, d) {
  if (!fieldName) return null;
  if (fieldName.startsWith('client.')) return `[name="${d.clientId === '__new' ? 'newClient' : 'clientEdit'}.${fieldName.slice(7)}"]`;
  if (fieldName === 'issueDate' || fieldName === 'dueDate') return `[name="${fieldName}"]`;
  if (fieldName === 'newClient.type') return '[name="newClient.type"]';
  if (fieldName === 'lines') return '[name="lines.0.label"]';
  // Champs d'une ligne : le prix se saisit dans « priceText ».
  const line = /^lines\.(\d+)\.(label|qty|unitPrice|vatRateBp|discountText)$/.exec(fieldName);
  if (line) return `[name="lines.${line[1]}.${line[2] === 'unitPrice' ? 'priceText' : line[2]}"]`;
  return null;
}

/** Problème du récapitulatif : lien vers le champ à corriger (ou vers les Paramètres pour l'entreprise). */
export function issueLink(issue, d) {
  if (issue.field?.startsWith('company.')) return html`<a href="#/parametres">${issue.message}</a>`;
  const target = issueTarget(issue.field, d);
  return target ? html`<a href="#" data-focus="${target}">${issue.message}</a>` : issue.message;
}

/** Champs signalés en erreur (aria-invalid), reliés au récapitulatif qui explique quoi corriger. */
export function markInvalidFields(root) {
  for (const a of root.querySelectorAll('#invoice-issues a[data-focus]')) {
    const input = root.querySelector(a.dataset.focus);
    if (!input) continue;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), 'invoice-issues'].filter(Boolean).join(' '));
  }
}

/**
 * Titre de l'onglet du navigateur = titre de l'écran ; à chaque changement d'écran (pas à chaque
 * rafraîchissement), le focus va sur ce titre pour que les lecteurs d'écran l'annoncent.
 */
/** Focus rendu à la cible demandée (ui.focusTarget) ou au bouton de la dernière action ; vrai si réussi. */
function refocus() {
  const target = ui.focusTarget;
  const r = ui.refocus;
  ui.focusTarget = null;
  ui.refocus = null;
  let el = target ? $('view-root').querySelector(target) : null;
  if (!el && r?.action) {
    const attrs = Object.entries({ id: r.id, index: r.index, tab: r.tab, value: r.value })
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`)
      .join('');
    el = $('view-root').querySelector(`[data-action="${CSS.escape(r.action)}"]${attrs}`);
  }
  if (!el) return false;
  if (!el.matches('a, button, input, select, textarea, [tabindex]')) el.tabIndex = -1;
  el.focus();
  return true;
}

export function announceScreen(key) {
  const h1 = $('view-root').querySelector('h1');
  if (!h1) return;
  document.title = `${h1.textContent.trim()} · Nexus Gestion`;
  const issues = $('invoice-issues');
  if (issues && ui.draft?.focusIssues) {
    ui.draft.focusIssues = false;
    ui.lastScreen = key;
    issues.focus();
    return;
  }
  // Même écran : on ne déplace le focus que s'il a été perdu (élément remplacé par le rendu).
  const lost = !document.activeElement || document.activeElement === document.body;
  if (ui.lastScreen === key && !lost) return;
  if (ui.lastScreen === key && refocus()) return;
  ui.lastScreen = key;
  h1.tabIndex = -1;
  h1.focus({ preventScroll: true });
}

/** Onglets annoncés comme tels ; lignes de tableau cliquables atteignables au clavier. */
export function enhanceKeyboard(root) {
  for (const list of root.querySelectorAll('.tabs')) {
    list.setAttribute('role', 'tablist');
    for (const tab of list.querySelectorAll('button.tab')) {
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(tab.classList.contains('active')));
    }
  }
  for (const row of root.querySelectorAll('tr[data-href]')) row.tabIndex = 0;
}

/**
 * Tableau plus large que l'écran (téléphone) : la zone qui défile doit être atteignable au clavier
 * et annoncée (WCAG 2.1.1). Appelé après chaque rendu.
 */
export function focusableScrollRegions(root) {
  for (const el of root.querySelectorAll('.table-card, .table-scroll, .tabs, .invoice-sheet')) {
    const s = getComputedStyle(el);
    const scrolls =
      (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(s.overflowX)) || (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(s.overflowY));
    if (!scrolls || el.querySelector('a[href], button, input, select, textarea, [tabindex]')) continue;
    el.tabIndex = 0;
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', el.querySelector('h2, h3, caption')?.textContent.trim() || 'Tableau');
  }
}

// ------------------------------------------------------------------ recherche globale (barre du haut)

export function searchResults(q) {
  const n = q.trim().toLowerCase();
  if (n.length < 2) return [];
  const out = [];
  for (const i of ws.book.invoices) {
    if (`${i.number || ''} ${i.client?.name || ''}`.toLowerCase().includes(n))
      out.push({
        icon: 'receipt',
        label: i.number || 'Brouillon de facture',
        sub: `${i.client?.name || ''} · ${frDate(i.issueDate)}`,
        href: `#/ventes/${i.id}`,
      });
  }
  for (const c of ws.clients) {
    if (`${c.name} ${c.email || ''} ${c.siren || ''}`.toLowerCase().includes(n))
      out.push({ icon: 'people', label: c.name, sub: `Client${c.email ? ` · ${c.email}` : ''}`, href: `#/clients/${c.id}` });
  }
  for (const p of ws.purchases) {
    if (`${p.supplier.name} ${p.number}`.toLowerCase().includes(n))
      out.push({ icon: 'paperclip', label: p.supplier.name, sub: `Dépense ${p.number || ''} · ${eur(p.totalTtc)}`, href: '#/depenses' });
  }
  for (const t of ws.transactions) {
    if (t.label.toLowerCase().includes(n)) out.push({ icon: 'card', label: t.label, sub: `${frDate(t.date)} · ${eur(t.amount)}`, href: '#/banque' });
  }
  return out.slice(0, 12);
}
