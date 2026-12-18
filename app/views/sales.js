/**
 * Écran « Factures » : factures, devis, bons de commande et de livraison, récurrentes. La fiche d'une
 * pièce est dans sales-doc.js, le formulaire dans invoice-form.js.
 */

import { VAT_RATES_BP, computeTotals, isVatExempt, lineHt } from '../../core/invoices.js?v=ea23db2';
import { DELIVERY_STATUS, deliveryStatus, invoiceOf } from '../../core/orders.js?v=ea23db2';
import { FREQUENCIES, nextDate } from '../../core/recurring.js?v=ea23db2';
import { field, html, opt, raw } from '../html.js?v=ea23db2';
import { ICONS } from '../icons.js?v=ea23db2';
import { canValidate, eur, frDate, pct, today, ui, ws } from '../state.js?v=ea23db2';
import { save, toast } from '../store.js?v=ea23db2';
import { badge, salesTabs, viewHeader } from '../ui/common.js?v=ea23db2';
import { SERVER_UPDATE, serverReady } from '../ventes-server.js?v=ea23db2';
import { viewInvoiceForm } from './invoice-form.js?v=ea23db2';
import { viewInvoice } from './sales-doc.js?v=ea23db2';
import { quoteBadge, quoteStatusOf } from './quote-card.js?v=ea23db2';
import { depositCard } from './deposit.js?v=ea23db2';

