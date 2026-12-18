/**
 * Signature d'un devis en ligne (page publique, sans compte) : le client ouvre le lien reçu de son
 * fournisseur, lit le devis (dans la langue du devis), le télécharge en PDF et clique « Bon pour
 * accord » en tapant son nom. La base enregistre la date et l'heure, le nom saisi et l'empreinte
 * SHA-256 du devis accepté (migration 0039). Le secret du lien est dans le fragment (#) de
 * l'adresse : il n'est envoyé qu'aux fonctions quote_signature / sign_quote, jamais dans un journal.
 * Couleur du devis (migration 0042, hors de l'empreinte) : page et PDF dans la couleur choisie par le
 * fournisseur ; sans elle, bleu marine.
 */

import { PUBLIC_MESSAGES, publicRpc } from './public-rpc.js?v=8ce4c17';
import { html } from './html.js?v=8ce4c17';
import { descriptionPoints, docDate, docLabels, docLang, docMoney, docRate, isFranchiseDoc, lineDiscount, printedMentions } from '../core/doc-i18n.js?v=8ce4c17';
import { qtyWithUnit } from '../core/units.js?v=8ce4c17';
import { lineHt } from '../core/invoices.js?v=8ce4c17';
import { identificationLine, issuerNameParts } from '../core/company-identity.js?v=8ce4c17';
import { cssVars, isDocColor } from '../core/doc-colors.js?v=8ce4c17';

const root = document.getElementById('portal-root');
const token = location.hash.slice(1);
let data = null;

/** Textes de la page, dans la langue du devis. */
const T = {
  fr: {
    heading: 'Devis à accepter en ligne',
    loadingError: 'Devis indisponible',
    incomplete: 'Ce lien est incomplet : ouvrez-le directement depuis l’e-mail reçu, ou demandez-en un nouveau à votre fournisseur.',
    validUntil: (d) => `Valable jusqu’au ${d}`,
    pdf: 'Télécharger le devis (PDF)',
    acceptTitle: 'Bon pour accord',
    name: 'Vos prénom et nom',
    agree: 'J’ai lu ce devis et je l’accepte, « bon pour accord ». La date et l’heure de mon acceptation, mon nom et l’empreinte du devis sont enregistrés.',
    agreeTerms: 'J’ai lu et j’accepte les conditions générales de vente jointes au devis.',
    termsTitle: 'Conditions générales de vente',
    termsHint: 'Elles font partie du devis : les accepter fait partie du « bon pour accord ».',
    submit: 'Bon pour accord',
    accepted: (at, by) => `Devis accepté le ${at} par ${by}.`,
    thanks: 'Merci : votre acceptation est enregistrée et transmise à votre fournisseur.',
    expired: (d) => `Ce devis n’est plus valable depuis le ${d} : demandez-en un nouveau à votre fournisseur.`,
    hash: 'Empreinte SHA-256 du devis',
    contact: 'Une question ? Contactez',
    linkUntil: (d) => `Lien personnel valable jusqu’au ${d}, à ne pas transférer. Page proposée par Nexus Gestion.`,
    pdfError: 'Le PDF n’a pas pu être préparé : réessayez, ou demandez-le à votre fournisseur.',
    service: 'Service momentanément indisponible : réessayez dans quelques minutes.',
  },
  en: {
    heading: 'Quote awaiting your approval',
    loadingError: 'Quote unavailable',
    incomplete: 'This link is incomplete: open it directly from the e-mail you received, or ask your supplier for a new one.',
    validUntil: (d) => `Valid until ${d}`,
    pdf: 'Download the quote (PDF)',
    acceptTitle: 'Approval',
    name: 'Your first and last name',
    agree: 'I have read this quote and accept it. The date and time of my acceptance, my name and the quote fingerprint are recorded.',
    agreeTerms: 'I have read and accept the general terms and conditions of sale attached to the quote.',
    termsTitle: 'General terms and conditions of sale',
    termsHint: 'They are part of the quote: accepting the quote includes accepting them.',
    submit: 'Accept the quote',
    accepted: (at, by) => `Quote accepted on ${at} by ${by}.`,
    thanks: 'Thank you: your acceptance has been recorded and sent to your supplier.',
    expired: (d) => `This quote expired on ${d}: please ask your supplier for a new one.`,
    hash: 'SHA-256 fingerprint of the quote',
    contact: 'Any question? Contact',
    linkUntil: (d) => `Personal link valid until ${d}, do not forward. Page provided by Nexus Gestion.`,
    pdfError: 'The PDF could not be generated: try again, or ask your supplier for it.',
    service: 'Service temporarily unavailable: please try again in a few minutes.',
  },
};
const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const dateTime = (iso, lang) =>
  new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

