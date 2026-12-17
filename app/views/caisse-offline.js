/**
 * Caisse sans internet (affichage) : bandeau « Hors connexion : N ventes en attente d'envoi » dans le
 * bandeau de caisse, liste des ventes en attente (refus signalés, actions manuelles), ticket provisoire
 * imprimable. Règles : core/pos/offline.js ; file et envoi : caisse-offline.js.
 */

import { FRANCHISE_MENTION, issuerName } from '../../core/invoices.js?v=a23c12d';
import { PAY_LABELS } from '../../core/pos/payments.js?v=a23c12d';
import { lineTtc } from '../../core/pos/cart.js?v=a23c12d';
import { html } from '../html.js?v=a23c12d';
import { eur, ws } from '../state.js?v=a23c12d';
import { icon, viewHeader } from '../ui/common.js?v=a23c12d';
import { posRegister, posState } from '../caisse-state.js?v=a23c12d';
import { OFFLINE_SERVER_UPDATE, isOffline, offlineQueue, offlineReady, refreshPending, waitingSales } from '../caisse-offline.js?v=a23c12d';

const pctTxt = (bp) => `${String(bp / 100).replace('.', ',')} %`;
const qtyTxt = (q) => String(q).replace('.', ',');
const time = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
const EVENTS = {
  created: 'Vente encaissée sur le poste',
  network: 'Envoi interrompu (réseau)',
  refused: 'Refusée par le serveur',
  retry: 'Renvoyée (action manuelle)',
  reattach: 'Rattachée à la caisse ouverte (action manuelle)',
  sent: 'Enregistrée par le serveur',
};

/** Bandeau de la caisse : coupure en cours et/ou ventes à envoyer. */
export function offlineBar() {
  refreshPending();
  const waiting = waitingSales();
  const refused = waiting.filter((e) => e.status === 'refused').length;
  const off = isOffline();
  if (!off && !waiting.length) return '';
  const n = waiting.length;
  const count = n ? `${n} vente${n > 1 ? 's' : ''} en attente d’envoi` : 'aucune vente en attente d’envoi';
  const last = posState().lastPending;
  return html`<div class="pos-offline ${off ? 'is-off' : ''}" role="status" aria-live="polite">
    ${icon(off ? 'warningTriangle' : 'refresh', 16)}
    <strong>${off ? `Hors connexion : ${count}` : `Connexion rétablie : ${count}`}</strong>
    ${refused ? html`<span class="pos-offline-refused">${refused} refusée${refused > 1 ? 's' : ''} par le serveur</span>` : ''}
    ${off && !offlineReady() ? html`<span>${OFFLINE_SERVER_UPDATE}</span>` : off ? html`<span>Carte indisponible ; espèces, chèque et titre-restaurant acceptés.</span>` : ''}
    ${n ? html`<a class="pos-offline-link" href="#/caisse/attente">Voir les ventes en attente</a>` : ''}
    ${last && offlineQueue().q.find(last) ? html`<a class="pos-offline-link" href="#/caisse/attente-${last}">Ticket provisoire de la dernière vente</a>` : ''}
  </div>`;
}

/** Ventes en attente et récemment envoyées, avec les actions manuelles sur les refus. */
export function viewPending() {
  const { q } = offlineQueue();
  const reg = posRegister();
  const open = reg && ws.currentSession(reg.id);
  const list = [...q.entries].reverse();
  return html`${viewHeader('Ventes hors connexion', 'Encaissées sans internet sur ce poste ; envoyées dans l’ordre au retour du réseau.')}
    <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <p style="margin:0;flex:1 1 260px">
        ${
          waitingSales().length
            ? 'Ces ventes sont gardées sur cet appareil jusqu’à leur enregistrement par le serveur, qui leur attribue leur numéro de ticket définitif. Elles ne peuvent être ni modifiées ni supprimées.'
            : 'Aucune vente en attente d’envoi.'
        }
      </p>
      ${waitingSales().some((e) => e.status === 'pending') ? html`<button type="button" class="btn btn-primary" data-action="pos-offline-send">Envoyer maintenant</button>` : ''}
    </div>
    ${list.length ? html`<div class="pos-pending-list">${list.map((e) => pendingCard(e, open))}</div>` : ''}`;
}

