/**
 * Échéancier hors de son écran : widget de l'accueil (« Prochaines échéances » et « Montant à
 * provisionner ») et bandeau de rappel affiché à l'ouverture de l'application (J-15, J-7, J-1, jour J
 * et retards, tant que l'échéance n'est pas payée ; fermable pour la session).
 */

import { aProvisionner, delaisRappel, prochaines, rappelsDuJour } from '../../core/obligations/planning.js?v=ea23db2';
import { html } from '../html.js?v=ea23db2';
import { eur, frDate, ws } from '../state.js?v=ea23db2';
import { badge } from '../ui/common.js?v=ea23db2';
import { bandeauFerme, planningCourant, signatureRappels } from '../actions/echeancier.js?v=ea23db2';
import { etat, montantTexte } from './echeancier.js?v=ea23db2';

/** Widget de l'accueil : 3 à 5 prochaines échéances non réglées et montant à provisionner. */
export function echeancesWidget() {
  let liste;
  try {
    liste = planningCourant();
  } catch {
    return ''; // profil incomplet : l'accueil reste utilisable, l'écran Échéancier explique
  }
  const items = prochaines(liste, 5);
  const provision = aProvisionner(liste);
  return html`<section class="card ech-widget" aria-labelledby="ech-widget-titre">
    <div class="ech-widget-tete">
      <h2 id="ech-widget-titre">Prochaines échéances</h2>
      <a href="#/echeancier">Voir l’échéancier</a>
    </div>
    ${
      items.length
        ? html`<ul class="ech-widget-liste">
            ${items.map((e) => {
              const s = etat(e);
              return html`<li class="${s.classe}">
                <span class="ech-widget-date">${frDate(e.date)}</span>
                <span class="ech-widget-titre"><strong>${e.titre}</strong> <span class="text-muted">${e.organisme} · ${montantTexte(e)}</span></span>
                ${badge(s.texte, s.kind)}
              </li>`;
            })}
          </ul>`
        : html`<p class="text-muted" style="margin:0">Aucune échéance à régler dans les 12 prochains mois.</p>`
    }
    <p class="ech-provision">
      <span>Montant à provisionner</span> <strong>${eur(provision)}</strong>
      <span class="text-muted">cotisations, TVA et impôts estimés, non encore payés</span>
    </p>
  </section>`;
}

/** Bandeau de rappel en tête de chaque écran (sauf la caisse), fermable pour la session. */
export function bandeauEcheances(name) {
  if (name === 'caisse' || !ws) return '';
  let rappels;
  try {
    rappels = rappelsDuJour(planningCourant(), delaisRappel(ws.company));
  } catch {
    return '';
  }
  if (!rappels.length || bandeauFerme(signatureRappels(rappels))) return '';
  const quand = (e) => (e.palier < 0 ? `en retard de ${-e.joursRestants} j` : e.palier === 0 ? 'aujourd’hui' : `J-${e.joursRestants}`);
  const premiers = rappels.slice(0, 3);
  return html`<div class="ech-bandeau" role="region" aria-label="Rappel d’échéances" data-signature="${signatureRappels(rappels)}">
    <div>
      <strong>${rappels.length > 1 ? `${rappels.length} échéances à régler` : 'Échéance à régler'}</strong> :
      ${premiers.map((e, i) => html`${i ? ' ; ' : ''}${e.titre} (${frDate(e.date)}, ${quand(e)})`)}${rappels.length > 3 ? '…' : ''}
    </div>
    <div class="ech-bandeau-actions">
      <a class="btn btn-gold btn-sm" href="#/echeancier">Voir l’échéancier</a>
      <button type="button" class="btn btn-secondary btn-sm" data-action="echeancier-bandeau-fermer">Masquer pour cette session</button>
    </div>
  </div>`;
}
