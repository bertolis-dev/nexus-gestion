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
    netToPay: 'Net à payer',
    payBy: (d) => `À régler au plus tard le ${d}.`,
    transfer: 'Virement',
    payTitle: 'Payer par virement',
    payHint1: 'Scannez ce code avec l’application de votre banque :',
    payHint2: 'bénéficiaire, IBAN, montant et référence sont pré-remplis.',
    discount: (rate) => `Remise ${rate}`,
    page: (i, n) => `page ${i} / ${n}`,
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
    netToPay: 'Amount due',
    payBy: (d) => `Payment due by ${d}.`,
    transfer: 'Bank transfer',
    payTitle: 'Pay by bank transfer',
    payHint1: 'Scan this code with your banking app:',
    payHint2: 'payee, IBAN, amount and reference are pre-filled.',
    discount: (rate) => `Discount ${rate}`,
    page: (i, n) => `page ${i} of ${n}`,
    pdfLang: 'en-GB',
  },
};

/** Libellés d'une langue ('fr' par défaut). */
export const docLabels = (lang) => LABELS[lang] || LABELS.fr;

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

/** Mentions à imprimer : traduites si la pièce est en anglais (figées à l'émission), sinon le texte français. */
export const printedMentions = (inv) => (docLang(inv) === 'en' && inv.mentionsEn?.length ? inv.mentionsEn : inv.mentions || []);
