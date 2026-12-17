/**
 * Paramètres › Conditions de vente : conditions générales de vente rédigées par l'entreprise (modèle de
 * départ à adapter et à faire relire), jointes aux devis et/ou aux factures ; mentions commerciales des
 * devis (conditions de paiement, acompte, devis gratuit ou payant, frais de déplacement) ; assurance
 * professionnelle obligatoire des artisans du bâtiment (loi n° 96-603, art. 22-2) ; couleur par défaut
 * des nouveaux devis et factures (core/doc-colors.js).
 */

import { salesTerms } from '../../core/quote-terms.js?v=a23c12d';
import { companyDocColor } from '../../core/doc-colors.js?v=a23c12d';
import { docColorPicker } from '../ui/doc-color.js?v=a23c12d';
import { field, html, opt, raw } from '../html.js?v=a23c12d';
import { cloudState, ui, ws } from '../state.js?v=a23c12d';

const ownerOnly = () => !ui.demo && Boolean(cloudState.role) && cloudState.role !== 'dirigeant';
const check = (name, on, label) =>
  html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:flex-start"
    ><input type="checkbox" name="${name}" ${on ? raw('checked') : ''} />${label}</label
  >`;

export function salesTermsTab() {
  const t = salesTerms(ws.company);
  return html`${ownerOnly() ? html`<div class="notice-gold">Ces réglages sont modifiables par le dirigeant de l’entreprise uniquement.</div>` : ''}
    <form class="card" data-form="sales-terms" style="display:flex;flex-direction:column;gap:14px;min-width:0">
      <fieldset class="settings-fieldset" style="display:flex;flex-direction:column;gap:14px;min-width:0" ${ownerOnly() ? raw('disabled') : ''}>
        <h2>Couleur de vos documents</h2>
        ${docColorPicker({
          selected: companyDocColor(ws.company),
          name: 'docColorDefault',
          legend: 'Couleur par défaut des devis et factures',
          hint: 'Appliquée aux nouvelles pièces (bandeau du tableau, titre, nom, total). Chaque devis ou facture peut ensuite prendre une autre couleur, même après son émission ; les pièces déjà émises gardent la leur.',
        })}

        <h2 style="margin-top:8px">Conditions générales de vente</h2>
        <p class="text-muted" style="margin:0">
          Imprimées sur une page à part à la fin du PDF, avec la mention « Conditions générales de vente jointes » en page 1. Sur la page de signature en ligne,
          le client les lit et les accepte avec le devis. Le texte est figé avec chaque pièce émise : le modifier ne change pas les devis déjà envoyés.
        </p>
        <div class="notice-gold" role="note">
          Le modèle proposé est un point de départ général, <strong>à adapter à votre activité et à faire relire</strong> par un professionnel du droit (avocat,
          organisation professionnelle) : il ne remplace pas un conseil juridique.
        </div>
        ${field('Texte de vos conditions générales de vente', html`<textarea class="input" name="cgv" rows="14" maxlength="30000">${t.cgv}</textarea>`, {
          hint: '30 000 caractères au plus. Les paragraphes sont conservés.',
        })}
        <div><button type="button" class="btn btn-secondary btn-sm" data-action="cgv-template">Partir du modèle de Nexus (à adapter)</button></div>
        ${check('attachQuotes', t.attachQuotes, 'Les joindre à mes devis')} ${check('attachInvoices', t.attachInvoices, 'Les joindre aussi à mes factures')}
        <p class="text-muted" style="margin:0;font-size:13px">Vous pouvez toujours cocher ou décocher « Joindre mes CGV » sur une pièce en particulier.</p>

        <h2 style="margin-top:8px">Mentions de vos devis</h2>
        <p class="text-muted" style="margin:0">Seules les informations renseignées sont imprimées sur vos devis.</p>
        <div class="form-grid">
          ${field(
            'Conditions de paiement',
            html`<input
              class="input"
              name="paymentTerms"
              maxlength="300"
              value="${t.paymentTerms}"
              placeholder="Ex. : 30 % à la commande, solde à la livraison, par virement"
            />`,
            {
              hint: `Laissez vide pour « paiement à ${ws.company.paymentTermsDays || 30} jours à réception de la facture » (délai de Mon entreprise).`,
            },
          )}
          ${field(
            'Acompte demandé à l’acceptation (%)',
            html`<input class="input" name="depositPct" inputmode="decimal" maxlength="6" value="${t.depositPct || ''}" placeholder="Ex. : 30" />`,
            {
              hint: 'Facultatif.',
            },
          )}
          ${field(
            'Le devis est-il gratuit ?',
            html`<select class="input" name="quoteFee">
              ${opt('', 'Ne rien indiquer', !t.quoteFee)}${opt('free', 'Devis gratuit', t.quoteFee === 'free')}${opt('paid', 'Devis payant', t.quoteFee === 'paid')}
            </select>`,
            { hint: 'À indiquer pour les travaux de dépannage, de réparation et d’entretien (arrêté du 2 mars 1990).' },
          )}
          ${field('Prix du devis s’il est payant', html`<input class="input" name="quoteFeeText" maxlength="300" value="${t.quoteFeeText}" placeholder="Ex. : 50 € HT, déduits en cas de commande" />`)}
          ${field(
            'Frais de déplacement',
            html`<input class="input" name="travelFees" maxlength="300" value="${t.travelFees}" placeholder="Ex. : 0,50 € HT par km au-delà de 20 km" />`,
            {
              hint: 'Facultatif : seulement si vous en facturez.',
            },
          )}
        </div>

        <h2 style="margin-top:8px">Assurance professionnelle</h2>
        ${check(
          'buildingTrade',
          t.buildingTrade,
          'Je suis artisan du bâtiment : mon assurance professionnelle obligatoire (décennale…) doit figurer sur mes devis et factures',
        )}
        <div class="form-grid">
          ${field('Assureur (nom et coordonnées)', html`<input class="input" name="insurer" maxlength="200" value="${t.insurer}" placeholder="Ex. : MAAF Assurances, Niort" />`)}
          ${field('N° de contrat', html`<input class="input" name="insuranceContract" maxlength="100" value="${t.insuranceContract}" />`)}
          ${field('Couverture géographique', html`<input class="input" name="insuranceArea" maxlength="200" value="${t.insuranceArea}" placeholder="Ex. : France métropolitaine" />`)}
        </div>
        <p class="text-muted" style="margin:0;font-size:12.5px">
          Repères donnés à titre indicatif (arrêté du 2 mars 1990, Code de la consommation art. L111-1 et L221-5, Code de commerce art. L441-1, loi n° 96-603
          art. 22-2) : la liste des mentions dépend de votre activité et n’est pas exhaustive.
        </p>
        <div><button class="btn btn-primary" type="submit">Enregistrer</button></div>
      </fieldset>
    </form>`;
}
