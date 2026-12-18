/**
 * Écran « settings ».
 */

import { field, html, opt, raw } from '../html.js?v=8ce4c17';
import { isMicro } from '../render.js?v=8ce4c17';
import { cloudState, eur, pct, ui, ws } from '../state.js?v=8ce4c17';
import { VAT_RATES_BP } from '../../core/invoices.js?v=8ce4c17';
import { catalogCategories } from '../../core/catalog.js?v=8ce4c17';
import { backupStatus, backupSupported } from '../backup-folder.js?v=8ce4c17';
import { ICONS } from '../icons.js?v=8ce4c17';
import { badge, viewHeader } from '../ui/common.js?v=8ce4c17';
import * as cloud from '../cloud.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import { membersCard, microSettingsCard, openingPreview, securityCard } from './onboarding.js?v=8ce4c17';
import { EXPENSE_CATEGORIES } from '../../core/pcg.js?v=8ce4c17';
import { normalizeIban } from '../../core/epc.js?v=8ce4c17';
import { stockPanel } from './pilotage.js?v=8ce4c17';
import { caisseSettingsTab } from './caisse-settings.js?v=8ce4c17';
import { alertsSettingsTab } from './alerts-settings.js?v=8ce4c17';
import { INCOME_CATEGORIES, OUTFLOW_CATEGORIES } from '../../core/workspace.js?v=8ce4c17';
import { DEFAULT_TEMPLATES, REMINDER_STEPS } from '../../core/reminders.js?v=8ce4c17';
import { PROFESSIONS, REGISTRATION_KINDS, addressParts, registrationKindOf } from '../../core/company-identity.js?v=8ce4c17';
import { nexusRhSettings } from './nexusrh-import.js?v=8ce4c17';
import { salesTermsTab } from './sales-terms-settings.js?v=8ce4c17';
import { backupViewer, exportZipCard, restoreCard } from './data-portability.js?v=8ce4c17';
import { domainCheckBlock } from './email-check.js?v=8ce4c17';
import { profilFiscalTab } from './profil-fiscal.js?v=8ce4c17';

// ------------------------------------------------------------------ paramètres

/** Modèles des trois relances (J+3, J+15, J+30), modifiables ; variables entre accolades. */
function reminderTemplatesCard() {
  const custom = ws.company.reminderTemplates || [];
  return html`<form class="card" data-form="reminder-templates" style="display:flex;flex-direction:column;gap:12px">
    <h2>Modèles de relance</h2>
    <p class="text-muted" style="margin:0">Variables : {client}, {numero}, {montant} (reste dû), {date}, {echeance}, {jours} (de retard), {entreprise}.</p>
    ${REMINDER_STEPS.map((s, i) => {
      const t = custom[i]?.subject ? custom[i] : DEFAULT_TEMPLATES[i];
      return html`<fieldset class="choice-group">
        <legend>${s.label} (${s.days} jours après l’échéance)</legend>
        ${field('Objet', html`<input class="input" name="subject${i}" value="${t.subject}" />`)}
        ${field('Message', html`<textarea class="input" name="body${i}" rows="6">${t.body}</textarea>`)}
      </fieldset>`;
    })}
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" type="submit">Enregistrer les modèles</button>
      ${custom.length ? html`<button class="btn btn-secondary" type="button" data-action="reminder-templates-reset">Revenir aux modèles de Nexus</button>` : ''}
    </div>
  </form>`;
}

