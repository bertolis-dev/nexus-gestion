/**
 * Mentions légales imprimées automatiquement sur les pièces de vente, en français (texte légal,
 * conservé dans la pièce émise et repris dans la facture électronique) ou en anglais (document
 * destiné à un client étranger : mêmes mentions, traduites). Réexporté par core/invoices.js.
 */

import { tradeZone } from './countries.js?v=6eebe11';
import { isVatExempt, operationNature } from './invoices.js?v=6eebe11';
import { commercialMentions } from './quote-terms.js?v=6eebe11';

export const FRANCHISE_MENTION = 'TVA non applicable, art. 293 B du CGI';
export const LATE_PAYMENT_MENTION =
  "En cas de retard de paiement : pénalités au taux de 3 fois le taux d'intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 du Code de commerce). Pas d'escompte pour paiement anticipé.";

/** Textes des mentions, par langue de la pièce. */
const TEXTS = {
  fr: {
    franchise: FRANCHISE_MENTION,
    debits: 'Option pour le paiement de la TVA d’après les débits',
    euGoods: 'Exonération de TVA, art. 262 ter I du CGI (livraison intracommunautaire)',
    euServices: 'Autoliquidation — art. 283-2 du CGI / art. 196 de la directive 2006/112/CE',
    exportGoods: 'Exonération de TVA, art. 262 I du CGI (exportation hors de l’Union européenne)',
    outsideServices: 'TVA non applicable, art. 259-1 du CGI (prestation réalisée hors de France)',
    quote: (until) => `Devis valable jusqu'au ${until}. Bon pour accord : date et signature du client.`,
    late: LATE_PAYMENT_MENTION,
    quoteRef: (n) => `Selon devis ${n}`,
    orderRef: (n) => `Selon bon de commande ${n}`,
    deliveryRefs: (list) => `Bon${list.length > 1 ? 's' : ''} de livraison ${list.join(', ')}`,
    clientRef: (r) => `Votre référence de commande : ${r}`,
    saleRef: (n) => `Facture du ticket de caisse ${n}, réglé à la vente`,
    receipt: 'Marchandises reçues conformes — date, nom et signature du destinataire :',
  },
  en: {
    franchise: 'VAT exempt – Article 293 B of the French CGI',
    debits: 'VAT payable on debits (option exercised)',
    euGoods: 'VAT exempt intra-Community supply – Article 262 ter I of the French CGI / Article 138 of Directive 2006/112/EC',
    euServices: 'Reverse charge – Article 196 of Directive 2006/112/EC',
    exportGoods: 'VAT exempt export outside the European Union – Article 262 I of the French CGI',
    outsideServices: 'VAT not applicable – Article 259-1 of the French CGI (service supplied outside France)',
    quote: (until) => `Quote valid until ${until}. Accepted: client's date and signature.`,
    late: 'In case of late payment: penalties at three times the French legal interest rate and a fixed indemnity of €40 for recovery costs (Article L441-10 of the French Commercial Code). No discount for early payment.',
    quoteRef: (n) => `As per quote ${n}`,
    orderRef: (n) => `As per purchase order ${n}`,
    deliveryRefs: (list) => `Delivery note${list.length > 1 ? 's' : ''} ${list.join(', ')}`,
    clientRef: (r) => `Your order reference: ${r}`,
    saleRef: (n) => `Invoice for till receipt ${n}, paid at the time of sale`,
    receipt: 'Goods received in good order — date, name and signature of the recipient:',
  },
};

const frDate = (iso) =>
  String(iso || '')
    .split('-')
    .reverse()
    .join('/');

/** Mentions légales imprimées automatiquement selon le contexte (`lang` : 'fr' par défaut, ou 'en'). */
export function legalMentions(invoice, company, { lang = 'fr' } = {}) {
  const t = TEXTS[lang] || TEXTS.fr;
  const m = [];
  if (company.vatRegime === 'franchise' && !invoice.keepVat) m.push(t.franchise);
  // Option pour les débits : sans objet pour une entreprise en franchise, qui ne facture pas de TVA.
  if (company.vatOnDebits && company.vatRegime !== 'franchise') m.push(t.debits);
  const c = invoice.client || {};
  const zone = tradeZone(c.country);
  const nature = operationNature(invoice.lines || []);
  if (company.vatRegime !== 'franchise' && zone !== 'FR' && (c.type !== 'B2C' || isVatExempt(invoice, company))) {
    const goods = nature !== 'services';
    const services = nature !== 'biens';
    if (zone === 'UE') {
      if (goods) m.push(t.euGoods);
      if (services) m.push(t.euServices);
    } else {
      if (goods) m.push(t.exportGoods);
      if (services && c.type !== 'B2C') m.push(t.outsideServices);
    }
  }
  if (invoice.type === 'quote') m.push(t.quote(frDate(invoice.dueDate)));
  // Bon de commande et bon de livraison : pas de conditions de paiement (ce ne sont pas des factures).
  // Avoir : la mention reste dans les données (notes PMD/AAB de la facture électronique) mais n'est pas imprimée (printedMentions).
  else if (invoice.type !== 'order' && invoice.type !== 'delivery' && c.type !== 'B2C') m.push(t.late);
  if (invoice.clientRef) m.push(t.clientRef(invoice.clientRef));
  if (invoice.quoteRef) m.push(t.quoteRef(invoice.quoteRef));
  if (invoice.orderRef) m.push(t.orderRef(invoice.orderRef));
  if (invoice.deliveryRefs?.length) m.push(t.deliveryRefs(invoice.deliveryRefs));
  if (invoice.saleRef) m.push(t.saleRef(invoice.saleRef));
  if (invoice.type === 'delivery') m.push(t.receipt);
  // Devis : conditions commerciales renseignées (paiement, acompte, délai, assurance, rétractation…) ;
  // devis et factures : mention des conditions générales de vente jointes (core/quote-terms.js).
  m.push(...commercialMentions(invoice, company, lang));
  return m;
}
