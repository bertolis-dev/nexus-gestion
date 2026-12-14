/**
 * Couleur d'une pièce choisie sur son écran (pastilles, app/ui/doc-color.js) : enregistrée aussitôt,
 * aperçu redessiné. Brouillon : couleur gardée sur la pièce (synchronisée avec le brouillon) ; pièce
 * émise : réglage « docColors » de l'entreprise (merge_structure_settings), la pièce figée ne change pas.
 */

import { docColor, isDocColor, storeIssuedColor } from '../../core/doc-colors.js?v=c6ab247';
import { render } from '../render.js?v=c6ab247';
import { canStoreDocColors, ui, ws } from '../state.js?v=c6ab247';
import { save, toast } from '../store.js?v=c6ab247';

/** Change la couleur de la pièce ; vrai si elle a changé. */
export function setPieceColor(id, colorId) {
  let inv;
  try {
    inv = ws.book.get(id);
  } catch {
    return false;
  }
  if (!isDocColor(colorId)) return false;
  if (inv.status === 'issued') {
    if (!canStoreDocColors()) {
      toast('Seul le dirigeant peut changer la couleur d’une pièce émise tant que la mise à jour de la base (migration 0042) n’est pas appliquée.', true);
      return false;
    }
    if (!storeIssuedColor(ws.company, inv.id, colorId)) return false;
  } else {
    if (inv.docColor === colorId) return false;
    ws.book.updateDraft(id, { docColor: colorId });
  }
  save();
  return true;
}

document.addEventListener('change', (e) => {
  const el = e.target;
  const picker = el?.closest?.('.doc-color-picker');
  if (!picker || el.type !== 'radio') return;
  // Nom de la couleur choisie écrit dans la légende (formulaires : aucun redessin).
  const current = picker.querySelector('.doc-color-current');
  if (current) current.textContent = docColor(el.value).name;
  const box = el.closest('[data-doc-color-for]');
  if (!box) return;
  if (setPieceColor(box.dataset.docColorFor, el.value)) {
    // Focus rendu à la pastille choisie (son nom est annoncé) ; aperçu redessiné dans la nouvelle couleur.
    ui.focusTarget = `[data-doc-color-for] input[value="${docColor(el.value).id}"]`;
    render();
  }
});
