/**
 * Fiche d'un devis : statut (en attente, accepté, refusé, expiré, facturé), marquage accepté / refusé à
 * la main avec date et motif (annulable), historique des envois et des marquages ; en-tête de
 * l'émetteur (« EI » accolé au nom) ; points à vérifier avant l'émission ; CGV jointes.
 */

import { QUOTE_EVENTS, quoteHistory, quoteState } from '../../core/quote-status.js?v=1dc2b5f';
import { quoteChecklist } from '../../core/quote-terms.js?v=1dc2b5f';
import { identificationLine, issuerNameParts } from '../../core/company-identity.js?v=1dc2b5f';
import { docLabels, legalFormLine } from '../../core/doc-i18n.js?v=1dc2b5f';
import { html, raw } from '../html.js?v=1dc2b5f';
import { frDate, today, ui, ws } from '../state.js?v=1dc2b5f';
import { badge } from '../ui/common.js?v=1dc2b5f';
import { parisDateTime } from '../ventes-server.js?v=1dc2b5f';

/** Statut d'un devis émis (acceptation en ligne comprise). */
export const quoteStatusOf = (inv) => quoteState(ws.book, inv, { acceptance: ui.quoteAcceptances?.[inv.id] || null, today: today() });

/** Badge du statut, avec sa date (liste des devis). */
export function quoteBadge(inv) {
  const s = quoteStatusOf(inv);
  const when = s.date ? ` le ${frDate(s.date)}` : '';
  const label = s.key === 'accepted' ? `Accepté${s.source === 'en ligne' ? ' en ligne' : ''}${when}` : s.key === 'refused' ? `Refusé${when}` : s.label;
  return badge(label, s.tone);
}

/** En-tête de l'émetteur dans l'aperçu : nom (et « EI » accolé, discret), adresse, SIREN et immatriculation, TVA, forme. */
export function issuerBlock(company, lang) {
  const p = issuerNameParts(company);
  const L = docLabels(lang);
  const lines = [
    company.address,
    identificationLine(company, lang),
    company.vatNumber ? `${L.vatNo} ${company.vatNumber}` : '',
    legalFormLine(company, lang),
  ].filter(Boolean);
  return html`<strong>${p.name}</strong>${p.suffix ? html` <span class="issuer-ei">${p.suffix}</span>` : ''}${lines.map((l) => html`<br />${l}`)}`;
}

/** Points à vérifier avant l'émission (adresses, mentions commerciales du devis) : signalés, jamais bloquants. */
export function checklistBox(inv) {
  const list = quoteChecklist(inv, ws.company);
  if (!list.length) return '';
  const required = list.filter((x) => x.level === 'obligatoire');
  const advice = list.filter((x) => x.level !== 'obligatoire');
  const item = (x) => html`<li>${x.message}${x.href ? html` <a href="${x.href}">Compléter</a>` : ''}</li>`;
  return html`<div class="notice-gold quote-checklist no-print" role="note" style="margin-bottom:14px">
    <strong>À vérifier avant d’émettre${inv.type === 'quote' ? ' ce devis' : ''}</strong>
    ${
      required.length
        ? html`<p style="margin:6px 0 2px">Mentions attendues :</p>
            <ul style="margin:0">
              ${required.map(item)}
            </ul>`
        : ''
    }
    ${
      advice.length
        ? html`<p style="margin:6px 0 2px">Conseillé :</p>
            <ul style="margin:0">
              ${advice.map(item)}
            </ul>`
        : ''
    }
    <p class="text-muted" style="margin:6px 0 0;font-size:12.5px">
      Repères donnés à titre indicatif, sans prétendre à l’exhaustivité : les mentions dépendent de votre activité ; en cas de doute, faites relire vos
      documents par un professionnel.
    </p>
  </div>`;
}

/** Aperçu des conditions générales de vente figées avec la pièce. */
export function termsPreview(inv, lang) {
  if (!String(inv.terms || '').trim()) return '';
  return html`<details class="terms-preview" style="margin-top:16px">
    <summary style="cursor:pointer">${docLabels(lang).termsTitle} (jointes, page à part sur le PDF)</summary>
    <div class="terms-text">${inv.terms}</div>
  </details>`;
}

