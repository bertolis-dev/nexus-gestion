/**
 * Actions du devis complet : envoi du devis au client (par Nexus si l'envoi d'e-mails et la migration
 * 0041 sont en service, avec le lien de signature ; sinon par la messagerie, PDF à joindre ; simulé en
 * démonstration), marquage accepté / refusé à la main, cases du formulaire (CGV jointes, vente hors
 * établissement), filtre de la liste des devis, réglages des conditions de vente.
 */

import { markQuote, recordQuoteSent, unmarkQuote } from '../../core/quote-status.js?v=ea23db2';
import { CGV_TEMPLATE, SalesTermsError, parseSalesTermsForm } from '../../core/quote-terms.js?v=ea23db2';
import { invoiceEmail } from '../../core/reminders.js?v=ea23db2';
import { DEFAULT_DOC_COLOR, isDocColor } from '../../core/doc-colors.js?v=ea23db2';
import * as cloud from '../cloud.js?v=ea23db2';
import { explainEmailError } from '../email-errors.js?v=ea23db2';
import { invoicePdf, pdfFileName } from '../facturx-ui.js?v=ea23db2';
import { render } from '../render.js?v=ea23db2';
import { cloudState, eur, frDate, today, ui, ws } from '../state.js?v=ea23db2';
import { download, save, toast } from '../store.js?v=ea23db2';
import { serverReady, signatureUrl } from '../ventes-server.js?v=ea23db2';
import { emailReadyNow } from '../sync-ui.js?v=ea23db2';

/** Envoi enregistré dans l'historique du devis (cycle de vie, synchronisé). */
function logSent(id, detail) {
  recordQuoteSent(ws.book, id, { date: today(), detail });
  save();
  render();
}

/** Lien de signature pour un e-mail préparé dans la messagerie (si la signature en ligne est en service). */
async function signatureLinkFor(inv) {
  if (!serverReady('signatures') || !['dirigeant', 'expert'].includes(cloudState.role || 'dirigeant') || inv.dueDate < today()) return null;
  if (ui.quoteAcceptances?.[inv.id]) return null;
  try {
    const r = await cloud.createQuoteSignature(inv.id);
    return { url: signatureUrl(r.token), expiresAt: r.expires_at };
  } catch {
    return null;
  }
}

