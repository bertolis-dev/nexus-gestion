/**
 * Caisse — ticket imprimable, historique avec recherche, retours depuis le ticket d'origine, facture
 * demandée par le client, clôture de caisse avec récapitulatif par mode de paiement.
 */

import { FRANCHISE_MENTION, issuerName } from '../../core/invoices.js?v=6eebe11';
import { returnedByLine } from '../../core/pos/sale.js?v=6eebe11';
import { PAY_LABELS, PAY_SHORT } from '../../core/pos/payments.js?v=6eebe11';
import { field, html, opt, raw } from '../html.js?v=6eebe11';
import { eur, ui, ws } from '../state.js?v=6eebe11';
import { badge, icon, viewHeader } from '../ui/common.js?v=6eebe11';
import { isPosManager, posRegister } from '../caisse-state.js?v=6eebe11';
import { waitingSales } from '../caisse-offline.js?v=6eebe11';
import { pendingCloseMessage } from '../../core/workspace/pos.js?v=6eebe11';

const pctTxt = (bp) => `${String(bp / 100).replace('.', ',')} %`;
const qtyTxt = (q) => String(q).replace('.', ',');
const time = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });

export function viewTicket(id) {
  const sale = ws.posSale(id);
  if (!sale) return html`${viewHeader('Ticket introuvable')}`;
  const c = ws.company;
  const returns = ws.pos.returns.filter((r) => r.saleId === sale.id);
  const cash = sale.payments.filter((p) => p.method === 'cash' && p.given);
  const fid = sale.loyalty;
  const inv = sale.invoiceId ? ws.book.invoices.find((i) => i.id === sale.invoiceId) : null;
  return html`${viewHeader(`Ticket ${sale.number}`, time(sale.at))}
    <div class="pos-ticket-layout">
      <article class="pos-ticket print-area" aria-label="Ticket ${sale.number}">
        ${sale.mode === 'test' ? html`<p class="pos-ticket-test">TICKET DE TEST — SANS VALEUR</p>` : ''}
        <p class="pos-ticket-head">
          <strong>${issuerName(c)}</strong><br />${c.address || ''}<br />SIREN ${c.siren}${c.vatNumber ? html`<br />TVA ${c.vatNumber}` : ''}
        </p>
        <p>
          Ticket <strong>${sale.number}</strong
          ><br />${time(sale.localAt || sale.at)}${sale.localAt ? html`<br />Vente hors connexion (réf. ${sale.id.slice(0, 8)}), enregistrée le ${time(sale.at)}` : ''}
        </p>
        ${priceGaps(sale)}
        <table class="pos-ticket-lines">
          <tbody>
            ${sale.lines.map(
              (l) =>
                html`<tr>
                  <td>
                    ${l.label}<br /><span
                      >${qtyTxt(l.qty)} ×
                      ${eur(l.unitTtc)}${l.discountBp ? ` − ${pctTxt(l.discountBp)}` : ''}${l.loyaltyCents ? ` − ${eur(l.loyaltyCents)} fidélité` : ''}</span
                    >
                  </td>
                  <td class="num">${eur(l.ttc)}</td>
                </tr>`,
            )}
          </tbody>
        </table>
        ${ticketTotals(sale)}
        <p>
          ${sale.payments.map((p) => html`${PAY_LABELS[p.method] || p.method} : ${eur(p.amount)}${p.paymentIntentId ? html` <span class="mono">(${p.paymentIntentId})</span>` : ''}<br />`)}
          ${cash.map((p) => html`Espèces remises : ${eur(p.given)} · Rendu : ${eur(p.given - p.amount)}<br />`)}
        </p>
        ${
          fid
            ? html`<p>
                Carte de fidélité <span class="mono">${fid.card}</span
                ><br />${fid.discount ? html`Remise fidélité : −${eur(fid.discount)} (${fid.used} points)<br />` : ''}Points gagnés : ${fid.earned}
              </p>`
            : ''
        }
        ${returns.length ? html`<p>${returns.map((r) => html`Retour ${r.number} du ${time(r.at)} : −${eur(r.totals.totalTtc)}${r.refund.status !== 'done' ? ` (${r.refund.status === 'pending' ? 'remboursement en attente' : 'remboursement refusé'})` : ''}<br />`)}</p>` : ''}
        <p class="pos-ticket-foot">Merci de votre visite</p>
      </article>
      <div class="no-print" style="display:flex;flex-direction:column;gap:12px;min-width:0">
        <div class="card">
          <h2 style="margin-top:0">Actions</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary" data-action="print">${icon('printer', 14)} Imprimer le ticket</button>
            ${inv ? html`<a class="btn btn-secondary" href="#/ventes/${inv.status === 'draft' ? `modifier-${inv.id}` : inv.id}">Voir la facture ${inv.number || '(brouillon)'}</a>` : ''}
          </div>
        </div>
        ${!inv && sale.mode === 'live' ? invoiceCard(sale) : ''} ${isPosManager() ? returnCard(sale, returns) : ''}
      </div>
    </div>`;
}