// Erreurs techniques (réseau, lien invalide) expliquées en clair, dans la langue du devis.
const rpc = (fn, args, lang = 'fr') => publicRpc(fn, args, PUBLIC_MESSAGES[lang] || PUBLIC_MESSAGES.fr);

function toast(message, error = false) {
  const el = Object.assign(document.createElement('div'), { className: `toast toast-${error ? 'error' : 'success'}`, textContent: message });
  document.getElementById('toast-root').append(el);
  setTimeout(() => el.remove(), 6000);
}

/** Le devis lui-même : lignes, totaux et mentions, comme sur le PDF. */
function quoteSheet(q, lang) {
  // Franchise en base de TVA : ni HT ni TTC (« Prix unitaire », « Total à payer »).
  const vatFree = isFranchiseDoc(q, q.issuer);
  const L = docLabels(lang, { franchise: vatFree });
  const m = (c) => docMoney(c, lang);
  const exempt = q.totals.vatBreakdown.every((v) => v.rateBp === 0);
  const colored = isDocColor(data.docColor);
  return html`<div class="card signature-quote${colored ? ' doc-colored' : ''}" lang="${lang}" ${colored ? html`style="${cssVars(data.docColor)}"` : ''}>
    <div class="portal-doc-head">
      <div>
        <h2 style="margin:0">${L.titles.quote} ${q.number}</h2>
        <p class="text-muted" style="margin:4px 0 0">${L.date} ${docDate(q.issueDate)} · ${T[lang].validUntil(docDate(q.dueDate))}</p>
      </div>
      <p style="margin:0;overflow-wrap:anywhere">
        <strong>${issuerNameParts(q.issuer).name}</strong
        >${issuerNameParts(q.issuer).suffix ? html` <span class="issuer-ei">${issuerNameParts(q.issuer).suffix}</span>` : ''}<br /><span class="text-muted"
          >${q.issuer.address || ''}${q.issuer.siren ? ` · ${identificationLine(q.issuer, lang)}` : ''}</span
        >
      </p>
    </div>
    <p style="margin:14px 0 6px;overflow-wrap:anywhere">
      <span class="text-muted">${L.client}</span><br /><strong>${q.client.name}</strong><br />${q.client.address || ''}
    </p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="${L.label}">
      <table class="table">
        <thead>
          <tr>
            <th>${L.label}</th>
            <th class="num">${L.qty}</th>
            <th class="num">${L.unitPrice}</th>
            ${exempt ? '' : html`<th class="num">${L.vat}</th>`}
            <th class="num">${L.totalHt}</th>
          </tr>
        </thead>
        <tbody>
          ${q.lines.map(
            (l) =>
              html`<tr>
                <td>
                  ${l.label}${l.discountBp ? html`<br /><span class="text-muted">${lineDiscount(l, lang)}</span>` : ''}${
                    descriptionPoints(l.description).length
                      ? html`<ul class="doc-points line-points">
                          ${descriptionPoints(l.description).map((p) => html`<li>${p}</li>`)}
                        </ul>`
                      : ''
                  }
                </td>
                <td class="num">${qtyWithUnit(l, lang)}</td>
                <td class="num">${m(l.unitPrice)}</td>
                ${exempt ? '' : html`<td class="num">${docRate(l.vatRateBp, lang)}</td>`}
                <td class="num">${m(lineHt(l))}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <table class="totals-table" style="margin-top:12px">
      <tbody>
        ${
          vatFree
            ? ''
            : html`<tr>
                <td>${L.totalHt}</td>
                <td class="num">${m(q.totals.totalHt)}</td>
              </tr>`
        }
        ${q.totals.vatBreakdown
          .filter((v) => v.vat)
          .map(
            (v) =>
              html`<tr>
                <td>${L.vat} ${docRate(v.rateBp, lang)}</td>
                <td class="num">${m(v.vat)}</td>
              </tr>`,
          )}
        <tr class="grand">
          <td>${L.totalTtc}</td>
          <td class="num">${m(q.totals.totalTtc)}</td>
        </tr>
      </tbody>
    </table>
    ${
      descriptionPoints(q.description).length
        ? html`<section class="doc-description">
            <h3>${L.descriptionTitle}</h3>
            <ul class="doc-points">
              ${descriptionPoints(q.description).map((p) => html`<li>${p}</li>`)}
            </ul>
          </section>`
        : ''
    }
    <div class="mentions">${printedMentions(q).map((x) => html`<div>${x}</div>`)}</div>
    ${
      String(q.terms || '').trim()
        ? html`<details class="terms-preview signature-terms" style="margin-top:14px" open>
            <summary style="cursor:pointer"><strong>${T[lang].termsTitle}</strong></summary>
            <p class="text-muted" style="margin:6px 0 0;font-size:13px">${T[lang].termsHint}</p>
            <div class="terms-text" tabindex="0" role="region" aria-label="${T[lang].termsTitle}">${q.terms.trim()}</div>
          </details>`
        : ''
    }
  </div>`;
}

function acceptBlock(lang) {
  const t = T[lang];
  const q = data.quote;
  if (data.acceptance)
    return html`<div class="card signature-done" role="status">
      <p style="margin:0"><span class="badge badge-success">✓</span> <strong>${t.accepted(dateTime(data.acceptance.at, lang), data.acceptance.by)}</strong></p>
      ${data.acceptance.hash ? html`<p class="text-muted" style="margin:6px 0 0;font-size:13px;overflow-wrap:anywhere">${t.hash} : <span class="mono">${data.acceptance.hash}</span></p>` : ''}
    </div>`;
  if (q.dueDate < todayIso()) return html`<div class="card portal-error" role="alert"><p style="margin:0">${t.expired(docDate(q.dueDate))}</p></div>`;
  return html`<form class="portal-accept" data-sign>
    <h2 style="margin:0">${t.acceptTitle}</h2>
    <label class="form-field" for="sign-name"
      >${t.name}<input class="input" id="sign-name" name="name" required minlength="2" maxlength="120" autocomplete="name"
    /></label>
    <label class="form-field-checkbox" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" name="agree" required />${t.agree}</label>
    ${
      String(q.terms || '').trim()
        ? html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:flex-start"
            ><input type="checkbox" name="agreeTerms" required />${t.agreeTerms}</label
          >`
        : ''
    }
    <p class="text-muted" style="margin:0;font-size:12.5px;overflow-wrap:anywhere">${t.hash} : <span class="mono">${data.document_hash}</span></p>
    <div><button class="btn btn-primary" type="submit">${t.submit}</button></div>
  </form>`;
}

function render() {
  const q = data.quote;
  const lang = docLang(q);
  const t = T[lang];
  document.documentElement.lang = lang;
  root.innerHTML = html`<header class="portal-header">
      <div>
        <p class="text-muted" style="margin:0">${t.heading}</p>
        <h1 style="margin:0">${data.company.name}</h1>
      </div>
      <button type="button" class="btn btn-secondary" data-pdf>${t.pdf}</button>
    </header>
    ${acceptBlock(lang)} ${quoteSheet(q, lang)}
    <footer class="portal-footer text-muted">
      ${t.contact}
      ${data.company.name}${data.company.email ? html` : <a href="mailto:${data.company.email}">${data.company.email}</a>` : ''}${data.company.phone ? html` · ${data.company.phone}` : ''}.<br />
      ${t.linkUntil(docDate(String(data.expires_at).slice(0, 10)))}
    </footer>`.s;
}

function fail(message, lang = 'fr') {
  root.innerHTML = html`<div class="card portal-error" role="alert">
    <h1 style="margin-top:0">${T[lang].loadingError}</h1>
    <p>${message}</p>
  </div>`.s;
}

async function downloadPdf() {
  const q = data.quote;
  try {
    const { invoicePdf } = await import('./facturx-ui.js?v=8ce4c17');
    const bytes = await invoicePdf(q, q.issuer, { docColor: isDocColor(data.docColor) ? data.docColor : undefined });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `devis-${q.number}.pdf` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    console.warn('PDF', err);
    toast(T[docLang(q)].pdfError, true);
  }
}

root.addEventListener('click', (e) => {
  if (e.target.closest('[data-pdf]')) downloadPdf();
});

root.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const lang = docLang(data.quote);
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    data.acceptance = await rpc('sign_quote', { p_token: token, p_name: new FormData(form).get('name'), p_hash: data.document_hash }, lang);
    render();
    const done = root.querySelector('.signature-done');
    if (done) {
      done.tabIndex = -1;
      done.focus();
    }
    toast(T[lang].thanks);
  } catch (err) {
    button.disabled = false;
    toast(err.message, true);
  }
});

async function start() {
  if (!/^[0-9a-f]{64}$/.test(token)) return fail(T.fr.incomplete);
  try {
    data = await rpc('quote_signature', { p_token: token });
    document.title = `${docLabels(docLang(data.quote)).names.quote} ${data.quote.number} · ${data.company.name}`;
    render();
  } catch (err) {
    fail(err.message);
  }
}

window.addEventListener('hashchange', () => location.reload());
start();