/** Encadré « plateforme agréée » lu une fois : replié ensuite sur téléphone (choix gardé sur l'appareil). */
export const DEPOSIT_READ_KEY = 'nexus_depot_lu';
const depositRead = () => {
  try {
    return localStorage.getItem(DEPOSIT_READ_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Sur téléphone, l'encadré « plateforme agréée » se replie derrière son titre (bouton) ; « Compris »
 * le replie et le garde replié aux visites suivantes. Sur ordinateur, il reste affiché en entier.
 */
function depositFold(card) {
  if (!card) return '';
  const folded = ui.depositOpen === undefined ? depositRead() : !ui.depositOpen;
  return html`<div class="fold-mobile${folded ? ' is-folded' : ''}">
    <button type="button" class="fold-toggle" data-action="deposit-fold" aria-expanded="${String(!folded)}" aria-controls="deposit-fold-body">
      <span>Plateforme agréée : transmettre vos factures</span><span aria-hidden="true">${folded ? '▸' : '▾'}</span>
    </button>
    <div id="deposit-fold-body" class="fold-body">
      ${card}
      <button type="button" class="btn btn-secondary btn-sm fold-done" data-action="deposit-read">Compris, replier</button>
    </div>
  </div>`;
}
import { viewTime } from './pilotage.js?v=ea23db2';

export { viewInvoice };

// ------------------------------------------------------------------ factures (§3.2, §3.5)

export const STATUS = {
  'a-echoir': ['À échoir', 'info'],
  '0-30': ['En retard', 'warning'],
  '31-60': ['En retard +30 j', 'warning'],
  '+60': ['En retard +60 j', 'danger'],
  payee: ['Payée', 'success'],
};

/** Routes de création : le type de document découle de l'adresse. */
export const NEW_DOC_ROUTES = {
  nouvelle: 'invoice',
  'nouveau-devis': 'quote',
  'nouvel-acompte': 'deposit',
  'nouveau-bon-commande': 'order',
  'nouveau-bon-livraison': 'delivery',
};

export const DOC_TITLES = {
  invoice: 'FACTURE',
  credit: 'AVOIR',
  deposit: "FACTURE D'ACOMPTE",
  quote: 'DEVIS',
  order: 'BON DE COMMANDE',
  delivery: 'BON DE LIVRAISON',
};

export function totalFor(i) {
  return i.status === 'issued' ? i.totals.totalTtc : computeTotals(i, { franchise: isVatExempt(i, ws.company) }).totalTtc;
}

/** Onglet d'une pièce dans la liste. */
const tabOf = (i) => (i.type === 'quote' ? 'devis' : i.type === 'order' || i.type === 'delivery' ? 'commandes' : 'factures');

const EMPTY = {
  devis: ['Aucun devis pour l’instant', 'Un devis accepté se transforme en facture en un clic.', 'nouveau-devis', 'Créer un devis'],
  commandes: [
    'Aucun bon de commande ni de livraison',
    'Enregistrez la commande d’un client, livrez-la en une ou plusieurs fois, puis facturez en un clic.',
    'nouveau-bon-commande',
    'Créer un bon de commande',
  ],
  factures: ['Aucune facture pour l’instant', 'Créez la première en moins de 2 minutes.', 'nouvelle', 'Créer une facture'],
};

/** Onglet « Commandes et livraisons » : explication et création, ou mise à jour du serveur à appliquer. */
function ordersIntro(ordersOk) {
  const year = today().slice(0, 4);
  return html`<div class="card no-print orders-intro" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px">
    <p style="margin:0">
      Bon de commande (reçu du client ou émis) → bon(s) de livraison → facture. Numérotation propre (BC-${year}-0001, BL-${year}-0001), sans écriture comptable
      : seule la facture compte.
    </p>
    ${
      ordersOk
        ? html`<div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary" href="#/ventes/nouveau-bon-commande">Créer un bon de commande</a
            ><a class="btn btn-secondary" href="#/ventes/nouveau-bon-livraison">Bon de livraison seul</a>
          </div>`
        : html`<div class="notice-gold server-update" role="status">${SERVER_UPDATE.orders}</div>`
    }
  </div>`;
}

export function viewSales(arg) {
  // Bons de commande et de livraison : rien ne se crée tant que le serveur n'a pas la migration 0039.
  if (['order', 'delivery'].includes(NEW_DOC_ROUTES[arg]) && !serverReady('orders'))
    return html`<button class="btn-link" data-href="#/ventes">← Retour aux factures</button>${viewHeader('Bons de commande et de livraison')}
      <div class="notice-gold server-update" role="status">${SERVER_UPDATE.orders}</div>`;
  // #/ventes/devis (menu « Devis »), #/ventes/factures, #/ventes/commandes : onglet ouvert directement.
  if (['factures', 'devis', 'commandes'].includes(arg)) {
    ui.salesTab = arg;
    arg = null;
  }
  if (NEW_DOC_ROUTES[arg] || (arg && arg.startsWith('modifier-'))) return viewInvoiceForm(arg);
  if (arg) return viewInvoice(arg);
  if (ui.salesTab === 'recurrentes') return viewRecurring();
  if (ui.salesTab === 'temps') return viewTime();
  const tab = ['devis', 'commandes'].includes(ui.salesTab) ? ui.salesTab : 'factures';
  const quotesTab = tab === 'devis';
  const ordersTab = tab === 'commandes';
  const rec = new Map(ws.receivables(today()).map((r) => [r.invoice.id, r]));
  const buckets = { 'a-echoir': 0, '0-30': 0, '31-60': 0, '+60': 0 };
  for (const r of rec.values()) if (r.outstanding > 0) buckets[r.bucket] += r.outstanding;
  // Devis : filtre par statut (en attente, accepté, refusé, expiré, facturé, brouillons).
  const quoteFilter = quotesTab ? ui.quoteFilter || '' : '';
  const docs = [...ws.book.invoices]
    .reverse()
    .filter((i) => tabOf(i) === tab)
    .filter((i) => !quoteFilter || (quoteFilter === 'draft' ? i.status === 'draft' : i.status === 'issued' && quoteStatusOf(i).key === quoteFilter));
  const ordersOk = serverReady('orders');
  // Bouton principal selon l'onglet : sur « Devis », créer un devis passe en premier.
  const actions = html`${
      quotesTab
        ? html`<a class="btn btn-primary" href="#/ventes/nouveau-devis">Créer un devis</a
          ><a class="btn btn-secondary" href="#/ventes/nouvelle">Créer une facture</a`
        : html`<a class="btn btn-primary" href="#/ventes/nouvelle">Créer une facture</a
          ><a class="btn btn-secondary" href="#/ventes/nouveau-devis">Créer un devis</a`
    }
    ><a class="btn btn-secondary" href="#/ventes/nouvel-acompte">Facture d'acompte</a
    >${ws.book.invoices.some((i) => i.status === 'issued') ? html`<button class="btn btn-secondary" data-action="export-invoices-csv">Exporter (Excel)</button>` : ''}`;
  const statusOf = (i) => {
    if (i.status === 'draft') return badge('Brouillon');
    if (i.type === 'quote') return quoteBadge(i);
    if (i.type === 'order' || i.type === 'delivery') {
      const delivery = i.type === 'order' ? DELIVERY_STATUS[deliveryStatus(ws.book, i)] : { label: 'Livré', tone: 'success' };
      return html`<div class="badge-row">${badge(delivery.label, delivery.tone)}${invoiceOf(ws.book, i) ? badge('Facturé', 'primary') : ''}</div>`;
    }
    if (i.type === 'credit') {
      const due = ws.book.outstanding(i);
      return html`<div class="badge-row">${badge('Avoir', 'primary')}${due < 0 ? badge(`À rembourser : ${eur(-due)}`, 'warning') : ''}</div>`;
    }
    return html`<div class="badge-row">${i.type === 'deposit' ? badge('Acompte', 'primary') : ''}${badge(...STATUS[rec.get(i.id).bucket])}</div>`;
  };
  const empty = EMPTY[tab];
  const head = quotesTab
    ? viewHeader('Devis', 'Vos propositions chiffrées : un devis accepté devient une facture en un clic.', actions)
    : ordersTab
      ? viewHeader('Commandes et livraisons', 'Bons de commande et bons de livraison, transformables en facture.', actions)
      : viewHeader('Factures', 'Ce que mes clients me doivent, et ce qu’ils ont réglé.', actions);
  return html` ${head}
    <div class="kpi-grid" ${tab === 'factures' ? '' : raw('hidden')}>
      ${[
        ['a-echoir', 'À échoir', 'hourglass'],
        ['0-30', 'En retard (0–30 j)', 'bell'],
        ['31-60', 'En retard (31–60 j)', 'warningTriangle'],
        ['+60', 'En retard (+60 j)', 'block'],
      ].map(
        ([k, l, ic]) =>
          html`<div class="kpi-card">
            <div class="kpi-icon">${raw(ICONS[ic])}</div>
            <div class="kpi-value">${eur(buckets[k])}</div>
            <div class="kpi-label">${l}</div>
          </div>`,
      )}
    </div>
    ${salesTabs(tab)} ${tab === 'factures' ? depositFold(depositCard()) : ''} ${ordersTab ? ordersIntro(ordersOk) : ''}
    ${
      quotesTab
        ? html`<div class="quote-filter" style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
            <label for="quote-filter">Statut</label>
            <select class="input" id="quote-filter" data-quote-filter style="max-width:220px">
              ${[
                ['', 'Tous les devis'],
                ['pending', 'En attente'],
                ['accepted', 'Acceptés'],
                ['refused', 'Refusés'],
                ['expired', 'Expirés'],
                ['invoiced', 'Facturés'],
                ['draft', 'Brouillons'],
              ].map(([k, l]) => opt(k, l, quoteFilter === k))}
            </select>
          </div>`
        : ''
    }
    <div class="card table-card">
      ${
        docs.length
          ? html`<div class="table-scroll">
              <table class="table">
                <thead>
                  <tr>
                    <th>N°</th>
                    ${ordersTab ? html`<th>Pièce</th>` : ''}
                    <th>Client</th>
                    <th>Date</th>
                    <th>${quotesTab ? 'Valable jusqu’au' : ordersTab ? 'Livraison' : 'Échéance'}</th>
                    <th class="num">Total TTC</th>
                    ${quotesTab || ordersTab ? '' : html`<th class="num">Reste dû</th>`}
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  ${docs.map((i) => {
                    const total = totalFor(i);
                    const r = rec.get(i.id);
                    return html`<tr class="row-link" data-href="#/ventes/${i.id}">
                      <td class="mono">${i.number || '—'}</td>
                      ${ordersTab ? html`<td>${i.type === 'order' ? 'Bon de commande' : 'Bon de livraison'}</td>` : ''}
                      <td>${i.client?.name || ''}</td>
                      <td>${frDate(i.issueDate)}</td>
                      <td>${frDate(i.dueDate)}</td>
                      <td class="num">${i.type === 'delivery' ? '—' : eur(i.type === 'credit' ? -total : total)}</td>
                      ${quotesTab || ordersTab ? '' : html`<td class="num">${r ? eur(r.outstanding) : ''}</td>`}
                      <td>${statusOf(i)}</td>
                    </tr>`;
                  })}
                </tbody>
              </table>
            </div>`
          : html`<div class="empty-state">
              <div class="empty-icon">${raw(ICONS.receipt)}</div>
              <h3>${quoteFilter ? 'Aucun devis avec ce statut' : empty[0]}</h3>
              <p class="text-muted">${quoteFilter ? 'Choisissez un autre statut, ou « Tous les devis ».' : empty[1]}</p>
              ${(ordersTab && !ordersOk) || quoteFilter ? '' : html`<a class="btn btn-primary" href="#/ventes/${empty[2]}">${empty[3]}</a>`}
            </div>`
      }
    </div>`;
}

/** Onglet « Récurrentes » : modèles de factures produites automatiquement à chaque échéance. */
export function viewRecurring() {
  const f = ui.recurringForm || {};
  const franchise = ws.company.vatRegime === 'franchise';
  const tabs = salesTabs('recurrentes');
  const rows = ws.recurring.map((t) => {
    const ht = t.lines.reduce((s, l) => s + lineHt(l), 0);
    return html`<tr>
      <td>${ws.recurringClient(t)?.name || ''}</td>
      <td>${t.lines[0].label}</td>
      <td class="num">${eur(ht)} HT</td>
      <td>${FREQUENCIES[t.frequency].label}</td>
      <td>
        ${t.active ? frDate(nextDate(t)) : '—'}${t.endDate ? html`<br /><span class="text-muted" style="font-size:12px">jusqu'au ${frDate(t.endDate)}</span>` : ''}
      </td>
      <td>${t.autoIssue ? badge('Émission automatique', 'primary') : badge('Brouillon à valider')}</td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" data-action="recurring-toggle" data-id="${t.id}">${t.active ? 'Suspendre' : 'Reprendre'}</button
          ><button class="btn-link" data-action="recurring-delete" data-id="${t.id}">Supprimer</button>
        </div>
      </td>
    </tr>`;
  });
  return html` ${viewHeader('Factures', 'Abonnements, loyers, suivis mensuels : la facture se prépare toute seule à chaque échéance.')} ${tabs}
    <form class="card" data-form="recurring" style="display:flex;flex-direction:column;gap:14px">
      <h2>Nouvelle facture récurrente</h2>
      ${f.error ? html`<div class="issues-box">${f.error}</div>` : ''}
      <div class="form-grid">
        ${field(
          'Client',
          ws.clients.length
            ? html`<select class="input" name="clientId">
                ${ws.clients.map((c) => opt(c.id, c.name, f.clientId === c.id))}
              </select>`
            : html`<p class="form-hint">Ajoutez d’abord un client (écran Clients).</p>`,
        )}
        ${field('Désignation', html`<input class="input" name="label" value="${f.label || ''}" placeholder="Ex. : Maintenance mensuelle" />`, { hint: 'La période (« octobre 2026 ») est ajoutée automatiquement.' })}
        ${field('Prix HT', html`<input class="input" name="price" inputmode="decimal" placeholder="0,00" value="${f.price || ''}" />`)}
        ${
          franchise
            ? ''
            : field(
                'TVA',
                html`<select class="input" name="vatRateBp">
                  ${VAT_RATES_BP.map((r) => opt(r, pct(r), Number(f.vatRateBp ?? 2000) === r))}
                </select>`,
              )
        }
        ${field(
          'Nature',
          html`<select class="input" name="nature">
            ${opt('services', 'Service', f.nature !== 'biens')}${opt('biens', 'Bien', f.nature === 'biens')}
          </select>`,
        )}
        ${field(
          'Fréquence',
          html`<select class="input" name="frequency">
            ${Object.entries(FREQUENCIES).map(([k, v]) => opt(k, v.label, (f.frequency || 'monthly') === k))}
          </select>`,
        )}
        ${field('Première facture le', html`<input class="input" type="date" name="anchorDate" value="${f.anchorDate || today()}" />`)}
        ${field('Dernière facture au plus tard le (facultatif)', html`<input class="input" type="date" name="endDate" value="${f.endDate || ''}" />`)}
        ${field('Délai de paiement (jours)', html`<input class="input" name="paymentDays" inputmode="numeric" value="${f.paymentDays ?? ws.company.paymentTermsDays ?? 30}" />`)}
      </div>
      <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
        ><input type="checkbox" name="autoIssue" ${f.autoIssue ? raw('checked') : ''} />Émettre automatiquement (sinon la facture est préparée en brouillon et
        apparaît dans « À faire »)</label
      >
      <div><button class="btn btn-primary" type="submit" ${ws.clients.length ? '' : raw('disabled')}>Créer la facture récurrente</button></div>
    </form>
    <div class="card table-card">
      ${
        rows.length
          ? html`<div class="table-scroll">
              <table class="table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Désignation</th>
                    <th class="num">Montant</th>
                    <th>Fréquence</th>
                    <th>Prochaine</th>
                    <th>Mode</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${rows}
                </tbody>
              </table>
            </div>`
          : html`<div class="empty-state">
              <div class="empty-icon">${raw(ICONS.refresh)}</div>
              <h3>Aucune facture récurrente</h3>
            </div>`
      }
    </div>`;
}

/** Prépare les factures récurrentes échues, une fois par jour et par session. */
export function runRecurring() {
  if (ui.recurringRanOn === today() || !ws.recurring.some((t) => t.active)) return;
  ui.recurringRanOn = today();
  const r = ws.generateRecurring(today(), { canIssue: canValidate() });
  const n = r.drafts.length + r.issued.length;
  if (!n) return;
  save();
  setTimeout(
    () =>
      toast(
        r.issued.length
          ? `${r.issued.length} facture(s) récurrente(s) émise(s)${r.drafts.length ? `, ${r.drafts.length} à vérifier` : ''}.`
          : `${r.drafts.length} facture(s) récurrente(s) prête(s) à émettre.`,
      ),
    50,
  );
}
