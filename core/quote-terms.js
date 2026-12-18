/**
 * Conditions de vente et mentions commerciales des devis : réglages de l'entreprise (conditions
 * générales de vente, conditions de paiement, acompte, devis gratuit ou payant, frais de déplacement,
 * assurance des artisans du bâtiment), mentions imprimées (figées à l'émission avec la pièce) et
 * liste de ce qui manque avant d'émettre un devis (signalé, jamais bloquant).
 *
 * Sources (à faire relire par un professionnel : la liste n'est pas exhaustive) :
 *  - arrêté du 2 mars 1990 relatif à la publicité des prix des prestations de dépannage, de réparation
 *    et d'entretien dans le secteur du bâtiment et de l'équipement de la maison (contenu du devis :
 *    date, nom et adresse de l'entreprise, du client, lieu d'exécution, décompte détaillé, frais de
 *    déplacement, caractère gratuit ou payant du devis, durée de validité, date de début et durée) ;
 *  - C. consom. art. L111-1 et L112-1 (information précontractuelle : prix, délai d'exécution) ;
 *    art. L221-5, L221-18 et R221-1 (hors établissement : droit de rétractation de 14 jours et
 *    formulaire type de rétractation) ;
 *  - C. com. art. L441-1 (conditions générales de vente, socle de la négociation commerciale),
 *    art. L441-9 et L441-10 (conditions de paiement, pénalités de retard) ;
 *  - loi n° 96-603 du 5 juillet 1996, art. 22-2 (artisans : assurance professionnelle obligatoire,
 *    coordonnées de l'assureur et couverture géographique sur les devis et factures) ;
 *  - C. com. art. L526-22 et R526-27 (« EI » accolé au nom), R123-237 (SIREN, RCS ou RM).
 */

import { docDate } from './doc-i18n.js?v=ea23db2';
import { addressIncomplete, registrationKindOf } from './company-identity.js?v=ea23db2';

/** Modèle de départ des conditions générales de vente, à adapter et à faire relire. */
export const CGV_TEMPLATE = `CONDITIONS GÉNÉRALES DE VENTE (modèle à adapter et à faire relire par un professionnel du droit)

1. Objet et champ d'application
Les présentes conditions générales de vente s'appliquent à toutes les prestations et ventes conclues par l'entreprise avec ses clients. Toute commande implique l'acceptation sans réserve des présentes conditions, qui prévalent sur tout autre document du client, sauf accord écrit contraire.

2. Devis et commande
Le devis est valable pendant la durée qui y est indiquée. La commande est ferme à réception du devis signé et revêtu de la mention « Bon pour accord » (ou accepté en ligne) et, le cas échéant, de l'acompte demandé. Toute modification demandée par le client après acceptation fait l'objet d'un devis complémentaire.

3. Prix
Les prix sont indiqués en euros, hors taxes et toutes taxes comprises lorsque la TVA est applicable. Ils sont fermes pendant la durée de validité du devis.

4. Délais d'exécution
Les délais sont donnés à titre indicatif, sauf engagement contraire écrit. Un retard raisonnable ne peut justifier l'annulation de la commande ni donner lieu à pénalité, sauf faute de l'entreprise.

5. Conditions de paiement
Les factures sont payables selon les conditions indiquées sur le devis et la facture. Pour les clients professionnels, tout retard de paiement entraîne de plein droit des pénalités au taux de trois fois le taux d'intérêt légal et une indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 du Code de commerce). Aucun escompte n'est accordé pour paiement anticipé.

6. Réserve de propriété
Les biens vendus restent la propriété de l'entreprise jusqu'au paiement intégral du prix.

7. Réception et réclamations
Toute réclamation doit être formulée par écrit dans un délai de huit jours suivant l'exécution de la prestation ou la livraison.

8. Responsabilité et assurance
L'entreprise est tenue d'une obligation de moyens. Le cas échéant, les coordonnées de son assureur professionnel figurent sur le devis et la facture.

9. Droit de rétractation (clients particuliers)
Pour un contrat conclu à distance ou hors établissement, le client particulier dispose d'un délai de quatorze jours pour exercer son droit de rétractation (art. L221-18 du Code de la consommation), sauf exceptions prévues par la loi (art. L221-28).

10. Médiation de la consommation
Le client particulier peut recourir gratuitement au médiateur de la consommation suivant : [nom et coordonnées du médiateur à compléter].

11. Données personnelles
Les données du client sont utilisées pour la gestion de la relation commerciale et conservées pendant la durée légale. Le client dispose d'un droit d'accès, de rectification et d'effacement.

12. Droit applicable et litiges
Les présentes conditions sont soumises au droit français. À défaut d'accord amiable, tout litige relève des tribunaux compétents.`;

