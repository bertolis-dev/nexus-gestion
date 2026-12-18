/**
 * Paramètres › Alertes par e-mail : un récapitulatif chaque matin au dirigeant (solde bancaire sous un
 * seuil, échéances fiscales dans les 7 jours, factures clients en retard, stock bas), au plus un par jour,
 * envoyé par la base comme les relances automatiques (migration 0040). Aperçu du récapitulatif.
 */

import { alertSettings } from '../../core/alerts.js?v=6eebe11';
import { field, html, raw } from '../html.js?v=6eebe11';
import { cloudState, ui, ws } from '../state.js?v=6eebe11';
import { badge } from '../ui/common.js?v=6eebe11';
import { SERVER_UPDATE_0040, serverHas } from '../capabilities.js?v=6eebe11';
import { localPreview } from '../actions/alerts.js?v=6eebe11';

const amount = (c) => (Number.isSafeInteger(c) && c ? (c / 100).toFixed(2).replace('.', ',') : '');
const ownerOnly = () => !ui.demo && Boolean(cloudState.role) && cloudState.role !== 'dirigeant';
const check = (name, on, label) =>
  html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
    ><input type="checkbox" name="${name}" ${on ? raw('checked') : ''} />${label}</label
  >`;

export function alertsSettingsTab() {
  if (!ui.demo && !serverHas('alerts'))
    return html`<div class="card">
      <h2>Alertes par e-mail</h2>
      <p style="margin:0">${SERVER_UPDATE_0040.alerts}</p>
    </div>`;
  const a = alertSettings(ws.company);
  const account = ui.demo ? 'adresse de votre compte' : cloudState.session?.user?.email || 'adresse de votre compte';
  return html`${ownerOnly() ? html`<div class="notice-gold">Ces réglages sont modifiables par le dirigeant de l’entreprise uniquement.</div>` : ''}
    ${
      ui.demo
        ? html`<div class="notice-gold">
            Démonstration : aucun e-mail ne part ; l’aperçu ci-dessous montre le récapitulatif que vous recevriez demain matin.
          </div>`
        : !cloudState.emailReady
          ? html`<div class="notice-gold">
              L’envoi d’e-mails par Nexus Gestion n’est pas encore en service : vos réglages sont gardés, les alertes partiront dès sa mise en service.
            </div>`
          : ''
    }
    <form class="card" data-form="alerts-settings" style="display:flex;flex-direction:column;gap:12px;min-width:0">
      <h2>Alertes par e-mail</h2>
      <p class="text-muted" style="margin:0">
        Chaque matin (vers 8 h ou 9 h), un seul e-mail récapitule ce qui demande votre attention, seulement s’il y a du nouveau : un point déjà signalé n’est
        pas répété le lendemain.
      </p>
      <fieldset class="settings-fieldset" style="display:flex;flex-direction:column;gap:12px;min-width:0" ${ownerOnly() ? raw('disabled') : ''}>
        ${check('enabled', a.enabled, html`<strong>Recevoir le récapitulatif quotidien</strong>`)}
        ${field(
          'Adresse de réception',
          html`<input class="input" name="email" type="email" maxlength="200" value="${a.email}" placeholder="${account}" autocomplete="email" />`,
          { hint: 'Laissez vide pour l’adresse de votre compte. Chaque e-mail contient un lien de désinscription.' },
        )}
        <fieldset class="choice-group">
          <legend>Points à surveiller</legend>
          ${check('bank', a.bank, 'Solde bancaire sous un seuil')}
          ${field('Seuil du solde bancaire (€)', html`<input class="input" name="bankThreshold" inputmode="decimal" value="${amount(a.bankThreshold)}" placeholder="Ex. : 2 000" />`)}
          ${check('deadlines', a.deadlines, 'Échéances de l’échéancier dans les 7 jours, tant qu’elles ne sont pas réglées (TVA, URSSAF, impôts, CFE, DSN…)')}
          ${check('late', a.late, 'Facture client en retard')}
          <div class="form-grid">
            ${field('Retard de plus de (jours)', html`<input class="input" name="lateDays" inputmode="numeric" value="${String(a.lateDays)}" />`)}
            ${field('Reste dû d’au moins (€)', html`<input class="input" name="lateMin" inputmode="decimal" value="${amount(a.lateMin)}" placeholder="0" />`)}
          </div>
          ${check('stock', a.stock, 'Article sous son seuil d’alerte de stock')}
        </fieldset>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" type="submit">Enregistrer les alertes</button>
          <button class="btn btn-secondary" type="button" data-action="alerts-preview">Aperçu du récapitulatif</button>
        </div>
      </fieldset>
    </form>
    ${previewCard()}`;
}

function previewCard() {
  const p = ui.alertsPreview || (ui.demo ? localPreview() : null);
  if (!p) return '';
  if (p.loading) return html`<div class="card"><p class="text-muted" style="margin:0">Préparation de l’aperçu…</p></div>`;
  const items = p.items || [];
  return html`<section class="card alerts-preview" aria-labelledby="alerts-preview-title" style="min-width:0">
    <h2 id="alerts-preview-title">Aperçu du récapitulatif</h2>
    ${
      items.length
        ? html`<p class="text-muted" style="margin:0 0 8px">
              À : ${p.recipient || 'adresse de votre compte'} · Objet : ${p.message.subject}
              ${items.some((i) => i.sent) ? html` · ${badge(`${items.filter((i) => i.sent).length} point(s) déjà signalé(s), pas répété(s)`, 'muted')}` : ''}
            </p>
            <pre class="alerts-preview-body">${p.message.body}</pre>`
        : html`<p style="margin:0">Rien à signaler aujourd’hui avec ces réglages : aucun e-mail ne partirait.</p>`
    }
  </section>`;
}