/**
 * Total du ticket et ventilation de la TVA. Entreprise en franchise (aucune TVA sur le ticket) : un seul
 * « Total », sans tableau « TVA 0 % / HT / TTC », et la mention de l'article 293 B du CGI.
 */
export function ticketTotals(sale, company = ws.company) {
  const vatFree = company.vatRegime === 'franchise' && sale.totals.byRate.every((r) => !r.vat);
  if (vatFree)
    return html`<p class="pos-ticket-total">TOTAL <strong>${eur(sale.totals.totalTtc)}</strong></p>
      <p class="pos-ticket-mention">${FRANCHISE_MENTION}</p>`;
  return html`<p class="pos-ticket-total">TOTAL TTC <strong>${eur(sale.totals.totalTtc)}</strong></p>
    <table class="pos-ticket-vat">
      <thead>
        <tr>
          <th>TVA</th>
          <th class="num">HT</th>
          <th class="num">TVA</th>
          <th class="num">TTC</th>
        </tr>
      </thead>
      <tbody>
        ${sale.totals.byRate.map(
          (r) =>
            html`<tr>
              <td>${pctTxt(r.rateBp)}</td>
              <td class="num">${eur(r.ht)}</td>
              <td class="num">${eur(r.vat)}</td>
              <td class="num">${eur(r.ttc)}</td>
            </tr>`,
        )}
      </tbody>
    </table>`;
}

/** Vente hors connexion enregistrée au prix du ticket alors que le catalogue avait changé : écart affiché. */
function priceGaps(sale) {
  const gaps = sale.offline?.priceGaps || [];
  if (!gaps.length) return '';
  return html`<p class="pos-ticket-gaps">
    Prix du ticket hors connexion conservé${gaps.length > 1 ? 's' : ''} (catalogue modifié avant l’envoi) :
    ${gaps.map(
      (g) =>
        html`<br />${g.label} : ${eur(g.unitTtc)}${g.vatRateBp !== g.catalogVatRateBp ? ` (TVA ${pctTxt(g.vatRateBp)})` : ''}, catalogue
          ${eur(g.catalogUnitTtc)}${g.vatRateBp !== g.catalogVatRateBp ? ` (TVA ${pctTxt(g.catalogVatRateBp)})` : ''}`,
    )}
  </p>`;
}

/**
 * Facture demandée par le client : client existant, ou créé sur place (particulier ou entreprise,
 * nom, adresse, SIREN pour une entreprise) sans quitter la caisse.
 */