/** Formulaire type de rétractation (annexe à l'article R221-1 du Code de la consommation). */
export const WITHDRAWAL_FORM = {
  fr: `FORMULAIRE DE RÉTRACTATION
(Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.)
À l'attention de {entreprise}, {adresse} :
Je/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*) / pour la prestation de services (*) ci-dessous :
Commandé le (*) / reçu le (*) :
Nom du (des) consommateur(s) :
Adresse du (des) consommateur(s) :
Signature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :
Date :
(*) Rayez la mention inutile.`,
  en: `WITHDRAWAL FORM
(Complete and return this form only if you wish to withdraw from the contract.)
To {entreprise}, {adresse}:
I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract of sale of the following goods (*) / for the provision of the following service (*):
Ordered on (*) / received on (*):
Name of consumer(s):
Address of consumer(s):
Signature of consumer(s) (only if this form is notified on paper):
Date:
(*) Delete as appropriate.`,
};

/** Réglages des conditions de vente (Paramètres › Conditions de vente), valeurs par défaut comprises. */
export function salesTerms(company = {}) {
  const s = company.salesTerms || {};
  const pct = Number(s.depositPct);
  return {
    cgv: typeof s.cgv === 'string' ? s.cgv : '',
    attachQuotes: Boolean(s.attachQuotes),
    attachInvoices: Boolean(s.attachInvoices),
    paymentTerms: String(s.paymentTerms || '').trim(),
    depositPct: Number.isFinite(pct) && pct > 0 && pct <= 100 ? Math.round(pct * 100) / 100 : 0,
    quoteFee: s.quoteFee === 'paid' ? 'paid' : s.quoteFee === 'free' ? 'free' : '',
    quoteFeeText: String(s.quoteFeeText || '').trim(),
    travelFees: String(s.travelFees || '').trim(),
    buildingTrade: Boolean(s.buildingTrade),
    insurer: String(s.insurer || '').trim(),
    insuranceContract: String(s.insuranceContract || '').trim(),
    insuranceArea: String(s.insuranceArea || '').trim(),
  };
}

export class SalesTermsError extends Error {}

