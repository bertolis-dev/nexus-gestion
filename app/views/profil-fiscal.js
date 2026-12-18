/**
 * Paramètres › Profil fiscal : ce qui décide des échéances de l'échéancier (forme, régimes, périodicités,
 * employeur, dates, taux de cotisation, délais des rappels). Champs existants de la fiche réutilisés.
 */

import { ACTIVITY_TYPES } from '../../core/micro.js?v=8ce4c17';
import { profilFiscal } from '../../core/obligations/moteur.js?v=8ce4c17';
import { delaisRappel, tauxSocialDefaut } from '../../core/obligations/planning.js?v=8ce4c17';
import { anneeDeclarationRevenus } from '../../core/obligations/profil.js?v=8ce4c17';
import { CONTRIBUTION_RATES_2026 } from '../../core/micro.js?v=8ce4c17';
import { field, html, opt, raw } from '../html.js?v=8ce4c17';
import { frDate, isDirigeant, today, ws } from '../state.js?v=8ce4c17';

const pourcent = (bp) => (Number.isSafeInteger(bp) ? String(bp / 100).replace('.', ',') : '');
const radio = (name, value, label, on, disabled) =>
  html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
    ><input type="radio" name="${name}" value="${value}" ${on ? raw('checked') : ''} ${disabled ? raw('disabled') : ''} />${label}</label
  >`;
const check = (name, on, label) =>
  html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
    ><input type="checkbox" name="${name}" ${on ? raw('checked') : ''} />${label}</label
  >`;