function invoiceCard(sale) {
  const q = ui.posInvoice?.saleId === sale.id ? ui.posInvoice : {};
  const creating = !ws.clients.length || q.clientId === '__new';
  const type = q.type || '';
  const radio = (value, label) =>
    html`<label class="choice-card"
      ><input type="radio" name="type" value="${value}" data-pos-invoice="type" ${type === value ? raw('checked') : ''} />${label}</label
    >`;
  return html`<form class="card" data-form="pos-invoice" data-id="${sale.id}" style="display:flex;flex-direction:column;gap:10px">
    <h2 style="margin:0">Le client demande une facture</h2>
    <p class="text-muted" style="margin:0">La facture reprend le ticket, déjà réglé : ni nouvelle recette ni nouvelle sortie de stock.</p>
    ${q.error ? html`<div class="issues-box" role="alert">${q.error}</div>` : ''}
    ${
      ws.clients.length
        ? field(
            'Client',
            html`<select class="input" name="clientId" data-pos-invoice="clientId">
              ${ws.clients.map((c) => opt(c.id, c.name, q.clientId === c.id))}${opt('__new', '+ Nouveau client', q.clientId === '__new')}
            </select>`,
          )
        : ''
    }
    ${
      creating
        ? html`<fieldset class="choice-group">
              <legend>Nouveau client :</legend>
              <div class="choice-cards">${radio('B2C', 'Un particulier')}${radio('B2B', 'Une entreprise')}</div>
            </fieldset>
            ${field('Nom ou raison sociale', html`<input class="input" name="name" maxlength="200" value="${q.name || ''}" />`)}
            ${field('Adresse', html`<input class="input" name="address" maxlength="300" value="${q.address || ''}" />`, { hint: 'Numéro et rue, code postal et ville.' })}
            ${type === 'B2B' ? field('SIREN', html`<input class="input" name="siren" inputmode="numeric" maxlength="11" value="${q.siren || ''}" />`, { hint: 'Obligatoire pour une entreprise française.' }) : ''}`
        : ''
    }
    <div><button class="btn btn-secondary" type="submit">${creating ? 'Créer le client et préparer la facture' : 'Préparer la facture'}</button></div>
  </form>`;
}

function returnCard(sale, returns) {
  const done = returnedByLine(sale, returns);
  const left = sale.lines.map((l, i) => Math.round((l.qty - (done[i]?.qty || 0)) * 1000) / 1000);
  if (left.every((q) => q <= 0)) return html`<div class="card"><p class="text-muted" style="margin:0">Tous les articles de ce ticket ont été rendus.</p></div>`;
  const card = sale.payments.some((p) => p.method === 'card');
  const f = ui.posReturn?.saleId === sale.id ? ui.posReturn : {};
  const v = f.values || {};
  // Après une erreur : le mode de remboursement choisi reste sélectionné.
  const method = v.method === 'cash' || (v.method === 'card' && card) ? v.method : card ? 'card' : 'cash';
  return html`<form class="card" data-form="pos-return" data-id="${sale.id}" style="display:flex;flex-direction:column;gap:10px">
    <h2 style="margin:0">Retour d’articles</h2>
    ${sale.invoiceId ? html`<p class="form-hint" style="margin:0">Ce ticket a déjà une facture : après le retour, émettez aussi un avoir sur cette facture.</p>` : ''}
    ${f.error ? html`<div class="issues-box" role="alert">${f.error}</div>` : ''}
    <table class="table">
      <thead>
        <tr>
          <th>Article</th>
          <th class="num">Rendus</th>
          <th>Revendable</th>
        </tr>
      </thead>
      <tbody>
        ${sale.lines.map((l, i) =>
          left[i] > 0
            ? html`<tr>
                <td>${l.label}<br /><span class="text-muted">${qtyTxt(left[i])} au plus</span></td>
                <td class="num">
                  <input
                    class="input pos-qty"
                    name="qty-${i}"
                    inputmode="decimal"
                    placeholder="0"
                    value="${v[`qty-${i}`] || ''}"
                    aria-label="Quantité rendue de ${l.label}"
                  />
                </td>
                <td><input type="checkbox" name="resell-${i}" aria-label="${l.label} revendable" ${v.resell?.[i] ? raw('checked') : ''} /></td>
              </tr>`
            : '',
        )}
      </tbody>
    </table>
    ${field('Motif', html`<input class="input" name="reason" required maxlength="200" value="${v.reason || ''}" placeholder="Ex. : article défectueux" />`)}
    ${field(
      'Remboursement',
      html`<select class="input" name="method">
        ${card ? opt('card', 'Sur la carte du client (via le terminal)', method === 'card') : ''}${opt('cash', 'En espèces', method === 'cash')}
      </select>`,
    )}
    <div>
      <button class="btn btn-secondary" type="submit" ${f.sending ? raw('disabled aria-busy="true"') : ''}>
        ${f.sending ? 'Enregistrement…' : 'Enregistrer le retour'}
      </button>
    </div>
  </form>`;
}

