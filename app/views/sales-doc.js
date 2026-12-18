/**
 * Fiche d'une pièce de vente (facture, avoir, acompte, devis, bon de commande, bon de livraison) :
 * aperçu imprimable dans la langue de la pièce, actions, signature du devis en ligne, livraisons.
 */

import { checkInvoice, computeTotals, isCommercial, isVatExempt, lineHt } from '../../core/invoices.js?v=8ce4c17';
import { descriptionPoints, docLabels, docLang, docMoney, docRate, isFranchiseDoc, lineDiscount, natureLine, printedMentions } from '../../core/doc-i18n.js?v=8ce4c17';
import { qtyWithUnit } from '../../core/units.js?v=8ce4c17';
import { DELIVERY_STATUS, ORDER_DIRECTIONS, deliveryStatus, invoiceOf, orderDeliveries } from '../../core/orders.js?v=8ce4c17';
import { invoicePaymentQr } from '../../core/epc.js?v=8ce4c17';
import { REMINDER_STEPS, dueReminderLevel, invoiceEmail, reminderMessage } from '../../core/reminders.js?v=8ce4c17';
import { html } from '../html.js?v=8ce4c17';
import { canStoreDocColors, cloudState, eur, frDate, pct, today, ui, ws } from '../state.js?v=8ce4c17';
import { cssVars, pieceColorId } from '../../core/doc-colors.js?v=8ce4c17';
import { docColorPicker } from '../ui/doc-color.js?v=8ce4c17';
import { isUnconfirmed } from '../sync-ui.js?v=8ce4c17';
import { badge, viewHeader } from '../ui/common.js?v=8ce4c17';
import { qrSvg } from '../ui/qr.js?v=8ce4c17';
import { SERVER_UPDATE, parisDateTime, serverReady } from '../ventes-server.js?v=8ce4c17';
import { lifecycleCard } from './expenses.js?v=8ce4c17';
import { checklistBox, issuerBlock, quoteStatusCard, termsPreview } from './quote-card.js?v=8ce4c17';
import { rebillNotice } from './rebill.js?v=8ce4c17';
import { invoiceEmailsCard } from './invoice-emails.js?v=8ce4c17';
import { paymentsCard } from './payment-card.js?v=8ce4c17';

/** QR code de virement SEPA sous la facture (reste dû), pour payer depuis l'application de sa banque. */
function paymentQrBlock(inv, company, outstanding) {
  const payload = invoicePaymentQr(inv, company, outstanding);
  if (!payload) return '';
  return html`<div class="payment-qr">
    ${qrSvg(payload, { size: 112, label: `QR code de paiement de la facture ${inv.number}` })}
    <div>
      <strong>Payer par virement</strong>
      <p class="text-muted">
        Scannez ce code avec l’application de votre banque : bénéficiaire, IBAN, montant (${eur(outstanding)}) et référence sont pré-remplis.
      </p>
    </div>
  </div>`;
}

/** Couleur de la pièce : changée tout de suite, aperçu, PDF, impression et signature en ligne compris. */
function colorCard(inv, name) {
  const issued = inv.status === 'issued';
  const locked = issued && !canStoreDocColors();
  return html`<div class="card no-print doc-color-card">
    ${docColorPicker({
      selected: pieceColorId(inv, ws.company),
      name: 'doc-color-view',
      legend: `Couleur ${/^a/i.test(name) ? 'de l’' : /^facture/i.test(name) ? 'de la ' : 'du '}${name.toLowerCase()}`,
      forId: inv.id,
      disabled: locked,
      hint: locked
        ? 'Seul le dirigeant peut changer la couleur d’une pièce émise tant que la mise à jour de la base (migration 0042) n’est pas appliquée.'
        : issued
          ? 'Présentation seulement : le contenu de la pièce émise ne change pas. Le PDF, l’impression et la page de signature en ligne prennent cette couleur.'
          : 'Couleur par défaut : Paramètres › Conditions de vente.',
    })}
  </div>`;
}

