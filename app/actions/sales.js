/**
 * Écran « sales ».
 */

import { buildCii, checkEn16931, ciiFileName } from '../../core/einvoice.js?v=8ce4c17';
import { InvoiceError, defaultDueDate, isCommercial, isValidSiren } from '../../core/invoices.js?v=8ce4c17';
import { LIFECYCLE } from '../../core/lifecycle.js?v=8ce4c17';
import { lookupSiren } from '../company-lookup.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import * as cloud from '../cloud.js?v=8ce4c17';
import { canValidate, cloudState, eur, frDate, today, ui, ws } from '../state.js?v=8ce4c17';
import { invoiceEmail, reminderMessage } from '../../core/reminders.js?v=8ce4c17';
import { explainEmailError, sendLimitReached } from '../email-errors.js?v=8ce4c17';
import { download, save, toast, whenSaved } from '../store.js?v=8ce4c17';
import { isUnconfirmed } from '../sync-ui.js?v=8ce4c17';

// Réponse du serveur quand l'envoi d'e-mails n'est pas configuré (ou fonction absente sur une ancienne base).
const NOT_CONFIGURED = /pas encore configuré|could not find the function|PGRST202/i;
import { emptyLine, persistDraft } from '../views/invoice-form.js?v=8ce4c17';
import { invoicePdf, pdfFileName } from '../facturx-ui.js?v=8ce4c17';
import { depositCandidates } from '../../core/deposit.js?v=8ce4c17';
import { createZip } from '../../core/zip.js?v=8ce4c17';
import { sendQuote } from './devis.js?v=8ce4c17';

/**
 * Justificatif de la dépense refacturée, joint au PDF si demandé sur la facture (mode connecté : la
 * pièce est dans le stockage ; en démonstration, aucune pièce réelle). Absent ou illisible : rien joint.
 */
async function receiptAttachments(inv) {
  if (!inv.attachReceipt || !inv.rebillOf || ui.demo || !cloudState.meta) return [];
  const p = ws.purchases.find((x) => x.id === inv.rebillOf.purchaseId);
  const paidBy = new Set((p?.payments || []).map((x) => x.ref));
  const doc = cloudState.documents.find(
    (d) => (d.linked_entity === 'purchase' && d.linked_id === inv.rebillOf.purchaseId) || (d.linked_entity === 'transaction' && paidBy.has(d.linked_id)),
  );
  if (!doc) return [];
  try {
    const bytes = new Uint8Array(await (await fetch(await cloud.receiptUrl(doc.storage_path))).arrayBuffer());
    const ext = (/\.([a-z0-9]{1,5})$/i.exec(doc.original_name || '')?.[1] || (doc.mime_type === 'application/pdf' ? 'pdf' : 'bin')).toLowerCase();
    const base = `justificatif-${inv.rebillOf.supplier}-${inv.rebillOf.number || inv.rebillOf.date}`.replace(/[^\w.-]+/g, '-');
    return [{ name: `${base}.${ext}`, bytes, mime: doc.mime_type, description: `Justificatif de la dépense refacturée (${inv.rebillOf.supplier})` }];
  } catch {
    toast('Le justificatif n’a pas pu être joint : la facture part sans lui.', true);
    return [];
  }
}

/**
 * Émet le brouillon du formulaire (`fromForm`) ou un brouillon enregistré ; renvoie la pièce émise,
 * ou null si l'émission a échoué (anomalies affichées sur le formulaire) ou attend son numéro.
 */
async function issueDraft(fromForm, id) {
  if (!canValidate()) {
    if (fromForm) persistDraft();
    toast('L’émission est faite par le dirigeant ou l’expert-comptable : le brouillon est enregistré, il pourra l’émettre.', true);
    render();
    return null;
  }
  const inv = fromForm ? persistDraft() : ws.book.get(id);
  if (!inv) {
    render();
    return null;
  }
  try {
    const issued = ws.issueInvoice(inv.id);
    ui.draft = null;
    save();
    location.hash = `#/ventes/${issued.id}`;
    render();
    // Mode connecté : le numéro n'est définitif qu'une fois confirmé par la base (file d'envoi).
    if (!ui.demo) {
      toast('Émission envoyée : le numéro s’affiche dès sa confirmation par le serveur.');
      return issued;
    }
    const label = { quote: 'Devis', deposit: "Facture d'acompte", credit: 'Avoir', order: 'Bon de commande', delivery: 'Bon de livraison' }[issued.type];
    toast(`${label || 'Facture'} ${issued.number} émis${['invoice', 'deposit'].includes(issued.type) ? 'e' : ''}.`);
    return issued;
  } catch (err) {
    if (err instanceof InvoiceError && err.issues.length) {
      if (ui.draft) {
        Object.assign(ui.draft, { issues: err.issues, focusIssues: true, key: `modifier-${inv.id}`, savedId: inv.id });
        location.hash = `#/ventes/modifier-${inv.id}`;
      }
      render();
    } else toast(err.message, true);
  }
  return null;
}