/** Envoi du devis au client : Nexus (Brevo) si en service, démonstration simulée, sinon messagerie. */
export async function sendQuote(id) {
  const inv = ws.book.get(id);
  let pdf;
  try {
    pdf = await invoicePdf(inv, ws.company);
  } catch (err) {
    return toast(`PDF impossible : ${err.message}`, true);
  }
  const name = pdfFileName(inv);
  const email = invoiceEmail(ws, inv);
  if (!ui.demo && serverReady('quoteEmail') && email && (await emailReadyNow())) {
    try {
      const r = await cloud.rpc('send_quote_email', { p_invoice: inv.id, p_pdf: cloud.toBase64(new Uint8Array(pdf)), p_pdf_name: name, p_link: true });
      if (!r.ok) return toast(`Le devis n’est pas parti. ${explainEmailError(r.detail)}`, true);
      ui.emails = null;
      logSent(inv.id, `par e-mail (Nexus) à ${r.recipient}${r.link ? ', avec le lien de signature en ligne' : ''}`);
      return toast(
        `Devis envoyé par e-mail à ${r.recipient}, PDF joint${inv.terms ? ' (CGV comprises)' : ''}${r.link ? ', avec le lien pour l’accepter en ligne' : r.link_reason ? ` — sans lien de signature : ${r.link_reason}` : ''}.`,
      );
    } catch (err) {
      return toast(`Le devis n’est pas parti. ${explainEmailError(cloud.friendly(err))}`, true);
    }
  }
  // Démonstration : client fictif ; rien ne part, l'envoi est simulé (PDF téléchargé pour le voir).
  if (ui.demo) {
    download(name, pdf, 'application/pdf');
    logSent(inv.id, `démonstration : envoi simulé${email ? ` à ${email}` : ''}`);
    return toast('Démonstration : aucun e-mail ne part, l’envoi est simulé. Le PDF du devis est téléchargé pour que vous le voyiez.');
  }
  // Messagerie de l'utilisateur : PDF téléchargé (ou partagé), message prêt avec le lien de signature si possible.
  const link = await signatureLinkFor(inv);
  const subject = `Devis ${inv.number} — ${ws.company.name}`;
  const body = `Bonjour,\n\nVeuillez trouver ci-joint le devis ${inv.number} d'un montant de ${eur(inv.totals.totalTtc)}, valable jusqu'au ${frDate(inv.dueDate)}.${inv.terms ? '\nNos conditions générales de vente figurent à la fin du devis.' : ''}${
    link
      ? `\n\nVous pouvez le consulter et l'accepter en ligne (« bon pour accord ») à cette adresse :\n${link.url}\nLien personnel valable jusqu'au ${frDate(link.expiresAt.slice(0, 10))}.`
      : '\n\nPour l’accepter, renvoyez-le daté et signé avec la mention « Bon pour accord ».'
  }\n\nCordialement,\n${ws.company.name}`;
  if (!email) toast('Ce client n’a pas d’adresse e-mail : complétez sa fiche pour l’envoi direct. Votre messagerie s’ouvre à la place.', true);
  const file = new File([pdf], name, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: subject, text: body });
      logSent(inv.id, `partagé depuis l’appareil${link ? ', avec le lien de signature' : ''}`);
      return toast('Devis partagé.');
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  download(name, pdf, 'application/pdf');
  location.href = `mailto:${email ? encodeURIComponent(email) : ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  logSent(inv.id, `préparé dans votre messagerie${email ? ` pour ${email}` : ''} (PDF à joindre)${link ? ', avec le lien de signature' : ''}`);
  toast(`${name} est téléchargé : joignez-le au message qui s’ouvre.`);
}

export const actionsTable = {
  'quote-send': async ({ id }) => {
    if (ui.sending) return;
    ui.sending = true;
    try {
      await sendQuote(id);
    } finally {
      ui.sending = false;
    }
  },
  'quote-mark': async ({ id, index }) => {
    ui.quoteMark = { id, status: index === 'refused' ? 'refused' : 'accepted' };
    render();
    requestAnimationFrame(() => document.querySelector('form[data-form="quote-mark"] input[name="date"]')?.focus());
  },
  'quote-mark-cancel': async () => {
    ui.quoteMark = null;
    render();
  },
  'quote-unmark': async ({ id }) => {
    if (!confirm('Annuler le marquage de ce devis ? Il redevient « en attente » (l’historique garde la trace du marquage).')) return;
    try {
      unmarkQuote(ws.book, id, { date: today() });
      save();
      render();
      toast('Marquage annulé : le devis est de nouveau en attente.');
    } catch (err) {
      toast(err.message, true);
    }
  },
  'cgv-template': async () => {
    const area = document.querySelector('form[data-form="sales-terms"] textarea[name="cgv"]');
    if (!area) return;
    if (area.value.trim() && !confirm('Remplacer le texte actuel par le modèle de Nexus ?')) return;
    area.value = CGV_TEMPLATE;
    area.focus();
    toast('Modèle inséré : adaptez-le à votre activité et faites-le relire, puis enregistrez.');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const el = e.target;
    // Cases du formulaire de pièce (sans attribut name : la saisie libre ne les écrase pas).
    if (el.dataset?.draftFlag && ui.draft) {
      ui.draft[el.dataset.draftFlag] = el.checked;
      render();
      return;
    }
    if (el.dataset?.quoteFilter !== undefined) {
      ui.quoteFilter = el.value;
      render();
    }
  });
  document.addEventListener('submit', (e) => {
    const form = e.target;
    const kind = form.dataset?.form;
    if (kind !== 'quote-mark' && kind !== 'sales-terms') return;
    e.preventDefault();
    const fd = new FormData(form);
    const f = Object.fromEntries(fd);
    if (kind === 'quote-mark') {
      try {
        markQuote(ws.book, f.id, { status: f.status, date: f.date, reason: f.reason || '', acceptance: ui.quoteAcceptances?.[f.id] || null });
        ui.quoteMark = null;
        save();
        render();
        toast(f.status === 'refused' ? 'Devis marqué refusé.' : 'Devis marqué accepté : vous pouvez établir la facture.');
      } catch (err) {
        toast(err.message, true);
      }
      return;
    }
    const checked = new Set(['attachQuotes', 'attachInvoices', 'buildingTrade'].filter((k) => fd.has(k)));
    try {
      ws.company.salesTerms = parseSalesTermsForm(f, checked);
    } catch (err) {
      if (err instanceof SalesTermsError) return toast(err.message, true);
      throw err;
    }
    // Couleur par défaut des nouvelles pièces (le bleu marine historique n'est pas enregistré).
    if (isDocColor(f.docColorDefault) && f.docColorDefault !== DEFAULT_DOC_COLOR) ws.company.docColor = f.docColorDefault;
    else delete ws.company.docColor;
    save();
    render();
    toast('Conditions de vente enregistrées : elles s’appliquent aux prochains devis et factures émis.');
  });
}