const NAMES = { quote: 'Devis', order: 'Bon de commande', delivery: 'Bon de livraison', credit: 'Avoir', deposit: 'Facture d’acompte' };

/** Devis : acceptation en ligne (nom, date et heure, empreinte), ou envoi du lien de signature. */
function quoteSignatureCard(inv, invoicedFrom) {
  const accepted = ui.quoteAcceptances?.[inv.id];
  if (accepted)
    return html`<div class="card no-print quote-accepted" style="margin-top:20px;display:flex;flex-direction:column;gap:8px">
      <h2>${badge('Accepté', 'success')} Bon pour accord du client</h2>
      <p style="margin:0">
        Accepté ${accepted.online || accepted.hash ? 'en ligne' : 'depuis l’espace client'} le <strong>${parisDateTime(accepted.at)}</strong> par
        <strong>${accepted.by}</strong>.
      </p>
      ${accepted.hash ? html`<p class="text-muted" style="margin:0;font-size:13px;overflow-wrap:anywhere">Empreinte SHA-256 du devis accepté : <span class="mono">${accepted.hash}</span></p>` : ''}
      ${
        invoicedFrom
          ? ''
          : html`<div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-gold" data-action="quote-convert" data-id="${inv.id}">Établir la facture</button>
              <button class="btn btn-secondary" data-action="quote-deposit" data-id="${inv.id}">Demander un acompte de 30 %</button>
            </div>`
      }
    </div>`;
  if (invoicedFrom || inv.dueDate < today()) return '';
  const link = ui.signatureLink?.id === inv.id ? ui.signatureLink : null;
  const blocked = ui.signatureBlocked === inv.id;
  const subject = `Devis ${inv.number} — ${ws.company.name}`;
  const body = link
    ? `Bonjour,\n\nVoici le devis ${inv.number}. Vous pouvez le consulter et l'accepter en ligne (« bon pour accord ») à cette adresse :\n${link.url}\n\nLien valable jusqu'au ${frDate(link.expiresAt.slice(0, 10))}.\n\nCordialement,\n${ws.company.name}`
    : '';
  const email = invoiceEmail(ws, inv);
  return html`<div class="card no-print" style="margin-top:20px;display:flex;flex-direction:column;gap:10px">
    <h2>Signature en ligne</h2>
    <p class="text-muted" style="margin:0">
      Le client reçoit un lien personnel : il consulte le devis et clique « Bon pour accord » en tapant son nom. La date, l’heure, son nom et l’empreinte du
      devis accepté sont enregistrés ; le devis passe alors en « Accepté » ici.
    </p>
    ${blocked ? html`<div class="notice-gold server-update" role="status">${ui.demo ? 'En démonstration, aucun lien public n’est créé : la signature en ligne fonctionne avec un compte Nexus.' : SERVER_UPDATE.signatures}</div>` : ''}
    ${
      link
        ? html`<div class="notice-gold" style="display:flex;flex-direction:column;gap:8px">
            <strong>Lien de signature créé : copiez-le maintenant, il ne sera plus affiché.</strong>
            <input class="input mono" readonly value="${link.url}" aria-label="Lien de signature du devis" data-select-on-focus />
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-gold btn-sm" data-action="client-link-copy" data-value="${link.url}">Copier le lien</button>
              <a
                class="btn btn-secondary btn-sm"
                href="mailto:${email ? encodeURIComponent(email) : ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}"
                >Préparer l’e-mail</a
              >
            </div>
          </div>`
        : ''
    }
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" data-action="quote-sign-link" data-id="${inv.id}">${link ? 'Créer un nouveau lien' : 'Envoyer pour signature'}</button>
      ${serverReady('signatures') ? html`<button class="btn-link" data-action="quote-sign-refresh" data-id="${inv.id}">Vérifier si le client a accepté</button>` : ''}
    </div>
  </div>`;
}

