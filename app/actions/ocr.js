/**
 * Lecture d'une facture ou d'un ticket par photo (OCR) pour pré-remplir « Ajouter une dépense ».
 * Moteur (app/ocr.js, plusieurs mégaoctets) importé seulement quand l'utilisateur choisit un fichier.
 * Un PDF qui contient déjà une facture électronique (Factur-X) est lu par son XML, pas par l'OCR.
 */

import { extractInvoice, suggestExpenseCategory } from '../../core/ocr-extract.js?v=bf23008';
import { formatDecimalComma } from '../../core/money.js?v=bf23008';
import { readReceivedInvoices } from '../received-invoices.js?v=bf23008';
import { render } from '../render.js?v=bf23008';
import { today, ui, ws } from '../state.js?v=bf23008';
import { toast } from '../store.js?v=bf23008';
import { markOf } from '../views/ocr-fill.js?v=bf23008';

/** Met à jour la barre de progression sans redessiner l'écran (la saisie en cours n'est pas touchée). */
function showProgress({ ratio, label }) {
  if (!ui.ocr?.running) return;
  Object.assign(ui.ocr, { ratio, label });
  const bar = document.querySelector('[data-ocr-progress]');
  if (bar) {
    bar.value = Math.round(ratio * 100);
    bar.textContent = `${Math.round(ratio * 100)} %`;
  }
  const text = document.querySelector('[data-ocr-label]');
  if (text && text.textContent !== label) text.textContent = label;
}

/** Valeurs déjà saisies dans le formulaire (gardées quand la lecture ne trouve pas le champ). */
function currentForm() {
  const form = document.querySelector('form[data-form="purchase"]');
  if (!form) return ui.pendingPurchase?.form || {};
  const { document: _doc, ocrSplit: _split, ...values } = Object.fromEntries(new FormData(form));
  return values;
}

/** Formulaire pré-rempli et marquage des champs d'après le résultat de la lecture. */
export function prefill(result, form) {
  const out = { ...form };
  const marks = {};
  const set = (name, f, value = f?.value) => {
    marks[name] = markOf(f);
    if (f) out[name] = value;
  };
  set('supplier', result.supplier);
  set('date', result.date);
  set('number', result.number);
  set('ttc', result.totalTtc, result.totalTtc && formatDecimalComma(result.totalTtc.value));
  set('vatRateBp', result.vatRateBp, result.vatRateBp && String(result.vatRateBp.value));
  if (result.docType) set('docType', result.docType);
  const category = result.supplier && suggestExpenseCategory(result.supplier.value, { purchases: ws.purchases, rules: ws.company.categoryRules });
  if (category) {
    out.categoryId = category.categoryId;
    // Taux illisible : celui des dépenses précédentes de ce fournisseur, à vérifier.
    if (!result.vatRateBp && category.vatRateBp !== undefined) {
      out.vatRateBp = String(category.vatRateBp);
      marks.vatRateBp = 'check';
    }
  }
  return { form: out, marks, category };
}

/** Lecture d'un fichier choisi : Factur-X d'abord pour un PDF, sinon OCR puis pré-remplissage. */
export async function readExpenseFile(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const { invoices } = await readReceivedInvoices([file], ws.company.siren, ws.purchases).catch(() => ({ invoices: [] }));
    if (invoices.length) {
      ui.ocr = null;
      [ui.pendingEinvoice, ...ui.pendingEinvoices] = invoices;
      render();
      return toast('Ce PDF contient une facture électronique : ses données ont été lues directement, sans OCR.');
    }
  }
  const form = currentForm();
  ui.ocr = { running: true, ratio: 0, label: 'Préparation…' };
  render();
  let text;
  try {
    const { readText } = await import('../ocr.js?v=bf23008');
    text = await readText(file, showProgress);
  } catch (err) {
    console.warn('Lecture OCR impossible', err);
    const unreadable = /decode|bitmap|source image|InvalidStateError/i.test(`${err?.name} ${err?.message}`);
    ui.ocr = {
      error: unreadable
        ? 'Ce format de photo n’est pas lisible par le navigateur (HEIC par exemple) : choisissez une photo JPEG ou PNG, ou un PDF.'
        : 'La lecture n’a pas abouti. Réessayez avec une photo nette, ou saisissez la dépense à la main.',
    };
    return render();
  }
  const result = extractInvoice(text, { knownSuppliers: [...new Set(ws.purchases.map((p) => p.supplier.name))], ownSiren: ws.company.siren, today: today() });
  if (!result.totalTtc && !result.supplier && !result.date) {
    ui.ocr = { error: 'Rien de lisible sur ce document : reprenez la photo bien à plat, nette et éclairée, ou saisissez la dépense à la main.' };
    return render();
  }
  const { form: filled, marks, category } = prefill(result, form);
  ui.ocr = null;
  ui.pendingPurchase = {
    form: filled,
    file: null,
    ocr: { file, fileName: file.name || 'la photo', marks, category, warnings: result.warnings, vatLines: result.vatLines, text },
  };
  ui.expensesTab = 'depenses';
  ui.focusTarget = '[data-ocr-notice]';
  render();
  toast('Pièce lue : vérifiez les champs puis enregistrez la dépense.');
}

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset?.action !== 'ocr-file' || !el.files?.[0]) return;
  const file = el.files[0];
  el.value = ''; // le même fichier peut être choisi de nouveau
  readExpenseFile(file);
});

export const actionsTable = {
  'ocr-clear': async () => {
    ui.pendingPurchase = null;
    ui.ocr = null;
    return render();
  },
};
