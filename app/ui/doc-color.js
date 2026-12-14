/**
 * Sélecteur de la couleur d'un document (devis, facture…) : pastilles de la palette fermée
 * (core/doc-colors.js) sous forme de boutons radio natifs — flèches du clavier, nom de la couleur
 * annoncé, couleur choisie signalée aussi par une coche et par son nom écrit (jamais par la seule couleur).
 */

import { DOC_COLORS, docColor } from '../../core/doc-colors.js?v=c6ab247';
import { html, raw } from '../html.js?v=c6ab247';

/**
 * @param {object} p
 * @param {string} p.selected identifiant de la couleur choisie
 * @param {string} p.name nom du groupe de boutons radio
 * @param {string} [p.legend] légende du groupe
 * @param {string} [p.hint] aide sous les pastilles
 * @param {string} [p.forId] pièce dont la couleur change aussitôt (écran d'une pièce) ; sinon champ de formulaire
 * @param {boolean} [p.disabled] choix impossible (explication dans l'aide)
 */
export function docColorPicker({ selected, name, legend = 'Couleur du document', hint = '', forId = '', disabled = false }) {
  const current = docColor(selected);
  const hintId = hint ? `${name}-hint` : '';
  return html`<fieldset class="doc-color-picker" ${forId ? html`data-doc-color-for="${forId}"` : ''} ${hintId ? raw(`aria-describedby="${hintId}"`) : ''}>
    <legend>${legend} : <strong class="doc-color-current">${current.name}</strong></legend>
    <div class="doc-color-swatches">
      ${DOC_COLORS.map(
        (c) =>
          html`<label class="doc-color-swatch" title="${c.name}">
            <input type="radio" name="${name}" value="${c.id}" ${c.id === current.id ? raw('checked') : ''} ${disabled ? raw('disabled') : ''} />
            <span class="doc-color-dot" style="--swatch-main:${c.main};--swatch-accent:${c.accent}" aria-hidden="true"></span>
            <span class="visually-hidden">${c.name}</span>
          </label>`,
      )}
    </div>
    ${hint ? html`<p class="form-hint" id="${hintId}">${hint}</p>` : ''}
  </fieldset>`;
}