/** Bon de commande : état de livraison, bons de livraison et facture qui en découlent. */
function orderCard(inv) {
  const deliveries = orderDeliveries(ws.book, inv, { drafts: true });
  const status = DELIVERY_STATUS[deliveryStatus(ws.book, inv)];
  const invoice = invoiceOf(ws.book, inv);
  return html`<div class="card no-print" style="margin-top:20px;display:flex;flex-direction:column;gap:8px">
    <h2>Livraisons ${badge(status.label, status.tone)}</h2>
    ${inv.orderDirection ? html`<p class="text-muted" style="margin:0">${ORDER_DIRECTIONS[inv.orderDirection] || ''}${inv.clientRef ? ` · référence du client : ${inv.clientRef}` : ''}</p>` : ''}
    ${
      deliveries.length
        ? html`<ul style="margin:0;padding-left:18px">
            ${deliveries.map((d) => html`<li><a href="#/ventes/${d.id}">${d.number || 'Bon de livraison en brouillon'}</a>${d.number ? ` — livré le ${frDate(d.dueDate)}` : ''}</li>`)}
          </ul>`
        : html`<p class="text-muted" style="margin:0">Aucun bon de livraison pour l’instant.</p>`
    }
    ${invoice ? html`<p style="margin:0">Facture : <a href="#/ventes/${invoice.id}">${invoice.number || 'brouillon'}</a></p>` : ''}
  </div>`;
}

