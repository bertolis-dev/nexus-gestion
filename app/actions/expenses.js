/**
 * Écran « expenses ».
 */

import { purchaseLinesFrom } from '../../core/einvoice-in.js?v=db4e67d';
import { MAX_AMOUNT_CENTS, TOO_HIGH, parseEuros } from '../../core/money.js?v=db4e67d';
import * as cloud from '../cloud.js?v=db4e67d';
import { render } from '../render.js?v=db4e67d';
import { eur, ui, ws } from '../state.js?v=db4e67d';
import { save, toast } from '../store.js?v=db4e67d';
import { attachReceipt } from '../views/expenses.js?v=db4e67d';
import { saveNexusRhImport } from '../views/nexusrh-import.js?v=db4e67d';

/**
 * Dépense enregistrée depuis le formulaire. Ventilation lue sur la pièce (plusieurs taux de TVA) :
 * une ligne par taux, avec la TVA exacte du ticket ; sinon une seule ligne saisie TTC.
 */
function addPurchaseFrom(data, split, opts) {
  if (!split) return ws.addPurchase(data, opts);
  const { categoryId, ttc: _ttc, vatRateBp: _rate, ...rest } = data;
  return ws.addPurchaseLines({ ...rest, lines: split.map((l) => ({ categoryId, ht: l.base, vat: l.vat, vatRateBp: l.rateBp })) }, opts);
}

/** Formulaire « Ajouter une dépense » (saisi à la main ou pré-rempli par la lecture d'une photo). */
export function purchaseSubmit(form, fd, f) {
  const chosen = fd.get('document');
  const ocr = ui.pendingPurchase?.ocr;
  // Justificatif : le fichier choisi dans le champ, sinon la photo ou le PDF lu par l'OCR.
  const file = chosen && chosen.size ? chosen : ocr?.file || null;
  ui.pendingPurchase = { form: { ...f, document: undefined, ocrSplit: undefined }, file, ocr };
  try {
    const data = {
      supplier: { name: f.supplier.trim() },
      date: f.date,
      number: f.number.trim(),
      categoryId: f.categoryId,
      ttc: parseEuros(f.ttc),
      vatRateBp: Number(f.vatRateBp ?? 0),
      documentName: file ? file.name : '',
      type: f.docType === 'credit' ? 'credit' : 'invoice',
      reverseCharge: fd.has('reverseCharge'),
    };
    if (form.querySelector('[name="vatOnDebits"]')) data.supplier.vatOnDebits = fd.has('vatOnDebits');
    if (!data.supplier.name) throw new Error('Indiquez le fournisseur.');
    if (!data.date) throw new Error('Indiquez la date de la facture.');
    if (data.ttc <= 0) throw new Error('Le montant doit être positif.');
    if (!Number.isSafeInteger(data.ttc) || data.ttc > MAX_AMOUNT_CENTS) throw new Error(TOO_HIGH);
    const split = fd.has('ocrSplit') && ocr?.vatLines.length > 1 && !data.reverseCharge ? ocr.vatLines : null;
    if (split && split.reduce((s, l) => s + l.base + l.vat, 0) !== data.ttc)
      throw new Error('Le montant TTC ne correspond plus à la ventilation par taux lue sur la pièce : corrigez le montant ou décochez la ventilation.');
    Object.assign(ui.pendingPurchase, { data, split });
    const res = addPurchaseFrom(data, split);
    if (!res.purchase) {
      ui.pendingPurchase.duplicates = res.duplicates;
      return render();
    }
    if (fd.has('toRebill')) ws.markToRebill(res.purchase.id);
    ui.pendingPurchase = null;
    save();
    render();
    toast('Dépense enregistrée.');
    attachReceipt(res.purchase, file);
  } catch (err) {
    ui.pendingPurchase.error = err.message.startsWith('Montant invalide') ? 'Le montant saisi n’est pas valide (exemple : 49,90).' : err.message;
    render();
  }
}

/** Actions « expenses » : data-action → fonction. */
/** Lignes de la facture d'acompte importée du même fournisseur dont le TTC égale l'acompte déduit (sinon null). */
function depositLinesFor(inv) {
  if (!inv.prepaid || inv.type === 'deposit') return null;
  const dep = ws.purchases.find((p) => p.einvoice?.deposit && p.supplier.name === inv.seller.name && p.totalTtc === inv.prepaid);
  return dep ? dep.lines : null;
}

export const actionsTable = {
  'nexusrh-save': () => saveNexusRhImport(),
  'nexusrh-cancel': async () => {
    ui.nexusRh = null;
    return render();
  },
  'purchase-force': async () => {
    const res = addPurchaseFrom(ui.pendingPurchase.data, ui.pendingPurchase.split, { force: true });
    const pendingFile = ui.pendingPurchase.file;
    if (res.purchase && ui.pendingPurchase.form?.toRebill) ws.markToRebill(res.purchase.id);
    ui.pendingPurchase = null;
    if (res.purchase) attachReceipt(res.purchase, pendingFile);
    save();
    render();
    return toast(res.purchase ? 'Dépense enregistrée.' : 'Enregistrement impossible.', !res.purchase);
  },
  'purchase-cancel': async () => {
    ui.pendingPurchase = null;
    return render();
  },
  'expenses-tab': async ({ el }) => {
    ui.expensesTab = el.dataset.tab;
    return render();
  },
  'einvoice-in-save': async () => {
    const { inv, file, duplicates } = ui.pendingEinvoice;
    const categoryId = document.querySelector('[data-einvoice-cat]').value;
    const data = {
      supplier: { name: inv.seller.name, siren: inv.seller.siren, country: inv.seller.country },
      date: inv.issueDate,
      number: inv.number,
      documentName: file.name,
      lines: purchaseLinesFrom(inv, categoryId, depositLinesFor(inv)),
      type: inv.type === 'credit' ? 'credit' : 'invoice',
      einvoice: { format: inv.format, totalTtc: inv.totalTtc, ...(inv.type === 'deposit' ? { deposit: true } : {}) },
    };
    const res = ws.addPurchaseLines(data, { force: Boolean(duplicates?.length) });
    if (!res.purchase) {
      ui.pendingEinvoice.duplicates = res.duplicates;
      return render();
    }
    ui.pendingEinvoice = ui.pendingEinvoices.shift() || null;
    save();
    render();
    if (inv.prepaid && inv.type !== 'deposit')
      toast(`Facture finale : l’acompte déjà facturé (${eur(inv.prepaid)}) est retiré pour ne pas le compter deux fois.`);
    else if (res.purchase.totalTtc !== inv.totalTtc)
      toast(
        `Dépense enregistrée, mais le total recalculé (${eur(res.purchase.totalTtc)}) diffère de la facture (${eur(inv.totalTtc)}) : vérifiez la catégorie.`,
        true,
      );
    else toast('Facture électronique enregistrée en dépense.');
    attachReceipt(res.purchase, file);
    return;
  },
  'einvoice-in-cancel': async () => {
    ui.pendingEinvoice = ui.pendingEinvoices.shift() || null;
    return render();
  },
  'receipt-open': async ({ el }) => {
    try {
      window.open(await cloud.receiptUrl(el.dataset.path), '_blank', 'noopener');
    } catch (err) {
      toast(`Justificatif indisponible : ${cloud.friendly(err)}`, true);
    }
    return;
  },
};