function pendingCard(e, open) {
  const status = html`<span class="pos-pending-status is-${e.status}"
    >${e.status === 'sent' ? `Enregistrée : ${e.number || '—'}` : e.status === 'refused' ? 'Refusée par le serveur' : 'En attente d’envoi'}</span
  >`;
  return html`<article class="card pos-pending" aria-label="Vente du ${time(e.localAt)}">
    <div class="pos-pending-head">
      <strong>${eur(e.totals.totalTtc)}</strong> <span class="text-muted">· ${time(e.localAt)} · n° d’ordre ${e.seq}</span> ${status}
    </div>
    <p class="text-muted mono" style="margin:4px 0;overflow-wrap:anywhere">Référence ${e.id}</p>
    ${e.status === 'refused' ? html`<div class="issues-box" role="alert">Motif : ${e.error}</div>` : ''}
    <details>
      <summary>Historique</summary>
      <ul class="pos-pending-history">
        ${e.history.map((h) => html`<li>${time(h.at)} — ${EVENTS[h.event] || h.event}${h.number ? ` (${h.number})` : ''}${h.detail ? ` : ${h.detail}` : ''}</li>`)}
      </ul>
    </details>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      <a class="btn btn-secondary btn-sm" href="#/caisse/attente-${e.id}">${icon('printer', 14)} Ticket provisoire</a>
      ${
        e.status === 'refused'
          ? html`<button type="button" class="btn btn-primary btn-sm" data-action="pos-offline-retry" data-id="${e.id}">Renvoyer</button>
              ${open && open.id !== e.sessionId ? html`<button type="button" class="btn btn-secondary btn-sm" data-action="pos-offline-reattach" data-id="${e.id}">Rattacher à la caisse ouverte</button>` : ''}`
          : ''
      }
    </div>
  </article>`;
}

/** Ticket provisoire : mêmes informations qu'un ticket, référence de la vente, numéro définitif à venir. */
export function viewPendingTicket(id) {
  const e = offlineQueue().q.find(id);
  if (!e) return html`${viewHeader('Ticket introuvable')}`;
  const c = ws.company;
  const cash = e.payments.filter((p) => p.method === 'cash' && p.given);
  return html`<div class="pos-ticket-layout">
    <article class="pos-ticket print-area" aria-label="Ticket provisoire">
      ${e.mode === 'test' ? html`<p class="pos-ticket-test">TICKET DE TEST — SANS VALEUR</p>` : ''}
      <p class="pos-ticket-test">${e.status === 'sent' ? `TICKET ENREGISTRÉ SOUS LE N° ${e.number}` : 'TICKET PROVISOIRE — EN ATTENTE D’ENVOI'}</p>
      <p class="pos-ticket-head">
        <strong>${issuerName(c)}</strong><br />${c.address || ''}<br />SIREN ${c.siren}${c.vatNumber ? html`<br />TVA ${c.vatNumber}` : ''}
      </p>
      <p>Vente du ${time(e.localAt)}<br />Référence <span class="mono" style="overflow-wrap:anywhere">${e.id}</span><br />N° d’ordre sur ce poste : ${e.seq}</p>
      <table class="pos-ticket-lines">
        <tbody>
          ${e.lines.map(
            (l) =>
              html`<tr>
                <td>${l.label}<br /><span>${qtyTxt(l.qty)} × ${eur(l.unitTtc)}${l.discountBp ? ` − ${pctTxt(l.discountBp)}` : ''}</span></td>
                <td class="num">${eur(lineTtc(l))}</td>
              </tr>`,
          )}
        </tbody>
      </table>
      ${
        c.vatRegime === 'franchise' && e.totals.byRate.every((r) => !r.vat)
          ? html`<p class="pos-ticket-total">TOTAL <strong>${eur(e.totals.totalTtc)}</strong></p>
              <p class="pos-ticket-mention">${FRANCHISE_MENTION}</p>`
          : html`<p class="pos-ticket-total">TOTAL TTC <strong>${eur(e.totals.totalTtc)}</strong></p>
              <p>${e.totals.byRate.map((r) => html`TVA ${pctTxt(r.rateBp)} : ${eur(r.vat)} sur ${eur(r.ht)} HT<br />`)}</p>`
      }
      <p>
        ${e.payments.map((p) => html`${PAY_LABELS[p.method] || p.method} : ${eur(p.amount)}<br />`)}
        ${cash.map((p) => html`Espèces remises : ${eur(p.given)} · Rendu : ${eur(p.given - p.amount)}<br />`)}
      </p>
      <p class="pos-ticket-foot">
        ${
          e.status === 'sent'
            ? 'Vente encaissée hors connexion puis enregistrée.'
            : 'Vente encaissée hors connexion. Le numéro de ticket définitif est attribué par le serveur à l’envoi ; il figure dans l’historique de la caisse (recherche par la référence ci-dessus).'
        }
      </p>
    </article>
    <div class="no-print card" style="display:flex;flex-direction:column;gap:10px;min-width:0">
      <button type="button" class="btn btn-primary" data-action="print">${icon('printer', 14)} Imprimer le ticket provisoire</button>
      <a class="btn btn-secondary" href="#/caisse/attente">Ventes en attente</a>
    </div>
  </div>`;
}