export function viewHistory() {
  const q = ui.posHistory || {};
  const text = (q.text || '').trim().toLowerCase();
  const amount = Math.round(Number(String(q.text || '').replace(',', '.')) * 100);
  const list = [...ws.pos.sales]
    .reverse()
    .filter((s) => !q.date || s.date === q.date)
    .filter(
      (s) =>
        !text ||
        s.number.toLowerCase().includes(text) ||
        s.id.toLowerCase().startsWith(text) ||
        s.payments.some((p) => (p.paymentIntentId || '').toLowerCase().includes(text)) ||
        (Number.isFinite(amount) && amount > 0 && s.totals.totalTtc === amount),
    )
    .slice(0, 200);
  const pending = waitingSales();
  return html`${viewHeader('Historique de caisse', 'Tickets, retours et factures liées.')}
    ${
      pending.length
        ? html`<div class="notice-gold" role="status" style="margin-bottom:12px">
            ${pending.length} vente${pending.length > 1 ? 's' : ''} encaissée${pending.length > 1 ? 's' : ''} hors connexion, en attente d’envoi (numéro de
            ticket attribué à l’envoi).
            <a href="#/caisse/attente">Voir les ventes en attente</a>
          </div>`
        : ''
    }
    <form class="card pos-history-search" data-form="pos-history" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      ${field('Jour', html`<input class="input" type="date" name="date" value="${q.date || ''}" />`)}
      ${field('N° de ticket, montant ou référence de paiement', html`<input class="input" name="text" value="${q.text || ''}" placeholder="Ex. : T2026-000012, 12,90 ou pi_…" />`)}
      <button class="btn btn-secondary" type="submit">Rechercher</button>
    </form>
    <div class="card table-card">
      ${
        list.length
          ? html`<div class="table-scroll">
              <table class="table cards-mobile">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Date</th>
                    <th>Règlement</th>
                    <th class="num">Total TTC</th>
                    <th>Suivi</th>
                  </tr>
                </thead>
                <tbody>
                  ${list.map((s) => {
                    const rets = ws.pos.returns.filter((r) => r.saleId === s.id);
                    return html`<tr class="clickable-row" data-href="#/caisse/ticket-${s.id}">
                      <td data-label="Ticket"><a class="doc-link mono" href="#/caisse/ticket-${s.id}">${s.number}</a></td>
                      <td data-label="Date">${time(s.localAt || s.at)}</td>
                      <td data-label="Règlement">${s.payments.map((p) => PAY_SHORT[p.method] || p.method).join(' + ')}</td>
                      <td class="num" data-label="Total TTC">${eur(s.totals.totalTtc)}</td>
                      <td data-label="Suivi">
                        ${s.mode === 'test' ? badge('Test', 'warning') : ''}${rets.length ? badge(`${rets.length} retour${rets.length > 1 ? 's' : ''}`, 'info') : ''}${s.invoiceId ? badge('Facturé', 'success') : ''}
                      </td>
                    </tr>`;
                  })}
                </tbody>
              </table>
            </div>`
          : html`<p class="text-muted" style="padding:16px">Aucun ticket ne correspond.</p>`
      }
    </div>`;
}

export function viewClosing() {
  const reg = posRegister();
  const session = reg && ws.currentSession(reg.id);
  const closed = [...ws.pos.sessions]
    .filter((s) => s.closedAt && (!reg || s.registerId === reg.id))
    .slice(-5)
    .reverse();
  return html`${viewHeader('Clôture de caisse', reg ? reg.name : '')}
  ${session ? openSummary(session) : html`<div class="card"><p style="margin:0">Aucune caisse ouverte sur ce poste.</p></div>`}
  ${closed.map((s) => closedSummary(s))}`;
}

