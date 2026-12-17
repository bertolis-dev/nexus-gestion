/**
 * Libellés des pièces de vente imprimées (PDF et aperçu) en français ou en anglais. La langue est un
 * réglage du client (fiche client), modifiable sur chaque pièce. Seule la présentation change : la
 * pièce reste une facture française (mentions obligatoires présentes, traduites) et la facture
 * électronique jointe (XML CII) garde sa structure et ses mentions en français.
 */

export const DOC_LANGS = { fr: 'Français', en: 'Anglais (English)' };

/** Langue d'une pièce : choisie sur la pièce, sinon celle de la fiche du client, sinon le français. */
export function docLang(inv) {
  const lang = inv?.lang || inv?.client?.lang;
  return lang === 'en' ? 'en' : 'fr';
}

const LABELS = {
  fr: {
    titles: {
      invoice: 'FACTURE',
      credit: 'AVOIR',
      deposit: 'FACTURE D’ACOMPTE',
      quote: 'DEVIS',
      order: 'BON DE COMMANDE',
      delivery: 'BON DE LIVRAISON',
    },
    names: {
      invoice: 'Facture',
      credit: 'Avoir',
      deposit: 'Facture d’acompte',
      quote: 'Devis',
      order: 'Bon de commande',
      delivery: 'Bon de livraison',
    },
    number: 'N°',
    date: 'Date',
    dueDate: 'Échéance',
    validUntil: 'Valable jusqu’au',
    plannedDelivery: 'Livraison prévue le',
    deliveredOn: 'Livré le',
    creditOf: (n) => `Avoir sur la facture ${n}`,
    billedTo: 'Facturé à',
    client: 'Client',
    recipient: 'Destinataire',
    delivery: 'Livraison',
    deliveryOn: (d) => `Le ${d}`,
    vatNo: 'N° TVA',
    capital: 'capital',
    label: 'Désignation',
    qty: 'Qté',
    unitPrice: 'Prix unitaire HT',
    vat: 'TVA',
    totalHt: 'Total HT',
    totalTtc: 'Total TTC',
    vatOn: (rate, base) => `TVA ${rate} sur ${base}`,
    depositsPaid: 'Acomptes déjà versés',
    creditAmount: 'Montant de l’avoir',
    totalAmount: 'Montant total',
    acceptTitle: 'Bon pour accord',
    acceptDate: 'Date :',
    acceptSign: 'Nom, signature et cachet du client :',
    netToPay: 'Net à payer',
    payBy: (d) => `À régler au plus tard le ${d}.`,
    transfer: 'Virement',
    payTitle: 'Payer par virement',
    payHint1: 'Scannez ce code avec l’application de votre banque :',
    payHint2: 'bénéficiaire, IBAN, montant et référence sont pré-remplis.',
    discount: (rate) => `Remise ${rate}`,
    page: (i, n) => `page ${i} / ${n}`,
    descriptionTitle: 'Description de la prestation',
    termsTitle: 'Conditions générales de vente',
    termsOf: (n) => `Conditions générales de vente jointes au document ${n}`,
    pdfLang: 'fr-FR',
  },
  en: {
    titles: {
      invoice: 'INVOICE',
      credit: 'CREDIT NOTE',
      deposit: 'DEPOSIT INVOICE',
      quote: 'QUOTE',
      order: 'PURCHASE ORDER',
      delivery: 'DELIVERY NOTE',
    },
    names: {
      invoice: 'Invoice',
      credit: 'Credit note',
      deposit: 'Deposit invoice',
      quote: 'Quote',
      order: 'Purchase order',
      delivery: 'Delivery note',
    },
    number: 'No.',
    date: 'Date',
    dueDate: 'Due date',
    validUntil: 'Valid until',
    plannedDelivery: 'Planned delivery',
    deliveredOn: 'Delivered on',
    creditOf: (n) => `Credit note for invoice ${n}`,
    billedTo: 'Bill to',
    client: 'Customer',
    recipient: 'Ship to',
    delivery: 'Delivery',
    deliveryOn: (d) => `On ${d}`,
    vatNo: 'VAT No.',
    capital: 'share capital',
    label: 'Description',
    qty: 'Qty',
    unitPrice: 'Unit price excl. VAT',
    vat: 'VAT',
    totalHt: 'Total excl. VAT',
    totalTtc: 'Total incl. VAT',
    vatOn: (rate, base) => `VAT ${rate} on ${base}`,
    depositsPaid: 'Deposits already paid',
    creditAmount: 'Credit note amount',
    totalAmount: 'Total amount',
    acceptTitle: 'Accepted',
    acceptDate: 'Date:',
    acceptSign: 'Name, signature and stamp of the client:',
    netToPay: 'Amount due',
    payBy: (d) => `Payment due by ${d}.`,
    transfer: 'Bank transfer',
    payTitle: 'Pay by bank transfer',
    payHint1: 'Scan this code with your banking app:',
    payHint2: 'payee, IBAN, amount and reference are pre-filled.',
    discount: (rate) => `Discount ${rate}`,
    page: (i, n) => `page ${i} of ${n}`,
    descriptionTitle: 'Description of services',
    termsTitle: 'General terms and conditions of sale',
    termsOf: (n) => `General terms and conditions attached to document ${n}`,
    pdfLang: 'en-GB',
  },
};