/** Carte du statut d'un devis émis : marquage manuel, annulation, historique. */
export function quoteStatusCard(inv) {
  const s = quoteStatusOf(inv);
  const history = quoteHistory(ws.book, inv.id);
  const marking = ui.quoteMark?.id === inv.id ? ui.quoteMark : null;
  const canMark = !['invoiced'].includes(s.key) && s.source !== 'en ligne';
  const describe = () => {
    if (s.key === 'accepted' && s.source === 'manuel') return `Marqué accepté le ${frDate(s.date)}${s.detail ? ` — ${s.detail}` : ''}.`;
    if (s.key === 'refused') return `Marqué refusé le ${frDate(s.date)}${s.detail ? ` — motif : ${s.detail}` : ''}.`;
    if (s.key === 'expired') return `Sans réponse, la date de validité (${frDate(inv.dueDate)}) est passée.`;
    if (s.key === 'invoiced') return 'Une facture reprend ce devis.';
    if (s.key === 'accepted') return `Accepté en ligne le ${parisDateTime(ui.quoteAcceptances[inv.id].at)} par ${s.by}.`;
    return 'En attente de la réponse du client.';
  };
  return html`<div class="card no-print quote-status-card" style="margin-top:20px;display:flex;flex-direction:column;gap:10px">
    <h2>Statut du devis ${quoteBadge(inv)}</h2>
    <p style="margin:0">${describe()}</p>
    ${
      marking
        ? html`<form data-form="quote-mark" class="form-grid" style="align-items:end">
            <input type="hidden" name="id" value="${inv.id}" /><input type="hidden" name="status" value="${marking.status}" />
            <label class="form-field"
              >Date de la réponse du client<input class="input" type="date" name="date" value="${today()}" max="${today()}" required
            /></label>
            <label class="form-field"
              >${marking.status === 'refused' ? 'Motif du refus (facultatif)' : 'Commentaire (facultatif)'}<input
                class="input"
                name="reason"
                maxlength="300"
                placeholder="${marking.status === 'refused' ? 'Ex. : budget dépassé' : 'Ex. : accord par e-mail'}"
            /></label>
            <div style="display:flex;gap:8px">
              <button class="btn btn-primary" type="submit">${marking.status === 'refused' ? 'Enregistrer le refus' : 'Enregistrer l’acceptation'}</button>
              <button class="btn-link" type="button" data-action="quote-mark-cancel">Annuler</button>
            </div>
          </form>`
        : canMark
          ? html`<div style="display:flex;gap:8px;flex-wrap:wrap">
              ${
                s.source === 'manuel'
                  ? html`<button class="btn btn-secondary" data-action="quote-unmark" data-id="${inv.id}">Annuler le marquage</button>`
                  : html`<button class="btn btn-secondary" data-action="quote-mark" data-id="${inv.id}" data-index="accepted">Marquer comme accepté</button
                      ><button class="btn btn-secondary" data-action="quote-mark" data-id="${inv.id}" data-index="refused">Marquer comme refusé</button>`
              }
            </div>`
          : ''
    }
    ${
      history.length
        ? html`<div>
            <h3 class="form-subsection-title" style="margin:6px 0">Historique</h3>
            <ul class="quote-history" style="margin:0;padding-left:18px">
              ${history.map((e) => {
                // Suffixe « (2) » ajouté pour distinguer deux marquages identiques le même jour : non affiché.
                const detail = String(e.detail || '').replace(/\s*\(\d+\)$/, '');
                return html`<li>${frDate(e.date)} — ${QUOTE_EVENTS[e.status].label}${detail ? raw(' : ') : ''}${detail}</li>`;
              })}
            </ul>
          </div>`
        : html`<p class="text-muted" style="margin:0;font-size:13px">Aucun envoi enregistré pour l’instant.</p>`
    }
  </div>`;
}