/** Formulaire des conditions de vente → réglage enregistré (erreur claire si une valeur est invalide). */
export function parseSalesTermsForm(f, checked) {
  const text = (k, max = 300) =>
    String(f[k] ?? '')
      .trim()
      .slice(0, max);
  const cgv = String(f.cgv ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (cgv.length > 30000) throw new SalesTermsError('Conditions générales trop longues : 30 000 caractères au plus.');
  const pctText = text('depositPct', 10).replace(',', '.').replace('%', '').trim();
  const depositPct = pctText ? Number(pctText) : 0;
  if (!Number.isFinite(depositPct) || depositPct < 0 || depositPct > 100) throw new SalesTermsError('Acompte invalide : un pourcentage entre 0 et 100.');
  const attach = checked.has('attachQuotes') || checked.has('attachInvoices');
  if (attach && !cgv)
    throw new SalesTermsError('Rédigez vos conditions générales de vente (ou partez du modèle) avant de les joindre aux devis ou aux factures.');
  return {
    cgv,
    attachQuotes: checked.has('attachQuotes'),
    attachInvoices: checked.has('attachInvoices'),
    paymentTerms: text('paymentTerms'),
    depositPct,
    quoteFee: ['free', 'paid'].includes(f.quoteFee) ? f.quoteFee : '',
    quoteFeeText: text('quoteFeeText'),
    travelFees: text('travelFees'),
    buildingTrade: checked.has('buildingTrade'),
    insurer: text('insurer', 200),
    insuranceContract: text('insuranceContract', 100),
    insuranceArea: text('insuranceArea', 200),
  };
}

/** CGV jointes à cette pièce : choix fait sur la pièce, sinon réglage par type (devis / factures). */
export function termsAttached(inv, company) {
  const t = salesTerms(company);
  if (!t.cgv) return false;
  if (typeof inv.attachTerms === 'boolean') return inv.attachTerms;
  if (inv.type === 'quote') return t.attachQuotes;
  if (!inv.type || inv.type === 'invoice' || inv.type === 'deposit') return t.attachInvoices;
  return false;
}

const TEXTS = {
  fr: {
    free: 'Devis gratuit.',
    paid: (t) => `Devis payant${t ? ` : ${t}` : ''}.`,
    payment: (t) => `Conditions de paiement : ${t}.`,
    paymentDays: (n) => `paiement à ${n} jours à réception de la facture`,
    deposit: (p) => `Acompte de ${String(p).replace('.', ',')} % du montant TTC demandé à l’acceptation du devis.`,
    execution: (t) => `Date de début ou délai d’exécution : ${t}.`,
    executionOn: (d) => `Date d’exécution prévue : ${d}.`,
    travel: (t) => `Frais de déplacement : ${t}.`,
    insurance: (i, c, a) =>
      `Assurance professionnelle : ${i}${c ? `, contrat n° ${c}` : ''}${a ? `, couverture géographique : ${a}` : ''} (loi n° 96-603 du 5 juillet 1996, art. 22-2).`,
    withdrawal:
      'Contrat conclu hors établissement : vous disposez d’un délai de 14 jours à compter de sa conclusion pour exercer votre droit de rétractation, sans avoir à justifier de motif (art. L221-18 du Code de la consommation) ; un formulaire de rétractation est joint.',
    terms: 'Conditions générales de vente jointes.',
    termsQuote: 'Conditions générales de vente jointes : leur acceptation fait partie du bon pour accord.',
  },
  en: {
    free: 'This quote is free of charge.',
    paid: (t) => `This quote is chargeable${t ? `: ${t}` : ''}.`,
    payment: (t) => `Payment terms: ${t}.`,
    paymentDays: (n) => `payment within ${n} days of receipt of the invoice`,
    deposit: (p) => `A deposit of ${p}% of the total amount (incl. VAT) is required upon acceptance of the quote.`,
    execution: (t) => `Start date or completion time: ${t}.`,
    executionOn: (d) => `Planned completion date: ${d}.`,
    travel: (t) => `Travel costs: ${t}.`,
    insurance: (i, c, a) => `Professional insurance: ${i}${c ? `, policy No. ${c}` : ''}${a ? `, geographical coverage: ${a}` : ''}.`,
    withdrawal:
      'Off-premises contract: you have 14 days from its conclusion to withdraw without giving any reason (Article L221-18 of the French Consumer Code); a withdrawal form is attached.',
    terms: 'General terms and conditions of sale attached.',
    termsQuote: 'General terms and conditions of sale attached: accepting the quote includes accepting them.',
  },
};

/** Pièces qui portent l'assurance professionnelle d'un artisan du bâtiment : devis, factures et acomptes. */
const insuredDoc = (inv) => ['quote', 'invoice', 'deposit'].includes(inv.type || 'invoice');

/** Vente hors établissement à un particulier (droit de rétractation) : choisie sur le devis. */
export const offPremises = (inv) => Boolean(inv.offPremises) && inv.client?.type === 'B2C';

/**
 * Mentions commerciales imprimées sur un devis (et, sur une facture, l'assurance d'un artisan du bâtiment
 * et la mention des CGV jointes), dans la langue de la pièce ; seules les informations renseignées sont imprimées.
 */
export function commercialMentions(inv, company, lang = 'fr') {
  const t = TEXTS[lang] || TEXTS.fr;
  const s = salesTerms(company);
  const m = [];
  // Artisans du bâtiment : assurance professionnelle sur les devis et sur les factures (loi n° 96-603, art. 22-2).
  const insured = s.buildingTrade && s.insurer && insuredDoc(inv);
  const insurance = insured ? t.insurance(s.insurer, s.insuranceContract, s.insuranceArea) : '';
  if (inv.type === 'quote') {
    if (s.quoteFee === 'free') m.push(t.free);
    else if (s.quoteFee === 'paid') m.push(t.paid(s.quoteFeeText));
    const days = Number(company.paymentTermsDays) || 0;
    const pay = s.paymentTerms || (days ? t.paymentDays(days) : '');
    if (pay) m.push(t.payment(pay));
    if (s.depositPct) m.push(t.deposit(s.depositPct));
    if (String(inv.executionDelay || '').trim()) m.push(t.execution(String(inv.executionDelay).trim()));
    else if (inv.deliveryDate) m.push(t.executionOn(docDate(inv.deliveryDate)));
    if (s.travelFees) m.push(t.travel(s.travelFees));
    if (insured) m.push(insurance);
    if (offPremises(inv)) m.push(t.withdrawal);
  } else if (insured) m.push(insurance);
  if (termsAttached(inv, company)) m.push(inv.type === 'quote' ? t.termsQuote : t.terms);
  return m;
}

/**
 * Ce qui manque avant d'émettre (devis surtout), selon le profil de l'entreprise : liste de
 * { level: 'obligatoire' | 'conseil', message, href }. Jamais bloquant : l'émission reste possible.
 */
export function quoteChecklist(inv, company) {
  const out = [];
  const s = salesTerms(company);
  const add = (level, message, href = '') => out.push({ level, message, href });
  const c = inv.client || {};
  if (addressIncomplete(company)) add('obligatoire', 'Votre adresse est incomplète : indiquez le code postal et la ville.', '#/parametres/entreprise');
  if (c.name && addressIncomplete(c, c.country)) add('obligatoire', 'L’adresse du client est incomplète : indiquez son code postal et sa ville.');
  if (!registrationKindOf(company).kind)
    add('conseil', 'Précisez votre immatriculation (RCS, registre national des entreprises / RM, ou aucune).', '#/parametres/entreprise');
  if (s.buildingTrade && !s.insurer && insuredDoc(inv))
    add(
      'obligatoire',
      'Artisan du bâtiment : indiquez votre assurance professionnelle (assureur, contrat, couverture géographique).',
      '#/parametres/conditions',
    );
  if (inv.type !== 'quote') return out;
  if (!String(inv.executionDelay || '').trim() && !inv.deliveryDate)
    add('obligatoire', 'Indiquez la date de début ou le délai d’exécution de la prestation (champ « Délai d’exécution » ou date d’exécution).');
  if (!s.quoteFee)
    add(
      'conseil',
      'Précisez si vos devis sont gratuits ou payants (obligatoire pour les travaux de dépannage, réparation et entretien).',
      '#/parametres/conditions',
    );
  if (!s.paymentTerms && !company.paymentTermsDays) add('conseil', 'Indiquez vos conditions de paiement.', '#/parametres/conditions');
  if (c.type === 'B2C' && !inv.offPremises)
    add(
      'conseil',
      'Client particulier : si le devis est signé chez lui (hors établissement) ou à distance, cochez « Vente hors établissement » pour l’informer de son droit de rétractation de 14 jours.',
    );
  if (!s.cgv) add('conseil', 'Vous pouvez joindre vos conditions générales de vente (Paramètres › Conditions de vente).', '#/parametres/conditions');
  return out;
}