/**
 * Entreprise en franchise en base de TVA (art. 293 B du CGI) : ni « HT » ni « TTC » sur la pièce, qui
 * ne porte aucune TVA. Libellés neutres (« Prix unitaire », « Total », « Total à payer »).
 */
const FRANCHISE_LABELS = {
  fr: { unitPrice: 'Prix unitaire', totalHt: 'Total', totalTtc: 'Total à payer' },
  en: { unitPrice: 'Unit price', totalHt: 'Total', totalTtc: 'Total due' },
};

/** Libellés d'une langue ('fr' par défaut) ; `franchise` : libellés sans HT ni TTC. */
export function docLabels(lang, { franchise = false } = {}) {
  const base = LABELS[lang] || LABELS.fr;
  return franchise ? { ...base, ...(FRANCHISE_LABELS[lang] || FRANCHISE_LABELS.fr) } : base;
}

/**
 * Pièce d'une entreprise en franchise de TVA : émetteur figé de la pièce émise (sinon l'entreprise),
 * sauf l'avoir d'une facture d'avant la franchise, qui reprend sa TVA (keepVat).
 */
export const isFranchiseDoc = (inv, company) => ((inv?.status === 'issued' && inv.issuer) || company)?.vatRegime === 'franchise' && !inv?.keepVat;

/** Montant en centimes : « 1 234,56 € » en français, « €1,234.56 » en anglais. */
export function docMoney(cents, lang = 'fr') {
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const sep = lang === 'en' ? ',' : ' ';
  const euros = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const decimals = String(abs % 100).padStart(2, '0');
  return lang === 'en' ? `${neg ? '-' : ''}€${euros}.${decimals}` : `${neg ? '-' : ''}${euros},${decimals} €`;
}

/** Date ISO au format JJ/MM/AAAA (usuel en français comme en anglais britannique). */
export const docDate = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/** Taux en points de base : « 5,5 % » ou « 5.5% ». */
export const docRate = (bp, lang = 'fr') => (lang === 'en' ? `${bp / 100}%` : `${String(bp / 100).replace('.', ',')} %`);

/** Quantité : virgule décimale en français, point en anglais. */
export const docQty = (qty, lang = 'fr') => (lang === 'en' ? String(qty) : String(qty).replace('.', ','));

/**
 * Mentions à imprimer : traduites si la pièce est en anglais (figées à l'émission), sinon le texte
 * français. Un avoir ne se paie pas : la mention des pénalités de retard, figée sur les avoirs émis
 * avant sa suppression, n'est pas imprimée.
 */
export function printedMentions(inv) {
  const list = docLang(inv) === 'en' && inv.mentionsEn?.length ? inv.mentionsEn : inv.mentions || [];
  return inv.type === 'credit' ? list.filter((m) => !/retard de paiement|late payment/i.test(m)) : list;
}

/** Remise d'une ligne (« Remise 10 % ») : mention obligatoire sur la pièce (C. com. art. L441-9) ; '' sans remise. */
export const lineDiscount = (line, lang = 'fr') => (line?.discountBp ? docLabels(lang).discount(docRate(line.discountBp, lang)) : '');

/**
 * Forme juridique et capital de l'émetteur (« EURL au capital de 1 000 € », C. com. art. R123-238) ;
 * '' si la forme juridique n'est pas renseignée. Entrepreneur individuel : '' — la mention « EI » est
 * imprimée accolée au nom (C. com. art. L526-22 et R526-27, voir issuerNameParts), jamais sur une
 * ligne seule.
 */
export function legalFormLine(company, lang = 'fr') {
  if (!company?.legalForm || company.legalForm === 'EI') return '';
  if (!company.capital) return company.legalForm;
  return `${company.legalForm} ${lang === 'en' ? 'with share capital of' : 'au capital de'} ${company.capital}`;
}

const NATURES = {
  fr: { biens: 'livraison de biens', services: 'prestation de services', mixte: 'biens et services' },
  en: { biens: 'supply of goods', services: 'supply of services', mixte: 'goods and services' },
};

/** Nature des opérations imprimée (« Nature des opérations : prestation de services ») ; '' si inconnue. */
export function natureLine(nature, lang = 'fr') {
  const label = (NATURES[lang] || NATURES.fr)[nature];
  if (!label) return '';
  return lang === 'en' ? `Nature of transactions: ${label}` : `Nature des opérations : ${label}`;
}

/**
 * Description présentée en liste à points : une ligne saisie = un point ; un texte d'un seul tenant est
 * découpé en phrases. Les puces déjà tapées (« - », « • », « * ») sont retirées pour ne pas être doublées.
 */
export function descriptionPoints(text) {
  const raw = String(text || '')
    .replace(/\r/g, '')
    .trim();
  if (!raw) return [];
  let parts = raw.split('\n');
  if (parts.length === 1) parts = raw.split(/(?<=[.;!?])\s+(?=[\p{Lu}\d«"])/u);
  return parts
    .map((p) =>
      p
        .trim()
        .replace(/^[-•*–—·]\s*/, '')
        .trim(),
    )
    .filter(Boolean);
}