/** Envoi par e-mail (Brevo) : relances automatiques et derniers e-mails partis. */
function emailCard() {
  if (ui.demo)
    return html`<div class="card">
      <h2>Envoi par e-mail</h2>
      <p class="text-muted" style="margin:0">En démonstration, aucun e-mail ne part : factures et relances s’ouvrent dans votre messagerie.</p>
      ${deliverabilityBlock()}
    </div>`;
  const st = cloudState.emailStatus;
  const testBlock = emailTestBlock();
  if (!cloudState.emailReady)
    return html`<div class="card" style="display:flex;flex-direction:column;gap:10px">
      <h2>Envoi par e-mail</h2>
      <p class="text-muted" style="margin:0">
        ${
          st?.configured && st?.http === false
            ? 'L’envoi est configuré, mais l’extension http est inactive dans Supabase : ouvrez Database › Extensions, cherchez « http » et activez-la.'
            : 'L’envoi direct par Nexus Gestion n’est pas encore en service : factures et relances s’ouvrent dans votre messagerie, prêtes à partir.'
        }
      </p>
      ${testBlock}${deliverabilityBlock()}
    </div>`;
  if (!ui.emails && cloudState.meta) {
    const structureId = cloudState.meta.structureId;
    ui.emails = { structureId, rows: [] };
    cloud
      .listEmails(structureId)
      .then((rows) => {
        if (ui.emails?.structureId !== structureId) return;
        ui.emails = { structureId, rows };
        render();
      })
      .catch(() => {});
  }
  const rows = ui.emails?.rows || [];
  const what = (e) => (e.kind === 'facture' ? 'Facture' : `${REMINDER_STEPS[e.level - 1]?.label || 'Relance'}${e.automatic ? ' (automatique)' : ''}`);
  return html`<div class="card" style="display:flex;flex-direction:column;gap:12px">
    <h2>Envoi par e-mail</h2>
    <p class="text-muted" style="margin:0">
      Factures et relances partent directement chez votre client, à l’adresse de sa fiche ; ses réponses arrivent dans votre boîte
      e-mail.${st?.sender ? ` Expéditeur : ${st.sender}.` : ''}
    </p>
    ${testBlock}${deliverabilityBlock()}
    <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
      ><input type="checkbox" data-action="auto-reminders" ${ws.company.autoReminders ? raw('checked') : ''} ${ownerOnly() ? raw('disabled') : ''} />Relancer
      automatiquement les factures impayées (3, 15 puis 30 jours après l’échéance, chaque matin)</label
    >
    <p class="text-muted" style="margin:0;font-size:13px">
      Ne sont pas relancées automatiquement : les factures sans adresse e-mail client, avec un avoir, en litige ou déjà encaissées. Vous pouvez toujours
      relancer à la main depuis la facture.
    </p>
    ${
      rows.length
        ? html`<div class="table-scroll" tabindex="0" role="region" aria-label="Derniers e-mails envoyés">
            <table class="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Envoi</th>
                  <th>Destinataire</th>
                  <th>Résultat</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(
                  (e) =>
                    html`<tr>
                      <td>${new Date(e.sent_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td>${what(e)} — ${e.subject}</td>
                      <td>${e.recipient}</td>
                      <td>
                        ${e.status === 'envoye' ? badge('Envoyé', 'success') : html`${badge('Échec', 'danger')} <span class="text-muted">${e.detail}</span>`}
                      </td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>`
        : html`<p class="text-muted" style="margin:0">Aucun e-mail envoyé pour l’instant.</p>`
    }
  </div>`;
}

/** Catalogue des prestations et articles, proposés pendant la saisie des factures et devis. */
function catalogTab() {
  const items = ws.company.catalog || [];
  const franchise = ws.company.vatRegime === 'franchise';
  // Fiche en cours de modification (bouton « Modifier » du tableau), sinon nouvel article.
  // Article créé depuis un code inconnu scanné (fiche de la caisse) : code-barres déjà rempli.
  const it = items.find((x) => x.id === ui.catalogEdit) || ui.catalogDraft || {};
  const money = (c) => (Number.isSafeInteger(c) ? (c / 100).toFixed(2).replace('.', ',') : '');
  return html`<form class="card" data-form="catalog-item" style="display:flex;flex-direction:column;gap:12px;min-width:0">
      <h2>${it.id ? `Modifier « ${it.label} »` : 'Ajouter une prestation ou un article'}</h2>
      <input type="hidden" name="id" value="${it.id || ''}" />
      <p class="text-muted" style="margin:0">Dans une facture ou un devis, commencez à taper la désignation : Nexus la propose et remplit le prix et la TVA.</p>
      <div class="form-grid">
        ${field('Désignation', html`<input class="input" name="label" required maxlength="200" value="${it.label || ''}" placeholder="Ex. : Création de site vitrine" />`)}
        ${field('Prix unitaire HT', html`<input class="input" name="price" inputmode="decimal" required value="${money(it.unitPrice)}" placeholder="0,00" />`)}
        ${
          franchise
            ? ''
            : field(
                'TVA',
                html`<select class="input" name="vatRateBp">
                  ${VAT_RATES_BP.map((r) => opt(r, pct(r), r === (it.vatRateBp ?? 2000)))}
                </select>`,
              )
        }
        ${field(
          'Nature',
          html`<select class="input" name="nature">
            ${opt('services', 'Service', it.nature !== 'biens')}${opt('biens', 'Bien', it.nature === 'biens')}
          </select>`,
        )}
        ${field(
          'Code-barres',
          html`<input
            class="input mono"
            name="barcode"
            value="${it.barcode || ''}"
            maxlength="48"
            autocomplete="off"
            placeholder="Scannez ou tapez le code"
            data-barcode-field
          />`,
          { hint: 'Facultatif. Les zéros du début sont gardés ; un code ne peut désigner qu’un article.' },
        )}
        ${field(
          'Catégorie',
          html`<input
              class="input"
              name="category"
              value="${it.category || ''}"
              maxlength="40"
              list="catalog-categories"
              placeholder="Ex. : Papeterie"
            /><datalist id="catalog-categories">${catalogCategories(ws.company.catalog).map((c) => html`<option value="${c}"></option>`)}</datalist>`,
          { hint: 'Facultatif. Chaque catégorie devient un onglet de l’écran Caisse.' },
        )}
        ${field('Prix TTC en caisse', html`<input class="input" name="priceTtc" inputmode="decimal" value="${money(it.priceTtc)}" placeholder="Facultatif" />`, { hint: 'Le prix affiché en magasin, s’il est arrondi (ex. : 12,90).' })}
      </div>
      <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
        ><input type="checkbox" name="favorite" ${it.favorite ? raw('checked') : ''} />Favori : bouton direct sur l’écran Caisse</label
      >
      <details class="stock-options" ${it.tracked ? raw('open') : ''}>
        <summary>Suivre le stock de cet article (facultatif)</summary>
        <div class="form-grid" style="margin-top:10px">
          <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
            ><input type="checkbox" name="tracked" ${it.tracked ? raw('checked') : ''} />Suivre le stock</label
          >
          ${field('Stock de départ', html`<input class="input" name="stockInitial" inputmode="decimal" value="${it.stockInitial ?? ''}" placeholder="0" />`)}
          ${field('Alerte quand il reste', html`<input class="input" name="stockAlert" inputmode="decimal" value="${it.stockAlert ?? ''}" placeholder="Ex. : 5" />`, { hint: 'Signalé dans « À faire » sur l’accueil.' })}
        </div>
      </details>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary" type="submit">${it.id ? 'Enregistrer' : 'Ajouter au catalogue'}</button
        >${it.id ? html`<button type="button" class="btn btn-secondary" data-action="catalog-edit" data-id="">Annuler</button>` : ''}
      </div>
    </form>
    ${stockPanel()}
    ${
      items.length
        ? html`<div class="card table-card" style="min-width:0">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:16px 16px 0">
              <h2 style="margin:0">Mon catalogue (${items.length})</h2>
              <a class="btn btn-secondary btn-sm" href="#/caisse/etiquettes">Imprimer des étiquettes code-barres</a>
            </div>
            <div class="table-scroll" tabindex="0" role="region" aria-label="Mon catalogue">
              <table class="table">
                <thead>
                  <tr>
                    <th>Désignation</th>
                    <th class="num">Prix HT</th>
                    ${franchise ? '' : html`<th class="num">TVA</th>`}
                    <th>Nature</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map(
                    (it) =>
                      html`<tr>
                        <td>
                          ${it.label}${it.tracked ? html` ${badge('Stock suivi', 'info')}` : ''}${it.barcode ? html`<br /><span class="text-muted mono">${it.barcode}</span>` : ''}
                        </td>
                        <td class="num">${eur(it.unitPrice)}</td>
                        ${franchise ? '' : html`<td class="num">${pct(it.vatRateBp)}</td>`}
                        <td>${it.nature === 'biens' ? 'Bien' : 'Service'}</td>
                        <td class="num">
                          <a class="btn btn-secondary btn-sm" href="#/caisse/article-${encodeURIComponent(it.id)}">Fiche</a>
                          <button class="btn btn-secondary btn-sm" data-action="catalog-edit" data-id="${it.id}">Modifier</button>
                          <button class="btn btn-secondary btn-sm" data-action="catalog-remove" data-id="${it.id}">Retirer</button>
                        </td>
                      </tr>`,
                  )}
                </tbody>
              </table>
            </div>
          </div>`
        : html`<div class="card"><p class="text-muted" style="margin:0">Catalogue vide pour l’instant.</p></div>`
    }`;
}

/** Délivrabilité : le domaine d'envoi autorise-t-il Brevo (SPF, DKIM, DMARC) ? */
function deliverabilityBlock() {
  return html`<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--color-border-soft);padding-top:10px">
    <p class="text-muted" style="margin:0">Un client ne reçoit pas vos factures ? Vérifiez que votre domaine d’envoi autorise Brevo.</p>
    ${domainCheckBlock()}
  </div>`;
}

/** Bouton « M'envoyer un e-mail de test » (dirigeant) et résultat, avec la cause exacte d'un échec. */
function emailTestBlock() {
  if (ownerOnly()) return '';
  const t = ui.emailTest;
  return html`<div style="display:flex;flex-direction:column;gap:8px">
    <div>
      <button class="btn btn-secondary btn-sm" data-action="email-test" ${t?.busy ? raw('disabled aria-busy="true"') : ''}>
        ${t?.busy ? 'Envoi en cours…' : 'M’envoyer un e-mail de test'}
      </button>
    </div>
    ${
      t && !t.busy
        ? html`<div class="${t.ok ? 'notice-success' : 'notice-gold'}" role="status">
            ${t.message}${t.detail ? html`<div class="text-muted" style="font-size:12px;margin-top:4px">Réponse technique : ${t.detail}</div>` : ''}
          </div>`
        : ''
    }
  </div>`;
}

/** Règles de catégorisation apprises en banque, supprimables une à une. */
function categoryRulesCard() {
  const rules = ws.company.categoryRules || [];
  if (!rules.length) return '';
  const label = (id) => [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...OUTFLOW_CATEGORIES].find((c) => c.id === id)?.label || id;
  return html`<div class="card table-card">
    <h2 style="padding:16px 16px 0">Catégories retenues en banque</h2>
    <p class="text-muted" style="padding:0 16px;margin:0">Nexus les propose pour les mouvements semblables ; vous validez toujours.</p>
    <table class="table">
      <tbody>
        ${rules.map(
          (r) =>
            html`<tr>
              <td>« ${r.key} » (${r.direction === 'out' ? 'dépense' : 'recette'})</td>
              <td>${label(r.categoryId)}${r.direction === 'out' ? ` · TVA ${pct(r.vatRateBp)}` : ''}</td>
              <td class="num">
                <button class="btn btn-secondary btn-sm" data-action="category-rule-forget" data-id="${r.key}" data-index="${r.direction}">Oublier</button>
              </td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

/** Une rubrique de Paramètres : groupe de la barre latérale, visibilité, contenu. */
const SETTINGS_GROUPS = [
  { key: 'entreprise', label: 'Entreprise' },
  { key: 'facturation', label: 'Facturation et banque' },
  { key: 'securite', label: 'Sécurité et données' },
  { key: 'espace', label: 'Mon espace' },
];

const hasFecImport = () => ws.ledger.entries.some((e) => e.source?.kind === 'fec-import');

/** Expert-comptable ou collaborateur : la fiche de l'entreprise reste au dirigeant (migration 0021). */
const ownerOnly = () => !ui.demo && Boolean(cloudState.role) && cloudState.role !== 'dirigeant';
const ownerNotice = () => (ownerOnly() ? html`<div class="notice-gold">Ces réglages sont modifiables par le dirigeant de l’entreprise uniquement.</div>` : '');

const SETTINGS_TABS = [
  { key: 'entreprise', label: 'Mon entreprise', group: 'entreprise', icon: 'building', visible: () => true, render: companyTab },
  {
    key: 'micro',
    label: 'Micro-entreprise',
    group: 'entreprise',
    icon: 'scale',
    visible: () => isMicro(),
    render: () =>
      html`${ownerNotice()}
        <fieldset class="settings-fieldset" ${ownerOnly() ? raw('disabled') : ''}>${microSettingsCard()}</fieldset>`,
  },
  { key: 'fiscal', label: 'Profil fiscal', group: 'entreprise', icon: 'calendar', visible: () => true, render: profilFiscalTab },
  { key: 'utilisateurs', label: 'Utilisateurs', group: 'entreprise', icon: 'people', visible: () => !ui.demo, render: () => membersCard() },
  {
    key: 'relances',
    label: 'Relances clients',
    group: 'facturation',
    icon: 'bell',
    visible: () => true,
    render: () => html`${emailCard()}${reminderTemplatesCard()}`,
  },
  { key: 'alertes', label: 'Alertes par e-mail', group: 'facturation', icon: 'warningTriangle', visible: () => true, render: alertsSettingsTab },
  { key: 'catalogue', label: 'Prestations et articles', group: 'facturation', icon: 'package', visible: () => true, render: catalogTab },
  { key: 'conditions', label: 'Conditions de vente', group: 'facturation', icon: 'document', visible: () => true, render: salesTermsTab },
  { key: 'caisse', label: 'Caisse', group: 'facturation', icon: 'coin', visible: () => true, render: caisseSettingsTab },
  { key: 'banque', label: 'Catégories bancaires', group: 'facturation', icon: 'card', visible: () => true, render: bankTab },
  { key: 'reprise', label: 'Reprise d’historique', group: 'facturation', icon: 'upload', visible: () => !hasFecImport(), render: openingTab },
  {
    key: 'securite',
    label: 'Connexion et sécurité',
    group: 'securite',
    icon: 'shield',
    visible: () => !ui.demo && Boolean(cloudState.session),
    render: () => securityCard(),
  },
  { key: 'donnees', label: 'Mes données', group: 'securite', icon: 'archive', visible: () => true, render: dataTab },
  { key: 'affichage', label: 'Affichage', group: 'espace', icon: 'eye', visible: () => true, render: displayTab },
];

/** Rubrique demandée dans l'adresse (#/parametres/relances), sinon « Mon entreprise ». */
export function settingsTab(arg) {
  const visible = SETTINGS_TABS.filter((t) => t.visible());
  return visible.find((t) => t.key === arg) || visible[0];
}

function companyTab() {
  const c = ws.company;
  // Adresse enregistrée d'un seul tenant : découpée au mieux (« 5 chiffres + ville » en fin de texte).
  const addr = addressParts(c);
  const reg = registrationKindOf(c);
  const locked = ws.identityLocked();
  const lockedHint = 'Figé : des factures ont été émises ou des écritures validées. Pour un changement de situation, contactez le support.';
  return html`${ownerNotice()}
    <fieldset class="settings-fieldset" ${ownerOnly() ? raw('disabled') : ''}>
      <div class="settings-cards-grid">
        <form class="card settings-card-wide" data-form="company" style="display:flex;flex-direction:column;gap:14px">
          <h2>Mon entreprise</h2>
          <div class="form-grid">
            ${field('Nom', html`<input class="input" name="name" value="${c.name}" />`)}
            ${field(
              'SIREN',
              html`<input class="input" name="siren" value="${c.siren}" inputmode="numeric" ${locked ? raw('readonly aria-readonly="true"') : ''} />`,
              {
                hint: locked ? lockedHint : '',
              },
            )}
            ${field(
              'Forme juridique',
              html`<select class="input" name="legalForm" ${locked ? raw('disabled') : ''}>
                ${['EI', 'EURL', 'SARL', 'SAS', 'SASU'].map((f) => opt(f, f, c.legalForm === f))}
              </select>`,
              { hint: locked ? lockedHint : '' },
            )}
            ${
              c.legalForm === 'EI'
                ? field(
                    'Votre activité',
                    html`<select class="input" name="profession">
                      ${opt('', 'À préciser', !PROFESSIONS[c.profession])}${Object.entries(PROFESSIONS).map(([k, l]) => opt(k, l, c.profession === k))}
                    </select>`,
                    { hint: 'Décide de l’immatriculation exigée sur vos factures (RCS, registre national des entreprises, ou aucune).' },
                  )
                : field('Capital social', html`<input class="input" name="capital" value="${c.capital || ''}" placeholder="Ex. : 1 000 €" />`, {
                    hint: 'Obligatoire sur les factures d’une société.',
                  })
            }
            ${field(
              'Immatriculation',
              html`<select class="input" name="registrationKind">
                ${opt('', 'À préciser', !reg.kind)}${Object.entries(REGISTRATION_KINDS).map(([k, r]) => opt(k, r.label, reg.kind === k))}
              </select>`,
              {
                hint: 'Imprimée sous votre SIREN : « RCS Lyon 732 829 320 », « RM 77 », « Immatriculé au RNE », ou SIREN seul. Jamais « RCS » sans inscription.',
              },
            )}
            ${field('Ville du greffe (RCS) ou département (RM)', html`<input class="input" name="registrationPlace" value="${reg.place}" placeholder="Ex. : Lyon, ou 77" />`, { hint: 'Seulement pour le RCS ou le répertoire des métiers.' })}
            ${field('Adresse (numéro et rue)', html`<input class="input" name="street" value="${addr.street}" autocomplete="address-line1" />`)}
            ${field('Code postal', html`<input class="input" name="postalCode" value="${addr.postalCode}" inputmode="numeric" maxlength="10" autocomplete="postal-code" />`, { hint: '5 chiffres.' })}
            ${field('Ville', html`<input class="input" name="city" value="${addr.city}" autocomplete="address-level2" />`)}
            ${field('N° de TVA intracommunautaire', html`<input class="input" name="vatNumber" value="${c.vatNumber || ''}" />`)}
            ${field('IBAN (affiché sur les factures)', html`<input class="input" name="iban" value="${c.iban || ''}" />`, {
              hint:
                c.iban && !normalizeIban(c.iban)
                  ? 'IBAN invalide (clé de contrôle) : vérifiez-le, sinon le QR code de paiement n’apparaît pas sur vos factures.'
                  : 'Un QR code de paiement par virement est ajouté à vos factures.',
            })}
            ${field('Délai de paiement (jours)', html`<input class="input" name="paymentTermsDays" inputmode="numeric" value="${c.paymentTermsDays || 30}" />`)}
          </div>
          ${
            c.vatRegime === 'reel-normal'
              ? field(
                  'Déclaration de TVA',
                  html`<select class="input" name="vatPeriodicity" style="max-width:260px">
                    ${opt('mensuelle', 'Chaque mois', c.vatPeriodicity !== 'trimestrielle')}${opt('trimestrielle', 'Chaque trimestre', c.vatPeriodicity === 'trimestrielle')}
                  </select>`,
                  { hint: 'Chaque trimestre : possible quand la TVA due sur l’année reste faible (à confirmer avec votre expert-comptable).' },
                )
              : ''
          }
          ${
            c.vatRegime === 'franchise'
              ? ''
              : html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
                  ><input type="checkbox" name="vatOnDebits" ${c.vatOnDebits ? raw('checked') : ''} />J'ai opté pour le paiement de la TVA d'après les
                  débits</label
                >`
          }
          ${nexusRhSettings()}
          <div><button class="btn btn-primary" type="submit">Enregistrer</button></div>
        </form>
        <div class="card" style="display:flex;flex-direction:column;gap:10px">
          <h2>Logo sur vos factures</h2>
          ${
            c.logo
              ? html`<img src="${c.logo}" alt="Logo actuel de l’entreprise" style="max-height:56px;max-width:180px;object-fit:contain;align-self:flex-start" />
                  <div><button class="btn btn-secondary btn-sm" data-action="logo-remove">Retirer le logo</button></div>`
              : html`<p class="text-muted" style="margin:0">Aucun logo : le nom de votre entreprise figure seul en tête de vos factures.</p>`
          }
          ${field('Choisir une image (PNG ou JPEG, 200 Ko au plus)', html`<input class="input" type="file" accept="image/png,image/jpeg" data-action="logo-file" />`)}
        </div>
      </div>
    </fieldset>`;
}

function bankTab() {
  return (
    categoryRulesCard() ||
    html`<div class="card">
      <h2>Catégories bancaires</h2>
      <p class="text-muted" style="margin:0">
        Aucune catégorie retenue pour l’instant. Quand vous catégorisez un mouvement en banque, Nexus le retient et le propose pour les mouvements semblables.
      </p>
    </div>`
  );
}

function openingTab() {
  return html`<div class="card" style="display:flex;flex-direction:column;gap:10px">
    <h2>Reprise d'historique</h2>
    <p class="text-muted">Importez le FEC de l'exercice précédent : Nexus reprend les soldes de bilan, le résultat et la liste de vos clients.</p>
    ${
      ui.pendingOpening
        ? html`${openingPreview(ui.pendingOpening.opening, ui.pendingOpening.fileName)}
            <div style="display:flex;gap:8px">
              <button class="btn btn-primary" data-action="opening-import">Importer ce bilan d'ouverture</button
              ><button class="btn btn-secondary" data-action="opening-cancel">Annuler</button>
            </div>`
        : field(
            'Fichier des écritures comptables (FEC)',
            html`<input class="input" type="file" accept=".txt,.csv" data-action="settings-fec-file" style="max-width:420px" />`,
          )
    }
  </div>`;
}

function dataTab() {
  // Sauvegarde ouverte en lecture seule (mode connecté) : affichée seule, à part des données en ligne.
  if (ui.backupView) return backupViewer();
  return html`${backupCard()}
    <div class="card" style="display:flex;flex-direction:column;gap:10px">
      <h2>Mes données</h2>
      <p class="text-muted" style="margin:0">
        ${ui.demo ? 'Démonstration : ces données fictives restent dans ce navigateur.' : 'Vos données sont enregistrées en base (hébergement à Paris), accessibles uniquement avec votre mot de passe et votre code de vérification.'}
        Elles vous appartiennent : téléchargez-les à tout moment (comptabilité, factures, clients, banque, journal d’audit), dans un format lisible par tout
        autre logiciel.
      </p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary" data-action="data-export">Exporter toutes mes données</button
        ><button class="btn btn-secondary" data-action="backup">Télécharger une copie de sauvegarde</button
        ><button class="btn btn-secondary" data-action="${ui.demo ? 'demo-exit' : 'sign-out'}">
          ${ui.demo ? 'Quitter la démonstration' : 'Se déconnecter'}
        </button>
      </div>
    </div>
    ${exportZipCard()}${restoreCard()}`;
}

/** Sauvegarde automatique quotidienne dans un dossier de l'ordinateur (app/backup-folder.js). */
function backupCard() {
  if (ui.demo) return '';
  const info = ui.backupInfo;
  if (info === undefined || info === null) {
    ui.backupInfo = false;
    backupStatus().then((i) => {
      ui.backupInfo = i;
      render();
    });
  }
  const i = info || {};
  const when = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  return html`<div class="card" style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">
    <h2>Sauvegarde automatique</h2>
    <p class="text-muted" style="margin:0">
      Chaque jour, à l’ouverture de Nexus, une copie complète de vos données est enregistrée dans le dossier de votre choix ; les 30 dernières sont gardées.
      Choisissez un dossier OneDrive, Google Drive ou Dropbox : la copie part aussi en dehors de votre ordinateur.
    </p>
    ${
      !backupSupported()
        ? html`<p style="margin:0">
            Ce navigateur ne permet pas d’écrire dans un dossier : ouvrez Nexus avec Edge ou Chrome, ou téléchargez une copie ci-dessous.
          </p>`
        : i.folder
          ? html`<p style="margin:0">
                Dossier : <strong>${i.folder}</strong>${i.last ? html` · dernière copie le ${when(i.last.at)}` : ''}
                ${i.needsPermission ? html` · ${badge('En pause : autorisation à renouveler', 'warning')}` : ''}
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${i.needsPermission ? html`<button class="btn btn-primary" data-action="backup-resume">Autoriser et sauvegarder</button>` : ''}
                <button class="btn btn-secondary" data-action="backup-folder">Changer de dossier</button
                ><button class="btn btn-secondary" data-action="backup-stop">Arrêter</button>
              </div>`
          : html`<div><button class="btn btn-primary" data-action="backup-folder">Choisir le dossier de sauvegarde</button></div>`
    }
  </div>`;
}

function displayTab() {
  return html`<div class="card" style="display:flex;flex-direction:column;gap:10px">
    <h2>Affichage</h2>
    <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
      ><input type="checkbox" data-action="mode" ${ui.mode === 'avance' ? raw('checked') : ''} />Mode avancé : afficher la comptabilité (balance, grand livre,
      journaux, FEC)</label
    >
  </div>`;
}

/** Même présentation que les Paramètres de Nexus RH : barre latérale groupée, une rubrique à la fois. */
export function viewSettings(arg) {
  const active = settingsTab(arg);
  const visible = SETTINGS_TABS.filter((t) => t.visible());
  const sidebar = SETTINGS_GROUPS.map((g) => {
    const tabs = visible.filter((t) => t.group === g.key);
    if (!tabs.length) return '';
    return html`<div class="nav-section-label">${g.label}</div>
      ${tabs.map(
        (t) =>
          html`<button
            type="button"
            class="nav-item ${t === active ? 'active' : ''}"
            data-href="#/parametres/${t.key}"
            ${t === active ? raw('aria-current="page"') : ''}
          >
            <span class="nav-icon">${raw(ICONS[t.icon])}</span><span class="nav-label">${t.label}</span>
          </button>`,
      )}`;
  });
  return html`${viewHeader('Paramètres', 'Entreprise, facturation, sécurité et préférences d’affichage.')}
    <div class="parametres-layout">
      <nav class="parametres-sidebar-desktop" aria-label="Rubriques des paramètres">${sidebar}</nav>
      <select class="input parametres-tab-select" data-action="settings-tab" aria-label="Rubrique des paramètres">
        ${visible.map((t) => opt(t.key, t.label, t === active))}
      </select>
      <div class="parametres-content">${active.render()}</div>
    </div>`;
}
