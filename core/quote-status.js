/**
 * Statut d'un devis émis : en attente, accepté, refusé, expiré, facturé. L'acceptation vient de la
 * signature en ligne ou de l'espace client (quote_acceptances, jamais modifiée) ou d'un marquage à la
 * main (réponse par e-mail, devis signé sur papier) ; un refus se marque à la main. Le marquage manuel
 * et les envois du devis sont rangés dans le cycle de vie existant (book.lifecycle → table
 * invoice_events, ajout seul, statut texte libre côté serveur) : annuler un marquage ajoute un
 * événement « devis_annule » qui le neutralise, l'historique reste complet.
 */

import { InvoiceError } from './invoices.js?v=db4e67d';

/** Événements de cycle de vie propres aux devis. */
export const QUOTE_EVENTS = {
  devis_accepte: { label: 'Marqué accepté' },
  devis_refuse: { label: 'Marqué refusé' },
  devis_annule: { label: 'Marquage annulé' },
  devis_envoye: { label: 'Envoyé au client' },
};

/** Statuts affichés (liste des devis, fiche) et leur couleur. */
export const QUOTE_STATUS = {
  pending: { label: 'En attente', tone: 'info' },
  accepted: { label: 'Accepté', tone: 'success' },
  refused: { label: 'Refusé', tone: 'danger' },
  expired: { label: 'Expiré', tone: 'muted' },
  invoiced: { label: 'Facturé', tone: 'primary' },
};

const eventsOf = (book, id) => book.lifecycle?.[id] || [];

/** Dernier marquage manuel encore valable (accepté ou refusé), ou null s'il a été annulé. */
export function manualDecision(book, id) {
  const last = [...eventsOf(book, id)].reverse().find((e) => ['devis_accepte', 'devis_refuse', 'devis_annule'].includes(e.status));
  return last && last.status !== 'devis_annule' ? last : null;
}

/** Facture qui reprend le devis (brouillon compris), ou null. */
export const invoiceOfQuote = (book, inv) => (inv.number ? book.invoices.find((i) => i.type === 'invoice' && i.quoteRef === inv.number) || null : null);

/**
 * Statut d'un devis émis : { key, label, tone, date, by, detail, source } — source « en ligne »,
 * « manuel » ou null. Facturé l'emporte, puis l'acceptation en ligne, puis le marquage manuel, puis
 * l'expiration (date de validité passée).
 */
export function quoteState(book, inv, { acceptance = null, today } = {}) {
  const make = (key, extra = {}) => ({ key, ...QUOTE_STATUS[key], date: null, by: null, detail: '', source: null, ...extra });
  if (invoiceOfQuote(book, inv)) return make('invoiced', { source: acceptance ? 'en ligne' : manualDecision(book, inv.id) ? 'manuel' : null });
  if (acceptance) return make('accepted', { date: String(acceptance.at || '').slice(0, 10), by: acceptance.by, source: 'en ligne' });
  const d = manualDecision(book, inv.id);
  if (d) return make(d.status === 'devis_accepte' ? 'accepted' : 'refused', { date: d.date, detail: d.detail || '', source: 'manuel' });
  if (today && inv.dueDate && inv.dueDate < today) return make('expired');
  return make('pending');
}

function append(book, inv, event) {
  const events = (book.lifecycle[inv.id] ||= []);
  // Un statut identique (même date, même détail) est ignoré par la base (renvoi) : on le distingue.
  let detail = event.detail;
  for (let n = 2; events.some((e) => e.status === event.status && e.date === event.date && e.detail === detail); n++) detail = `${event.detail} (${n})`;
  const e = { ...event, detail, source: 'manuel' };
  events.push(e);
  return e;
}

function issuedQuote(book, id) {
  const inv = book.get(id);
  if (inv.type !== 'quote' || inv.status !== 'issued') throw new InvoiceError('Seul un devis émis se marque accepté ou refusé.');
  return inv;
}

/** Marque un devis accepté ou refusé à la main (date, motif facultatif). */
export function markQuote(book, id, { status, date, reason = '', acceptance = null }) {
  if (!['accepted', 'refused'].includes(status)) throw new InvoiceError(`Statut de devis inconnu : ${status}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new InvoiceError('Indiquez la date de la réponse du client.');
  const inv = issuedQuote(book, id);
  if (invoiceOfQuote(book, inv)) throw new InvoiceError('Ce devis est déjà facturé.');
  if (acceptance) throw new InvoiceError('Ce devis a été accepté en ligne par le client : son acceptation ne se modifie pas.');
  if (manualDecision(book, id)) throw new InvoiceError('Annulez d’abord le marquage actuel.');
  return append(book, inv, { status: status === 'accepted' ? 'devis_accepte' : 'devis_refuse', date, detail: String(reason).trim().slice(0, 300) });
}

/** Annule le marquage manuel (le devis redevient en attente, ou expiré). */
export function unmarkQuote(book, id, { date }) {
  const inv = issuedQuote(book, id);
  const d = manualDecision(book, id);
  if (!d) throw new InvoiceError('Ce devis n’est marqué ni accepté ni refusé.');
  if (invoiceOfQuote(book, inv)) throw new InvoiceError('Ce devis est déjà facturé.');
  return append(book, inv, { status: 'devis_annule', date, detail: d.status === 'devis_accepte' ? 'acceptation annulée' : 'refus annulé' });
}

/** Envoi du devis au client (e-mail par Nexus, messagerie, démonstration) inscrit à son historique. */
export function recordQuoteSent(book, id, { date, detail }) {
  const inv = book.get(id);
  if (inv.type !== 'quote' || inv.status !== 'issued') throw new InvoiceError('Seul un devis émis s’envoie au client.');
  return append(book, inv, { status: 'devis_envoye', date, detail: String(detail || '').slice(0, 300) });
}

/** Historique du devis (envois, marquages), dans l'ordre. */
export const quoteHistory = (book, id) => eventsOf(book, id).filter((e) => QUOTE_EVENTS[e.status]);