/** PDF simple (sans facture électronique jointe : souvent écarté par les filtres), objet et texte de l'e-mail. */
async function invoiceMail(inv) {
  const pdf = await invoicePdf(inv, ws.company, { outstanding: ws.book.outstanding(inv), einvoice: false });
  const name = pdfFileName(inv);
  const subject = `${inv.type === 'credit' ? 'Avoir' : 'Facture'} ${inv.number} — ${ws.company.name}`;
  const net = inv.totals.netToPay ?? inv.totals.totalTtc;
  const due = inv.type === 'credit' ? net : ws.book.outstanding(inv);
  const rest = inv.type !== 'credit' && due > 0 && due < net ? ` (reste à régler : ${eur(due)})` : '';
  const body = `Bonjour,\n\nVeuillez trouver ci-joint ${inv.type === 'credit' ? "l'avoir" : 'la facture'} ${inv.number} d'un montant de ${eur(net)}${rest}${inv.type === 'credit' ? '' : `, à régler avant le ${frDate(inv.dueDate)}`}.\n\nCordialement,\n${ws.company.name}`;
  return { pdf, name, subject, body };
}

/** PDF téléchargé, puis message prêt dans la messagerie, à l'adresse du client (la pièce jointe s'ajoute à la main). */
function mailWithPdf({ pdf, name, subject, body }, email) {
  download(name, pdf, 'application/pdf');
  const to = email ? encodeURIComponent(email) : '';
  location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  toast(`${name} est téléchargé : joignez-le au message qui s’ouvre.`);
}

/** Envoi de la facture : par Nexus (Brevo) si en service, sinon partage ou messagerie. */
async function sendInvoice(id) {
  const inv = ws.book.get(id);
  let mail;
  try {
    mail = await invoiceMail(inv);
  } catch (err) {
    return toast(`PDF impossible : ${err.message}`, true);
  }
  const { pdf, name, subject, body } = mail;
  // Envoi par Nexus Gestion (Brevo) : directement au client, PDF joint.
  const email = invoiceEmail(ws, inv);
  // On tente toujours l'envoi direct par le serveur (sans dépendre d'une vérification préalable qui peut
  // échouer alors que l'envoi marche) ; seule une base où l'envoi n'est pas configuré renvoie à la messagerie.
  let notConfigured = false;
  if (!ui.demo && email) {
    let detail;
    try {
      const r = await cloud.sendInvoiceEmail(inv.id, { subject, body, pdf, name });
      if (r.ok) {
        ui.emails = null;
        cloudState.emailReady = true;
        // Message gardé sur la fiche de la facture (historique des envois rechargé).
        ui.invoiceSent = { id: inv.id, recipient: r.recipient };
        ui.invoiceLimit = null;
        ui.invoiceEmails = null;
        render();
        return toast(`Facture envoyée par e-mail à ${r.recipient}, PDF joint.`);
      }
      detail = r.detail;
    } catch (err) {
      detail = cloud.friendly(err);
    }
    notConfigured = NOT_CONFIGURED.test(String(detail || ''));
    // Limite par pièce et par jour : explication et envoi par la messagerie proposés sur la fiche.
    const limit = sendLimitReached(detail);
    if (limit) {
      ui.invoiceLimit = { id: inv.id, count: limit };
      ui.invoiceSent = null;
      render();
      return toast(`Déjà envoyée ${limit} fois aujourd’hui : envoyez-la depuis votre messagerie (bouton sur la facture).`, true);
    }
    if (!notConfigured) return toast(`La facture n’est pas partie. ${explainEmailError(detail)}`, true);
  }
  // Démonstration : client fictif (adresse en .example) ; rien ne part, la facture est seulement montrée.
  if (ui.demo) {
    download(name, pdf, 'application/pdf');
    return toast(
      'Démonstration : aucun e-mail ne part, le client est fictif. Le PDF est téléchargé pour que vous voyiez la facture ; connectez-vous pour envoyer vos vraies factures.',
    );
  }
  if (!email) toast('Ce client n’a pas d’adresse e-mail : complétez sa fiche pour l’envoi direct. Votre messagerie s’ouvre à la place.', true);
  else if (notConfigured)
    toast('L’envoi automatique n’est pas activé sur votre compte : votre messagerie s’ouvre, joignez le PDF téléchargé puis envoyez.', true);
  const file = new File([pdf], name, { type: 'application/pdf' });
  // Téléphone et certains ordinateurs : partage natif avec le PDF joint.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: subject, text: body });
      return toast('Facture partagée.');
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  mailWithPdf(mail, email);
}