export function profilFiscalTab() {
  const c = ws.company;
  const p = profilFiscal(c);
  const locked = ws.identityLocked();
  const micro = p.forme === 'micro';
  const societe = !['EI'].includes(c.legalForm);
  const annee = anneeDeclarationRevenus(today());
  const tauxDefaut = tauxSocialDefaut(c.microActivity || 'bnc', c.retraite);
  const vlDefaut = CONTRIBUTION_RATES_2026.liberatoire[c.microActivity || 'bnc'];
  const fige = 'Figé : des factures ont été émises ou des écritures validées. Pour un changement de situation, contactez le support.';
  return html`${isDirigeant() ? '' : html`<div class="notice-gold">Ces réglages sont modifiables par le dirigeant de l’entreprise uniquement.</div>`}
    <form class="card" data-form="profil-fiscal" style="display:flex;flex-direction:column;gap:14px;min-width:0">
      <h2>Profil fiscal et social</h2>
      <p class="text-muted" style="margin:0">
        Ces réponses décident des échéances de votre <a href="#/echeancier">échéancier</a> : il se met à jour dès l’enregistrement, sans perdre les statuts déjà
        saisis.
      </p>
      <fieldset class="settings-fieldset" style="display:flex;flex-direction:column;gap:14px;min-width:0" ${isDirigeant() ? '' : raw('disabled')}>
        <div class="form-grid">
          ${field(
            'Forme juridique',
            html`<select class="input" name="legalForm" ${locked ? raw('disabled') : ''}>
              ${['EI', 'EURL', 'SARL', 'SAS', 'SASU'].map((f) => opt(f, f, c.legalForm === f))}
            </select>`,
            { hint: locked ? fige : '' },
          )}
          ${field('Date de création', html`<input class="input" type="date" name="activityStart" value="${c.activityStart || ''}" />`, { hint: 'Pas de CFE l’année de création.' })}
          ${field('Date de clôture de l’exercice', html`<input class="input" value="${frDate(c.fiscalYear?.end)}" readonly aria-readonly="true" />`, { hint: 'Change à la clôture de l’exercice (écran Clôture).' })}
        </div>
        ${
          societe
            ? html`<fieldset class="choice-group">
                <legend>Impôt sur les bénéfices</legend>
                ${radio('impot', 'is', 'Impôt sur les sociétés (IS)', p.impot === 'is', locked)}
                ${radio('impot', 'ir', 'Impôt sur le revenu (IR)', p.impot === 'ir', locked)}
              </fieldset>`
            : html`<fieldset class="choice-group">
                <legend>Régime d’imposition</legend>
                ${radio('regime', 'micro', 'Micro-entreprise', micro, locked)} ${radio('regime', 'reel', 'Réel (entreprise individuelle)', !micro, locked)}
              </fieldset>`
        }
        ${
          micro
            ? html`<fieldset class="choice-group">
                <legend>Micro-entreprise</legend>
                <div class="form-grid">
                  ${field(
                    'Catégorie',
                    html`<select class="input" name="microActivity">
                      ${Object.entries(ACTIVITY_TYPES).map(([k, a]) => opt(k, a.label, (c.microActivity || 'bnc') === k))}
                    </select>`,
                  )}
                  ${field(
                    'Déclaration URSSAF',
                    html`<select class="input" name="urssafFrequency">
                      ${opt('trimestrielle', 'Chaque trimestre', p.urssaf === 'trimestrielle')}${opt('mensuelle', 'Chaque mois', p.urssaf === 'mensuelle')}
                    </select>`,
                  )}
                  ${field('Taux de cotisation (%)', html`<input class="input" name="tauxCotisation" inputmode="decimal" value="${pourcent(c.tauxCotisation)}" placeholder="${pourcent(tauxDefaut)}" />`, { hint: `Vide : taux de votre catégorie (${pourcent(tauxDefaut)} %, à vérifier sur autoentrepreneur.urssaf.fr).` })}
                  ${field('Taux du versement libératoire (%)', html`<input class="input" name="tauxLiberatoire" inputmode="decimal" value="${pourcent(c.tauxLiberatoire)}" placeholder="${pourcent(vlDefaut)}" />`, { hint: vlDefaut ? 'Vide : taux de votre catégorie.' : 'Taux non renseigné dans Nexus : indiquez celui de votre catégorie.' })}
                </div>
                ${check('versementLiberatoire', p.versementLiberatoire, 'J’ai opté pour le versement libératoire de l’impôt sur le revenu')}
              </fieldset>`
            : ''
        }
        <fieldset class="choice-group">
          <legend>TVA</legend>
          <div class="form-grid">
            ${field(
              'Régime de TVA',
              html`<select class="input" name="vatRegime">
                ${opt('franchise', 'Franchise (pas de TVA facturée)', p.tva === 'franchise')}${opt('reel-simplifie', 'Réel simplifié (CA12 et acomptes)', p.tva === 'reel-simplifie')}${opt('reel-normal', 'Réel normal (CA3)', p.tva === 'reel-normal')}
              </select>`,
              { hint: 'Change aussi la TVA de vos prochaines factures : à confirmer avec votre expert-comptable.' },
            )}
            ${
              p.tva === 'reel-normal'
                ? html`${field(
                    'Déclaration CA3',
                    html`<select class="input" name="vatPeriodicity">
                      ${opt('mensuelle', 'Chaque mois', p.tvaPeriodicite === 'mensuelle')}${opt('trimestrielle', 'Chaque trimestre', p.tvaPeriodicite === 'trimestrielle')}
                    </select>`,
                  )}
                  ${field('Jour limite (15 à 24)', html`<input class="input" name="vatDeadlineDay" inputmode="numeric" value="${c.vatDeadlineDay || ''}" placeholder="19" />`, { hint: 'Indiqué dans votre espace professionnel impots.gouv.fr.' })}`
                : ''
            }
          </div>
        </fieldset>
        <fieldset class="choice-group">
          <legend>Salariés</legend>
          ${check('employeur', p.employeur, 'J’emploie au moins un salarié (déclaration sociale nominative chaque mois)')}
          ${field(
            'Date de la DSN',
            html`<select class="input" name="dsnJour" style="max-width:260px">
              ${opt('15', 'Le 15 du mois suivant', p.dsnJour === 15)}${opt('5', 'Le 5 du mois suivant', p.dsnJour === 5)}
            </select>`,
          )}
        </fieldset>
        <div class="form-grid">
          ${
            micro || c.legalForm === 'EI'
              ? field(
                  `Date limite de votre déclaration de revenus ${annee}`,
                  html`<input class="input" type="date" name="dateRevenus" value="${p.datesRevenus[String(annee)] || ''}" />`,
                  { hint: 'Elle dépend de votre département (impots.gouv.fr). Vide : 31 mai.' },
                )
              : ''
          }
          ${field('Rappels (jours avant l’échéance)', html`<input class="input" name="rappels" value="${delaisRappel(c).join(', ')}" />`, { hint: 'Bandeau à l’ouverture de l’application, par exemple 15, 7, 1, 0 (0 = le jour même).' })}
        </div>
        <div><button class="btn btn-primary" type="submit">Enregistrer le profil</button></div>
      </fieldset>
    </form>`;
}
