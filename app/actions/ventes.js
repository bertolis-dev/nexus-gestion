/**
 * Actions des ventes ajoutées par la migration 0039 et l'agenda : bons de commande et de livraison,
 * acompte et signature en ligne d'un devis, export des échéances fiscales (.ics).
 */

import { defaultDueDate } from '../../core/invoices.js?v=a23c12d';
import { createDeliveryFromOrder, depositFromQuote, invoiceFromOrder } from '../../core/orders.js?v=a23c12d';
import { agendaDeadlines, buildIcs } from '../../core/agenda-ics.js?v=a23c12d';
import * as cloud from '../cloud.js?v=a23c12d';
import { render } from '../render.js?v=a23c12d';
import { cloudState, today, ui, ws } from '../state.js?v=a23c12d';
import { download, save, toast } from '../store.js?v=a23c12d';
import { SERVER_UPDATE, serverReady, signatureUrl } from '../ventes-server.js?v=a23c12d';
import { DEPOSIT_READ_KEY } from '../views/sales.js?v=a23c12d';

/** Nouveau brouillon ouvert dans le formulaire. */
function openDraft(draft, message) {
  save();
  ui.draft = null;
  location.hash = `#/ventes/modifier-${draft.id}`;
  toast(message);
}

export const actionsTable = {
  // Encadré « plateforme agréée » (téléphone) : déplié / replié ; « Compris » le garde replié.
  'deposit-fold': async () => {
    const open = document.querySelector('[data-action="deposit-fold"]')?.getAttribute('aria-expanded') === 'true';
    ui.depositOpen = !open;
    ui.focusTarget = '[data-action="deposit-fold"]';
    render();
  },
  'deposit-read': async () => {
    try {
      localStorage.setItem(DEPOSIT_READ_KEY, '1');
    } catch {
      // stockage indisponible (navigation privée) : replié pour cette session seulement
    }
    ui.depositOpen = false;
    ui.focusTarget = '[data-action="deposit-fold"]';
    render();
  },
  'order-deliver': async ({ id }) => {
    if (!serverReady('orders')) return toast(SERVER_UPDATE.orders, true);
    try {
      const draft = createDeliveryFromOrder(ws.book, id, { issueDate: today() });
      openDraft(draft, `Bon de livraison préparé avec ce qui reste à livrer sur ${draft.orderRef} : ajustez les quantités livrées, puis émettez-le.`);
    } catch (err) {
      toast(err.message, true);
    }
  },
  'order-invoice': async ({ id }) => {
    const due = defaultDueDate({ type: 'invoice', issueDate: today(), paymentTermsDays: ws.company.paymentTermsDays });
    try {
      const doc = ws.book.get(id);
      openDraft(invoiceFromOrder(ws.book, id, { issueDate: today(), dueDate: due }), `Brouillon de facture créé depuis ${doc.number} (lignes reprises).`);
    } catch (err) {
      toast(err.message, true);
    }
  },
  'quote-deposit': async ({ id }) => {
    try {
      const q = ws.book.get(id);
      openDraft(
        depositFromQuote(ws.book, id, { issueDate: today() }),
        `Facture d'acompte de 30 % préparée depuis le devis ${q.number} : ajustez le montant si besoin.`,
      );
    } catch (err) {
      toast(err.message, true);
    }
  },
  // « Envoyer pour signature » : explique ce qui manque (démonstration, serveur à mettre à jour, rôle), sinon crée le lien.
  'quote-sign-link': async ({ id }) => {
    ui.signatureLink = null;
    if (!serverReady('signatures')) {
      ui.signatureBlocked = id;
      render();
      return toast(ui.demo ? 'Démonstration : la signature en ligne fonctionne avec un compte Nexus.' : SERVER_UPDATE.signatures, true);
    }
    if (!['dirigeant', 'expert'].includes(cloudState.role || 'dirigeant'))
      return toast('Le dirigeant ou l’expert-comptable envoie le devis pour signature.', true);
    try {
      const r = await cloud.createQuoteSignature(id);
      ui.signatureBlocked = null;
      ui.signatureLink = { id, url: signatureUrl(r.token), expiresAt: r.expires_at };
      render();
      toast('Lien de signature créé : copiez-le ou préparez l’e-mail au client.');
    } catch (err) {
      toast(cloud.friendly(err), true);
    }
  },
  'quote-sign-refresh': async () => {
    ui.quoteAcceptances = await cloud.quoteAcceptances(cloudState.meta.structureId).catch(() => ui.quoteAcceptances || {});
    render();
    toast('Signatures vérifiées.');
  },
  // Échéances fiscales (IS, TVA, CFE, URSSAF…) pour Google Agenda, Outlook ou Calendrier.
  'fiscal-ics': async () => {
    const events = agendaDeadlines(ws, today());
    if (!events.length) return toast('Aucune échéance dans les 12 prochains mois.', true);
    download(`echeances-fiscales-${today()}.ics`, buildIcs(events, { siren: ws.company.siren, name: ws.company.name }), 'text/calendar;charset=utf-8');
    toast(
      `${events.length} échéance${events.length > 1 ? 's' : ''} exportée${events.length > 1 ? 's' : ''} : ouvrez le fichier pour l’ajouter à votre agenda (rappels 7 jours avant et la veille).`,
    );
  },
};