/** Actions « sales » : data-action → fonction. */
export const actionsTable = {
  'line-add': async () => {
    ui.draft.lines.push(emptyLine());
    return render();
  },
  'line-remove': async ({ index }) => {
    ui.draft.lines.splice(Number(index), 1);
    return render();
  },
  'client-lookup': async () => {
    const nc = ui.draft.newClient;
    const siren = (nc.siren || '').replace(/\s/g, '');
    if (!isValidSiren(siren)) return toast('Ce SIREN ne semble pas valide.', true);
    try {
      const { warning: _warning, ...found } = await lookupSiren(siren);
      Object.assign(nc, found, { siren });
      render();
    } catch (err) {
      toast(err.message, true);
    }
    return;
  },
  'invoice-cancel': async () => {
    ui.draft = null;
    location.hash = '#/ventes';
    return;
  },
  'invoice-save': async () => {
    const inv = persistDraft();
    if (!inv) return render();
    ui.draft = null;
    location.hash = `#/ventes/${inv.id}`;
    return toast('Brouillon enregistré.');
  },
  'invoice-issue': async () => {
    await issueDraft(true);
  },
  'invoice-issue-existing': async ({ id }) => {
    await issueDraft(false, id);
  },
  // Émettre puis envoyer au client dans le même clic (formulaire, ou brouillon enregistré si `id`).
  'invoice-issue-send': async ({ id }) => {
    if (ui.sending) return;
    const issued = await issueDraft(!id, id);
    if (!issued) return;
    ui.sending = true;
    try {
      // Mode connecté : on n'envoie qu'une facture dont la base a confirmé l'émission et le numéro.
      try {
        await whenSaved();
      } catch (err) {
        render();
        return toast(
          `Facture émise, mais pas encore confirmée par le serveur (${err.message}) : envoyez-la depuis sa fiche dès que son numéro s’affiche.`,
          true,
        );
      }
      render();
      // Devis : envoi avec le lien de signature en ligne (actions/devis.js) ; sinon facture ou avoir.
      await (issued.type === 'quote' ? sendQuote(issued.id) : sendInvoice(issued.id));
    } finally {
      ui.sending = false;
    }
  },
  'invoice-delete': async ({ id }) => {
    if (!confirm('Supprimer ce brouillon ?')) return;
    ws.book.deleteDraft(id);
    save();
    location.hash = '#/ventes';
    return;
  },
  'credit-note': async ({ id }) => {
    // Acompte déjà déduit, facture déjà entièrement créditée : refusé avant de créer un brouillon impossible à émettre.
    const blocker = ws.book.creditBlocker(ws.book.get(id));
    if (blocker) return toast(blocker, true);
    const draft = ws.book.createCreditNote(id, { issueDate: today() });
    save();
    location.hash = `#/ventes/modifier-${draft.id}`;
    return;
  },
  'deposit-prepare': async () => {
    const todo = depositCandidates(ws.book);
    if (!todo.length) return;
    const platform = ws.company.paPlatform || 'autre';
    try {
      toast(`Préparation de ${todo.length} facture(s)…`);
      const files = [];
      for (const inv of todo) files.push({ name: pdfFileName(inv), data: await invoicePdf(inv, ws.company, { attachments: await receiptAttachments(inv) }) });
      const fileName = `depot-factures-${today()}.zip`;
      download(fileName, createZip(files), 'application/zip');
      ui.pendingDeposit = { ids: todo.map((i) => i.id), platform, fileName };
      render();
    } catch (err) {
      toast(`Préparation impossible : ${err.message}`, true);
    }
  },
  'deposit-confirm': async () => {
    const { ids, platform } = ui.pendingDeposit;
    ws.markDeposited(ids, { date: today(), platform });
    ui.pendingDeposit = null;
    save();
    render();
    toast(`${ids.length} facture(s) marquée(s) « Déposée ».`);
  },
  'deposit-cancel': async () => {
    ui.pendingDeposit = null;
    return render();
  },
  // Le lien mailto s'ouvre normalement ; la relance est ajoutée à l'historique de la facture.
  'reminder-email': async ({ id, index }) => {
    if (ui.sending) return;
    const level = Number(index);
    const msg = reminderMessage(ws, id, level, today());
    ui.sending = true;
    try {
      const r = await cloud.sendReminderEmail(id, level, msg);
      if (!r.ok) return toast(`La relance n’est pas partie. ${explainEmailError(r.detail)}`, true);
      ws.recordReminder(id, { level, date: today() });
      save();
      ui.emails = null;
      ui.invoiceEmails = null;
      render();
      toast(`Relance envoyée par e-mail à ${r.recipient}.`);
    } catch (err) {
      const detail = cloud.friendly(err);
      toast(sendLimitReached(detail) ? `La relance n’est pas partie. ${explainEmailError(detail)}` : detail, true);
    } finally {
      ui.sending = false;
    }
  },
  'reminder-send': async ({ id, index }) => {
    ws.recordReminder(id, { level: Number(index), date: today() });
    save();
    setTimeout(render, 0);
  },
  'invoice-pdf': async ({ id }) => {
    const inv = ws.book.get(id);
    try {
      const pdf = await invoicePdf(inv, ws.company, { outstanding: ws.book.outstanding(inv), attachments: await receiptAttachments(inv) });
      download(pdfFileName(inv), pdf, 'application/pdf');
      toast(isCommercial(inv) ? `${pdfFileName(inv)} téléchargé.` : 'Facture PDF téléchargée (Factur-X : la facture électronique est jointe au PDF).');
    } catch (err) {
      toast(`PDF impossible : ${err.message}`, true);
    }
  },
  // Limite d'envois du jour atteinte : PDF téléchargé et messagerie ouverte à l'adresse du client.
  'invoice-send-mail': async ({ id }) => {
    const inv = ws.book.get(id);
    try {
      mailWithPdf(await invoiceMail(inv), invoiceEmail(ws, inv));
    } catch (err) {
      toast(`PDF impossible : ${err.message}`, true);
    }
  },
  'invoice-send': async ({ id }) => {
    if (ui.sending) return;
    ui.sending = true;
    try {
      await sendInvoice(id);
    } finally {
      ui.sending = false;
    }
  },
  einvoice: async ({ id }) => {
    const inv = ws.book.get(id);
    if (isUnconfirmed(inv)) return toast('Numéro en attente de confirmation par le serveur : réessayez dans un instant.', true);
    const problems = checkEn16931(inv);
    if (problems.length) return toast(`Facture électronique non conforme : ${problems[0]}`, true);
    download(ciiFileName(inv), buildCii(inv), 'application/xml;charset=utf-8');
    return toast('Facture électronique CII (EN 16931) téléchargée.');
  },
  'status-add': async ({ id }) => {
    const status = document.querySelector('[data-status-select]').value;
    const detail = document.querySelector('[data-status-detail]').value.trim();
    try {
      ws.book.recordStatus(id, { status, date: today(), detail });
      save();
      render();
      toast(`Statut « ${LIFECYCLE[status].label} » ajouté.`);
    } catch (err) {
      toast(err.message, true);
    }
    return;
  },
  'recurring-toggle': async ({ id }) => {
    const t = ws.recurring.find((x) => x.id === id);
    ws.saveRecurring({ ...t, active: !t.active });
    save();
    return render();
  },
  'recurring-delete': async ({ id }) => {
    if (!confirm('Supprimer cette facture récurrente ? Les factures déjà créées sont conservées.')) return;
    ws.deleteRecurring(id);
    save();
    return render();
  },
  'sales-tab': async ({ el }) => {
    ui.salesTab = el.dataset.tab;
    // Arrivé par #/ventes/devis (menu « Devis ») : l'adresse imposerait l'onglet, on revient à #/ventes.
    if (/^#\/ventes\/(factures|devis|commandes)$/.test(location.hash)) {
      location.hash = '#/ventes';
      return;
    }
    return render();
  },
  'quote-convert': async ({ id }) => {
    const q = ws.book.get(id);
    const due = defaultDueDate({ type: 'invoice', issueDate: today(), paymentTermsDays: ws.company.paymentTermsDays });
    const draft = ws.book.convertQuote(id, { issueDate: today(), dueDate: due });
    save();
    ui.draft = null;
    location.hash = `#/ventes/modifier-${draft.id}`;
    return toast(`Brouillon de facture créé depuis le devis ${q.number}.`);
  },
};