export function viewInvoice(id) {
  let inv;
  try {
    inv = ws.book.get(id);
  } catch {
    return html`<div class="empty-state">
      <h3>Facture introuvable</h3>
      <button class="btn btn-primary" data-href="#/ventes">Retour aux factures</button>
    </div>`;
  }
  const issued = inv.status === 'issued';
  const company = issued ? inv.issuer : ws.company;
  const franchise = isVatExempt(inv, company);
  const totals = issued ? inv.totals : computeTotals(inv, { franchise });
  const outstanding = issued ? ws.book.outstanding(inv) : null;
  const issues = issued ? [] : checkInvoice(inv, ws.company);
  const c = inv.client;
  const history = issued ? ws.reminderHistory(inv.id) : [];
  const lateDays = Math.floor((Date.parse(today()) - Date.parse(inv.dueDate)) / 86400000);
  const reminderLevel = dueReminderLevel(lateDays, history) || Math.min(3, Math.max(0, ...history.map((h) => h.level)) + 1);
  const reminder = invoiceEmail(ws, inv) && issued && outstanding > 0 ? reminderMessage(ws, inv.id, reminderLevel, today()) : null;
  const mailto = reminder
    ? `mailto:${ui.demo ? '' : encodeURIComponent(reminder.to)}?subject=${encodeURIComponent(reminder.subject)}&body=${encodeURIComponent(reminder.body)}`
    : '';
  const quote = inv.type === 'quote';
  const commercial = isCommercial(inv);
  const name = NAMES[inv.type] || 'Facture';
  const unconfirmed = issued && isUnconfirmed(inv);
  const invoicedFrom = quote && issued ? ws.book.invoices.find((i) => i.type === 'invoice' && i.quoteRef === inv.number) : null;
  const linkedInvoice = (inv.type === 'order' || inv.type === 'delivery') && issued ? invoiceOf(ws.book, inv) : null;
  const subtitle = !issued
    ? 'Brouillon : pas encore de numéro, modifiable.'
    : unconfirmed
      ? 'Émission en cours : numéro en attente de confirmation par le serveur. Impression et envoi disponibles dans un instant.'
      : quote
        ? invoicedFrom
          ? `Devis facturé (${invoicedFrom.number || 'facture en brouillon'})`
          : `Devis valable jusqu'au ${frDate(inv.dueDate)}`
        : inv.type === 'order'
          ? `Bon de commande — ${DELIVERY_STATUS[deliveryStatus(ws.book, inv)].label.toLowerCase()}${linkedInvoice ? `, facturé (${linkedInvoice.number || 'brouillon'})` : ''}`
          : inv.type === 'delivery'
            ? `Livré le ${frDate(inv.dueDate)}${inv.orderRef ? `, selon ${inv.orderRef}` : ''}${linkedInvoice ? ` — facturé (${linkedInvoice.number || 'brouillon'})` : ''}`
            : outstanding > 0
              ? `Reste dû : ${eur(outstanding)}`
              : inv.type === 'credit'
                ? `Avoir sur la facture ${inv.creditOf}`
                : ws.book.creditBlocker(inv)?.includes('entièrement annulée')
                  ? 'Annulée par avoir'
                  : 'Payée intégralement';
  const ordersOk = serverReady('orders');
  const actions = html` ${!issued ? html`<button class="btn btn-primary" data-action="invoice-issue-existing" data-id="${inv.id}">Émettre</button>${commercial && !quote ? '' : html`<button class="btn btn-gold" data-action="invoice-issue-send" data-id="${inv.id}">Émettre et envoyer</button>`}<button class="btn btn-secondary" data-href="#/ventes/modifier-${inv.id}">Modifier</button><button class="btn btn-secondary" data-action="invoice-delete" data-id="${inv.id}">Supprimer</button>` : ''}
  ${quote && issued && !unconfirmed ? html`<button class="btn btn-primary" data-action="quote-send" data-id="${inv.id}">Envoyer au client</button>` : ''}
  ${quote && issued && !invoicedFrom ? html`<button class="btn btn-gold" data-action="quote-convert" data-id="${inv.id}">Transformer en facture</button>` : ''}
  ${inv.type === 'order' && issued && !unconfirmed && ordersOk && deliveryStatus(ws.book, inv) !== 'full' ? html`<button class="btn btn-gold" data-action="order-deliver" data-id="${inv.id}">Créer le bon de livraison</button>` : ''}
  ${(inv.type === 'order' || inv.type === 'delivery') && issued && !unconfirmed && !linkedInvoice ? html`<button class="btn btn-gold" data-action="order-invoice" data-id="${inv.id}">Transformer en facture</button>` : ''}
  ${issued && !unconfirmed ? html`<button class="btn btn-secondary" data-action="print">Imprimer / PDF</button>` : ''}
  ${issued && commercial && !unconfirmed ? html`<button class="btn btn-secondary" data-action="invoice-pdf" data-id="${inv.id}">Télécharger le PDF</button>` : ''}
  ${issued && !commercial && !unconfirmed ? html`<button class="btn btn-primary" data-action="invoice-send" data-id="${inv.id}">Envoyer au client</button><button class="btn btn-secondary" data-action="invoice-pdf" data-id="${inv.id}">${inv.type === 'credit' ? 'Télécharger l’avoir (PDF)' : 'Télécharger la facture (PDF)'}</button><button class="btn btn-secondary" data-action="einvoice" data-id="${inv.id}">Facture électronique (XML)</button>` : ''}
  ${
    mailto && !commercial && !unconfirmed
      ? !ui.demo && cloudState.emailStatus?.configured !== false
        ? html`<button class="btn btn-gold" data-action="reminder-email" data-id="${inv.id}" data-index="${reminderLevel}">
            Relancer le client par e-mail
          </button>`
        : html`<a class="btn btn-gold" href="${mailto}" data-action="reminder-send" data-id="${inv.id}" data-index="${reminderLevel}">Relancer le client</a>`
      : ''
  }
  ${issued && inv.type !== 'credit' && !commercial && !ws.book.creditBlocker(inv) ? html`<button class="btn btn-secondary" data-action="credit-note" data-id="${inv.id}">Créer un avoir</button>` : ''}`;
  const historyNote = history.length
    ? html`<p class="text-muted no-print" style="margin:-6px 0 14px">
        Relances envoyées : ${history.map((h) => `${REMINDER_STEPS[h.level - 1]?.label.toLowerCase() || 'relance'} le ${frDate(h.date)}`).join(', ')}.
      </p>`
    : '';
  // Aperçu dans la langue de la pièce (fiche client ou choix sur la pièce).
  const lang = docLang(inv);
  // Franchise en base de TVA : « Prix unitaire », « Total », « Total à payer » (ni HT ni TTC).
  const vatFree = isFranchiseDoc(inv, company);
  const L = docLabels(lang, { franchise: vatFree });
  const m = lang === 'en' ? (x) => docMoney(x, 'en') : eur;
  const r = lang === 'en' ? (x) => docRate(x, 'en') : pct;
  const colon = lang === 'en' ? ':' : ' :';
  const noPrices = inv.type === 'delivery';
  const dueLabel = { quote: L.validUntil, order: L.plannedDelivery, delivery: L.deliveredOn }[inv.type] || `${L.dueDate}${colon}`;
  const party = { delivery: L.recipient, order: L.client, quote: L.client }[inv.type] || L.billedTo;
  const listed = inv.type === 'quote' ? 'devis' : commercial ? 'commandes' : 'factures';
  return html` <div class="no-print">
      <button class="btn-link" data-href="#/ventes">← Retour aux ${listed}</button
      >${viewHeader(unconfirmed ? `${name} en cours d’émission` : inv.number || `Brouillon (${name.toLowerCase()})`, subtitle, actions)}
    </div>
    ${historyNote}${rebillNotice(inv)}${commercial ? '' : invoiceEmailsCard(inv)}
    ${
      issues.length
        ? html`<div class="issues-box no-print" style="margin-bottom:14px">
            <strong>Avant émission, complétez :</strong>
            <ul>
              ${issues.map((i) => html`<li>${i.message}</li>`)}
            </ul>
          </div>`
        : ''
    }
    ${issued ? '' : checklistBox({ ...inv, client: c })} ${unconfirmed ? '' : colorCard(inv, name)}
    <article class="invoice-sheet print-area" lang="${lang}" style="${cssVars(pieceColorId(inv, ws.company))}">
      <div class="sheet-head">
        <div class="sheet-issuer">
          ${/^data:image\/(png|jpeg);base64,/.test(ws.company.logo || '') ? html`<img class="sheet-logo" src="${ws.company.logo}" alt="Logo de l’entreprise" />` : ''}
          <div class="party">${issuerBlock(company, lang)}</div>
        </div>
        <div>
          <h2 class="sheet-title">${L.titles[inv.type] || L.titles.invoice}</h2>
          <div class="gold-rule"></div>
          <div class="party">
            ${L.number} <strong>${inv.number || (lang === 'en' ? '(assigned on issue)' : '(attribué à l’émission)')}</strong><br />${L.date}${colon}
            ${frDate(inv.issueDate)}${inv.type === 'credit' ? '' : html`<br />${dueLabel} ${frDate(inv.dueDate)}`}${inv.creditOf ? html`<br />${L.creditOf(inv.creditOf)}` : ''}${inv.quoteRef ? html`<br />${lang === 'en' ? 'As per quote' : 'Selon devis'} ${inv.quoteRef}` : ''}${inv.orderRef ? html`<br />${lang === 'en' ? 'Purchase order' : 'Bon de commande'} ${inv.orderRef}` : ''}${inv.clientRef ? html`<br />${lang === 'en' ? 'Your reference' : 'Votre référence'}${colon} ${inv.clientRef}` : ''}${inv.deliveryDate ? html`<br />${L.delivery}${colon} ${frDate(inv.deliveryDate)}` : ''}${inv.deliveryAddress ? html`<br />${lang === 'en' ? 'Delivered to' : 'Livré à'}${colon} ${inv.deliveryAddress}` : ''}${issued && !commercial && natureLine(inv.operationNature, lang) ? html`<br />${natureLine(inv.operationNature, lang)}` : ''}
          </div>
        </div>
      </div>
      <div class="party party-client" style="margin-bottom:22px">
        <span style="color:#5f6673">${party}</span><br /><strong>${c.name}</strong
        ><br />${c.address || ''}${c.siren ? html`<br />SIREN ${c.siren}` : ''}${c.vatNumber ? html`<br />${L.vatNo} ${c.vatNumber}` : ''}
      </div>
      <table class="table doc-lines">
        <thead>
          <tr>
            <th>${L.label}</th>
            <th class="num">${L.qty}</th>
            ${noPrices ? '' : html`<th class="num">${L.unitPrice}</th>`} ${franchise || noPrices ? '' : html`<th class="num">${L.vat}</th>`}
            ${noPrices ? '' : html`<th class="num">${L.totalHt}</th>`}
          </tr>
        </thead>
        <tbody>
          ${inv.lines.map(
            (l) =>
              html`<tr>
                <td>
                  ${l.label}${l.discountBp && !noPrices ? html`<br /><span class="text-muted">${lineDiscount(l, lang)}</span>` : ''}${
                    descriptionPoints(l.description).length
                      ? html`<ul class="doc-points line-points">
                          ${descriptionPoints(l.description).map((p) => html`<li>${p}</li>`)}
                        </ul>`
                      : ''
                  }
                </td>
                <td class="num">${qtyWithUnit(l, lang)}</td>
                ${noPrices ? '' : html`<td class="num">${m(l.unitPrice)}</td>`} ${franchise || noPrices ? '' : html`<td class="num">${r(l.vatRateBp)}</td>`}
                ${noPrices ? '' : html`<td class="num">${m(lineHt(l))}</td>`}
              </tr>`,
          )}
        </tbody>
      </table>
      ${
        noPrices
          ? ''
          : html`<table class="totals-table" style="margin-top:14px">
              <tbody>
                ${
                  vatFree
                    ? ''
                    : html`<tr>
                        <td>${L.totalHt}</td>
                        <td class="num">${m(totals.totalHt)}</td>
                      </tr>`
                }
                ${totals.vatBreakdown
                  .filter((v) => v.vat)
                  .map(
                    (v) =>
                      html`<tr>
                        <td>${L.vat} ${r(v.rateBp)}</td>
                        <td class="num">${m(v.vat)}</td>
                      </tr>`,
                  )}
                <tr class="grand">
                  <td>${vatFree && inv.deposits?.length ? L.totalHt : L.totalTtc}</td>
                  <td class="num">${m(totals.totalTtc)}</td>
                </tr>
                ${(inv.deposits || []).map(
                  (x) =>
                    html`<tr>
                      <td>${lang === 'en' ? `Deposit ${x.number} deducted` : `Acompte ${x.number} déduit`}</td>
                      <td class="num">${m(-x.amountTtc)}</td>
                    </tr>`,
                )}
                ${
                  inv.deposits?.length
                    ? html`<tr class="grand">
                        <td>${L.netToPay}</td>
                        <td class="num">${m(totals.netToPay)}</td>
                      </tr>`
                    : ''
                }
              </tbody>
            </table>`
      }
      ${
        descriptionPoints(inv.description).length
          ? html`<section class="doc-description">
              <h3>${L.descriptionTitle}</h3>
              <ul class="doc-points">
                ${descriptionPoints(inv.description).map((p) => html`<li>${p}</li>`)}
              </ul>
            </section>`
          : ''
      }
      ${company.iban && !commercial && inv.type !== 'credit' ? html`<p style="margin-top:18px;font-size:13.5px">${L.transfer}${colon} <span class="mono">${company.iban}</span></p>` : ''}
      ${paymentQrBlock(inv, company, outstanding)}
      <div class="mentions">${(issued ? printedMentions(inv) : []).map((x) => html`<div>${x}</div>`)}</div>
      ${termsPreview(inv, lang)}
    </article>
    ${issued && quote && !unconfirmed ? quoteStatusCard(inv) : ''} ${issued && quote && !unconfirmed ? quoteSignatureCard(inv, invoicedFrom) : ''}
    ${issued && inv.type === 'order' && !unconfirmed ? orderCard(inv) : ''} ${issued && !commercial ? lifecycleCard(inv) : ''}
    ${issued && !commercial && !unconfirmed ? paymentsCard(inv, outstanding) : ''}`;
}
