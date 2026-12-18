/**
 * Fiche d'une facture (ou d'un devis) : e-mails envoyés pour cette pièce (journal de la base, email_log),
 * message après un envoi réussi, explication de la limite d'envois du jour avec l'envoi par la
 * messagerie proposé, et — si la migration 0043 est appliquée — statut de distribution chez Brevo
 * (Délivré / Rejeté / En attente), réservé au dirigeant. Mode connecté seulement.
 */

import { html } from '../html.js?v=8ce4c17';
import * as cloud from '../cloud.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import { cloudState, isDirigeant, ui } from '../state.js?v=8ce4c17';
import { serverHas } from '../capabilities.js?v=8ce4c17';
import { badge } from '../ui/common.js?v=8ce4c17';
import { REMINDER_STEPS } from '../../core/reminders.js?v=8ce4c17';

const deliveryReady = () => serverHas('emailDelivery') && isDirigeant();

/** Statut de distribution des 5 derniers envois réussis (Brevo, migration 0043). */
async function loadDeliveries(rows) {
  if (!deliveryReady()) return;
  const todo = rows.filter((e) => e.status === 'envoye' && e.message_id).slice(0, 5);
  if (!todo.length) return;
  ui.deliveries ||= {};
  await Promise.all(
    todo.map(async (e) => {
      try {
        ui.deliveries[e.id] = await cloud.rpc('email_delivery', { p_log: e.id });
      } catch {
        // statut non affiché : l'historique reste lisible
      }
    }),
  );
  render();
}

function load(invoiceId) {
  const structureId = cloudState.meta?.structureId;
  if (!structureId) return;
  ui.invoiceEmails = { invoiceId, rows: null };
  cloud
    .rows('email_log', structureId, (q) => q.eq('invoice_id', invoiceId).order('sent_at', { ascending: false }).limit(20))
    .then((rows) => {
      if (ui.invoiceEmails?.invoiceId !== invoiceId) return;
      ui.invoiceEmails = { invoiceId, rows };
      render();
      return loadDeliveries(rows);
    })
    .catch(() => {
      if (ui.invoiceEmails?.invoiceId === invoiceId) ui.invoiceEmails = { invoiceId, rows: [] };
    });
}

const what = (e) =>
  ({ facture: 'Facture', devis: 'Devis' })[e.kind] || `${REMINDER_STEPS[e.level - 1]?.label || 'Relance'}${e.automatic ? ' (automatique)' : ''}`;

function statusCell(e) {
  if (e.status !== 'envoye') return html`${badge('Échec', 'danger')} <span class="text-muted">${e.detail}</span>`;
  const d = ui.deliveries?.[e.id];
  if (d?.status === 'delivre') return badge('Délivré', 'success');
  if (d?.status === 'rejete') return html`${badge('Rejeté', 'danger')} <span class="text-muted">${d.reason || ''}</span>`;
  if (d?.status === 'en_attente') return html`${badge('En attente', 'warning')}${d.reason ? html` <span class="text-muted">${d.reason}</span>` : ''}`;
  return badge('Envoyé', 'success');
}

/** Message court après un envoi réussi, ou explication de la limite du jour avec l'envoi par la messagerie. */
function notices(inv) {
  if (ui.invoiceSent?.id === inv.id)
    return html`<div class="notice-success no-print" role="status" style="margin-bottom:14px">
      Envoyée à ${ui.invoiceSent.recipient}. Si le client ne la reçoit pas sous quelques minutes : indésirables, puis vérifiez votre domaine d’envoi (<button
        class="btn-link"
        data-href="#/parametres/relances"
      >
        Paramètres</button
      >).
    </div>`;
  if (ui.invoiceLimit?.id === inv.id)
    return html`<div class="notice-gold no-print" role="status" style="margin-bottom:14px;display:flex;flex-direction:column;gap:8px">
      <span
        >Déjà envoyée ${ui.invoiceLimit.count} fois aujourd’hui : c’est la limite, pour que votre adresse d’envoi ne soit pas classée en indésirables.
        Envoyez-la depuis votre messagerie.</span
      >
      <span
        ><button class="btn btn-secondary btn-sm" data-action="invoice-send-mail" data-id="${inv.id}">Télécharger le PDF et ouvrir ma messagerie</button></span
      >
    </div>`;
  return '';
}

/** Bloc de la fiche : messages puis historique des e-mails de la pièce (rien en démonstration ni sans envoi). */
export function invoiceEmailsCard(inv) {
  if (ui.demo || inv.status !== 'issued' || !cloudState.meta) return '';
  if (ui.invoiceEmails?.invoiceId !== inv.id) load(inv.id);
  const rows = ui.invoiceEmails?.rows || [];
  return html`${notices(inv)}${
    rows.length
      ? html`<div class="card no-print invoice-emails" style="margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="margin:0">E-mails envoyés</h2>
            ${
              deliveryReady()
                ? html`<button class="btn btn-secondary btn-sm" data-action="invoice-emails-refresh" data-id="${inv.id}">Actualiser les statuts</button>`
                : ''
            }
          </div>
          <div class="table-scroll" tabindex="0" role="region" aria-label="E-mails envoyés pour cette pièce">
            <table class="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Envoi</th>
                  <th>Destinataire</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(
                  (e) =>
                    html`<tr>
                      <td>${new Date(e.sent_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td>${what(e)}</td>
                      <td>${e.recipient}</td>
                      <td>${statusCell(e)}</td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>
        </div>`
      : ''
  }`;
}

/** Actions de la fiche : data-action → fonction. */
export const actionsTable = {
  'invoice-emails-refresh': async () => {
    ui.invoiceEmails = null;
    ui.deliveries = {};
    render();
  },
};
