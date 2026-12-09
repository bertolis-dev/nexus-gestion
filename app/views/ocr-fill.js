/**
 * Ajout d'une dépense : « Remplir depuis une photo ou un PDF » (lecture par OCR, app/ocr.js). Bouton,
 * barre de progression, bandeau des champs à vérifier et marquage de chaque champ pré-rempli. Rien
 * n'est enregistré sans le clic de l'utilisateur sur « Enregistrer la dépense ».
 */

import { SURE } from '../../core/ocr-extract.js?v=e5d40c4';
import { html } from '../html.js?v=e5d40c4';
import { eur, pct, ui } from '../state.js?v=e5d40c4';
import { icon } from '../ui/common.js?v=e5d40c4';

const LABELS = { supplier: 'fournisseur', date: 'date', number: 'numéro', ttc: 'montant TTC', vatRateBp: 'taux de TVA', docType: 'type de pièce' };

/** Bouton d'ouverture : photo (appareil photo proposé sur téléphone) ou PDF scanné. */
export function ocrButton() {
  if (ui.ocr?.running) return '';
  return html`<label class="btn btn-secondary" style="margin:0" tabindex="0" data-file-picker
    >${icon('camera', 14)} Remplir depuis une photo ou un PDF<input type="file" accept="image/*,application/pdf" data-action="ocr-file" hidden
  /></label>`;
}

/** Progression de la lecture, erreur éventuelle, ou bandeau « vérifiez les champs surlignés ». */
export function ocrPanel(pending) {
  if (ui.ocr?.running) {
    const value = Math.round((ui.ocr.ratio || 0) * 100);
    return html`<div class="ocr-progress" role="status" aria-live="polite">
      <label for="ocr-progress-bar" data-ocr-label>${ui.ocr.label || 'Préparation…'}</label>
      <progress id="ocr-progress-bar" max="100" value="${value}" data-ocr-progress>${value} %</progress>
      <p class="form-hint">Lecture faite sur votre appareil : la photo n’est envoyée nulle part pour être lue.</p>
    </div>`;
  }
  if (ui.ocr?.error) return html`<div class="issues-box" role="alert">${ui.ocr.error}</div>`;
  const ocr = pending?.ocr;
  if (!ocr) return '';
  const toCheck = Object.keys(LABELS).filter((k) => ocr.marks[k] === 'check' || ocr.marks[k] === 'missing');
  const split = ocr.vatLines.length > 1;
  return html`<div class="notice-gold ocr-notice" tabindex="-1" data-ocr-notice>
    <p style="margin:0 0 6px">
      <strong>Champs remplis d’après ${ocr.fileName}.</strong> Vérifiez-les avant d’enregistrer : rien n’est enregistré sans votre clic.
    </p>
    ${toCheck.length ? html`<p style="margin:0 0 6px">À vérifier en priorité : ${toCheck.map((k) => LABELS[k]).join(', ')} (champs marqués « À vérifier »).</p>` : ''}
    ${
      ocr.warnings.length
        ? html`<ul style="margin:0 0 6px;padding-left:18px">
            ${ocr.warnings.map((w) => html`<li>${w}</li>`)}
          </ul>`
        : ''
    }
    ${ocr.category ? html`<p style="margin:0 0 6px">Catégorie proposée d’après la ${ocr.category.source} de ce fournisseur.</p>` : ''}
    ${
      split
        ? html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:flex-start"
            ><input type="checkbox" name="ocrSplit" checked />Ventiler la TVA comme sur la pièce :
            ${ocr.vatLines.map((l) => `${pct(l.rateBp)} sur ${eur(l.base)} HT (TVA ${eur(l.vat)})`).join(' ; ')}</label
          >`
        : ''
    }
    <p style="margin:0">
      La photo sera jointe comme justificatif. <button type="button" class="btn-link" data-action="ocr-clear">Effacer ce qui a été lu</button>
    </p>
  </div>`;
}

/** Classe CSS du champ selon ce qu'a donné la lecture. */
export function ocrClass(pending, name) {
  const mark = pending?.ocr?.marks[name];
  return mark === 'sure' ? 'ocr-sure' : mark ? 'ocr-check' : '';
}

/** Aide sous le champ : lu avec certitude, à vérifier, ou non trouvé (l'aide d'origine est gardée). */
export function ocrHint(pending, name, hint) {
  const mark = pending?.ocr?.marks[name];
  const note = { sure: 'Lu sur la pièce.', check: 'À vérifier : lu sur la pièce avec un doute.', missing: 'À vérifier : non trouvé sur la pièce, à saisir.' }[
    mark
  ];
  return note ? [note, hint].filter(Boolean).join(' ') : hint;
}

/** État d'un champ d'après sa confiance. */
export const markOf = (f) => (!f ? 'missing' : f.confidence >= SURE ? 'sure' : 'check');