function summaryTable(sum, extra = '') {
  return html`<table class="table" style="max-width:560px">
    <tbody>
      <tr>
        <td>Tickets${sum.pending ? ` (dont ${sum.pending} hors connexion, en attente d’envoi)` : ''}</td>
        <td class="num">${sum.tickets}</td>
      </tr>
      <tr>
        <td>${ws.company.vatRegime === 'franchise' && !sum.salesVat ? 'Ventes (TVA non applicable)' : html`Ventes TTC (dont TVA ${eur(sum.salesVat)})`}</td>
        <td class="num">${eur(sum.salesTtc)}</td>
      </tr>
      <tr>
        <td>Espèces encaissées</td>
        <td class="num">${eur(sum.cash)}</td>
      </tr>
      <tr>
        <td>Cartes encaissées</td>
        <td class="num">${eur(sum.card)}</td>
      </tr>
      <tr>
        <td>Chèques encaissés</td>
        <td class="num">${eur(sum.cheque || 0)}</td>
      </tr>
      <tr>
        <td>Titres-restaurant encaissés</td>
        <td class="num">${eur(sum.voucher || 0)}</td>
      </tr>
      <tr>
        <td>Remboursements en espèces</td>
        <td class="num">${sum.refundsCash ? `−${eur(sum.refundsCash)}` : eur(0)}</td>
      </tr>
      <tr>
        <td>Remboursements sur carte</td>
        <td class="num">${sum.refundsCard ? `−${eur(sum.refundsCard)}` : eur(0)}</td>
      </tr>
      ${extra}
    </tbody>
  </table>`;
}

function openSummary(session) {
  const sum = ws.sessionSummary(session.id);
  const list = waitingSales();
  const waiting = list.length;
  return html`<div class="card">
      <h2 style="margin-top:0">Caisse ouverte le ${time(session.openedAt)}</h2>
      ${summaryTable(
        sum,
        html`<tr>
            <td>Fonds de caisse</td>
            <td class="num">${eur(session.openingFloat)}</td>
          </tr>
          <tr>
            <td><strong>Espèces attendues</strong></td>
            <td class="num"><strong>${eur(sum.expectedCash)}</strong></td>
          </tr>`,
      )}
    </div>
    ${
      isPosManager()
        ? html`<form class="card" data-form="pos-close" data-id="${session.id}" style="display:flex;flex-direction:column;gap:10px;max-width:560px">
            <h2 style="margin:0">Clôturer</h2>
            <p class="text-muted" style="margin:0">Comptez les espèces du tiroir. L’écart avec l’attendu est enregistré ; la clôture est définitive.</p>
            ${
              waiting
                ? html`<div class="issues-box" role="alert">${pendingCloseMessage(list)} <a href="#/caisse/attente">Voir les ventes en attente</a>.</div>`
                : ''
            }
            ${field('Espèces comptées (€)', html`<input class="input" name="counted" inputmode="decimal" required placeholder="0,00" />`)}
            <div><button class="btn btn-primary" type="submit" ${waiting ? raw('disabled') : ''}>Clôturer la caisse</button></div>
          </form>`
        : html`<p class="form-hint">La clôture est faite par le responsable (dirigeant ou expert-comptable).</p>`
    }`;
}

function closedSummary(s) {
  return html`<div class="card print-area pos-closing-print">
    <h2 style="margin-top:0">Clôture du ${time(s.closedAt)}</h2>
    ${summaryTable(
      s.summary,
      html`<tr>
          <td>Espèces attendues</td>
          <td class="num">${eur(s.expectedCash)}</td>
        </tr>
        <tr>
          <td>Espèces comptées</td>
          <td class="num">${eur(s.countedCash)}</td>
        </tr>
        <tr>
          <td><strong>Écart</strong></td>
          <td class="num"><strong>${s.gap > 0 ? '+' : ''}${eur(s.gap)}</strong></td>
        </tr>`,
    )}
    <button type="button" class="btn btn-secondary no-print" data-action="print">${icon('printer', 14)} Imprimer</button>
  </div>`;
}
