/**
 * Écran « invoice-form ».
 */

import { VAT_RATES_BP, computeTotals, defaultDueDate, isVatExempt } from '../../core/invoices.js?v=f1ad31e';
import { DOC_LANGS } from '../../core/doc-i18n.js?v=f1ad31e';
import { ORDER_DIRECTIONS } from '../../core/orders.js?v=f1ad31e';
import { parseEuros } from '../../core/money.js?v=f1ad31e';
import { field, html, opt, raw } from '../html.js?v=f1ad31e';
import { ICONS } from '../icons.js?v=f1ad31e';
import { issueLink } from '../render.js?v=f1ad31e';
import { eur, pct, today, ui, ws } from '../state.js?v=f1ad31e';
import { save } from '../store.js?v=f1ad31e';
import { viewHeader } from '../ui/common.js?v=f1ad31e';
import { NEW_DOC_ROUTES } from './sales.js?v=f1ad31e';
import { rebillNotice } from './rebill.js?v=f1ad31e';
import { salesTerms, termsAttached } from '../../core/quote-terms.js?v=f1ad31e';
import { checklistBox } from './quote-card.js?v=f1ad31e';
import { companyDocColor, isDocColor } from '../../core/doc-colors.js?v=f1ad31e';
import { docColorPicker } from '../ui/doc-color.js?v=f1ad31e';

export function emptyLine() {
  return {
    label: '',
    qty: 1,
    unitPrice: 0,
    priceText: '',
    vatRateBp: ws.company.vatRegime === 'franchise' ? 0 : 2000,
    nature: ws.company.defaultNature || 'services',
  };
}

export function startDraft(arg) {
  if (arg && arg.startsWith('modifier-')) {
    const inv = ws.book.get(arg.slice(9));
    ui.draft = {
      ...structuredClone(inv),
      // Un prix invalide (brouillon d'une version précédente) est repris à 0, à corriger.
      lines: inv.lines.map((l) => {
        const unitPrice = Number.isSafeInteger(l.unitPrice) ? l.unitPrice : 0;
        return { ...l, unitPrice, priceText: (unitPrice / 100).toFixed(2).replace('.', ','), discountText: discountText(l.discountBp) };
      }),
      clientId: ws.clients.find((c) => c.code === inv.client.code)?.id || '',
      savedId: inv.id,
    };
  } else {
    const type = NEW_DOC_ROUTES[arg] || 'invoice';
    const due = defaultDueDate({ type, issueDate: today(), paymentTermsDays: ws.company.paymentTermsDays });
    ui.draft = {
      type,
      issueDate: today(),
      dueDate: due,
      clientId: (ws.clients.some((c) => c.id === ui.presetClientId) && ui.presetClientId) || ws.clients[0]?.id || '__new',
      newClient: { type: 'B2B', country: 'FR' },
      lines: [emptyLine()],
      depositIds: [],
    };
    ui.presetClientId = null;
    if (type === 'deposit') ui.draft.lines[0].label = 'Acompte sur commande';
  }
  ui.draft.depositIds ||= (ui.draft.deposits || []).map((x) => x.id);
  ui.draft.key = arg;
}

export function draftClient() {
  const d = ui.draft;
  return d.clientId === '__new'
    ? { ...d.newClient, siren: (d.newClient.siren || '').replace(/\s/g, '') }
    : ws.clients.find((c) => c.id === d.clientId) || d.client;
}

/** Acomptes proposés à la déduction : ceux du client choisi, pas encore déduits ailleurs. */
export function draftAvailableDeposits() {
  const d = ui.draft;
  const client = draftClient();
  if (d.type !== 'invoice' || !client?.code) return [];
  return ws.book.availableDeposits(client.code, { exceptId: d.savedId });
}

/** Prix saisi en centimes, 0 si vide, null s'il est illisible. */
export function readPrice(text) {
  if (!String(text ?? '').trim()) return 0;
  try {
    const cents = parseEuros(text);
    return Number.isSafeInteger(cents) ? cents : null;
  } catch {
    return null;
  }
}

/** Remise saisie en % (« 10 », « 12,5 ») → points de base ; '' = pas de remise ; null = illisible. */
export function readDiscount(text) {
  const t = String(text ?? '')
    .replace('%', '')
    .trim();
  if (!t) return 0;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : null;
}
const discountText = (bp) => (bp ? String(bp / 100).replace('.', ',') : '');

export function draftInvoiceData() {
  const d = ui.draft;
  const deposits = draftAvailableDeposits().filter((x) => d.depositIds.includes(x.id));
  return {
    type: d.type || 'invoice',
    client: draftClient(),
    issueDate: d.issueDate,
    dueDate: d.dueDate,
    lines: d.lines.map(({ priceText, discountText: _d, ...l }) => l),
    deposits,
    ...(d.creditOf ? { creditOf: d.creditOf } : {}),
    ...(d.quoteRef ? { quoteRef: d.quoteRef } : {}),
    ...(d.deliveryDate ? { deliveryDate: d.deliveryDate } : {}),
    ...(d.deliveryAddress?.trim() ? { deliveryAddress: d.deliveryAddress.trim() } : {}),
    // Langue du document : choisie sur la pièce, sinon celle de la fiche du client.
    ...(d.lang || draftClient()?.lang ? { lang: d.lang || draftClient().lang } : {}),
    ...(d.type === 'order' ? { orderDirection: d.orderDirection || 'received' } : {}),
    ...(d.clientRef?.trim() ? { clientRef: d.clientRef.trim() } : {}),
    // Description de la prestation (toute la pièce), délai d'exécution et vente hors établissement (devis).
    // Valeur vide explicite (undefined) : un champ vidé efface aussi celui du brouillon enregistré.
    description: d.description?.trim() || undefined,
    executionDelay: (d.type === 'quote' && d.executionDelay?.trim()) || undefined,
    offPremises: (d.type === 'quote' && d.offPremises && draftClient()?.type === 'B2C') || undefined,
    // CGV jointes : choix fait sur la pièce, sinon le réglage de l'entreprise (Paramètres › Conditions de vente).
    ...(typeof d.attachTerms === 'boolean' ? { attachTerms: d.attachTerms } : {}),
    // Couleur du document : choix fait sur la pièce, sinon la couleur par défaut de l'entreprise.
    ...(isDocColor(d.docColor) ? { docColor: d.docColor } : {}),
  };
}

/** Titres et libellés du formulaire selon le type de pièce. */
const FORM = {
  invoice: { kind: 'facture', title: 'Nouvelle facture', issue: 'Émettre la facture' },
  quote: { kind: 'devis', title: 'Nouveau devis', issue: 'Émettre le devis' },
  deposit: { kind: "facture d'acompte", title: "Nouvelle facture d'acompte", issue: "Émettre la facture d'acompte" },
  credit: { kind: 'avoir', title: 'Nouvel avoir', issue: 'Émettre l’avoir' },
  order: { kind: 'bon de commande', title: 'Nouveau bon de commande', issue: 'Émettre le bon de commande' },
  delivery: { kind: 'bon de livraison', title: 'Nouveau bon de livraison', issue: 'Émettre le bon de livraison' },
};
const HINTS = {
  quote: 'Le devis est numéroté à l’envoi (série D). Une fois accepté, il se transforme en facture en un clic.',
  deposit: 'L’acompte est enregistré en « acomptes reçus » ; il sera déduit de la facture finale.',
  order: 'Numéroté à l’émission (BC-AAAA-0001), sans écriture comptable. Il se livre ensuite en un ou plusieurs bons de livraison, puis se facture en un clic.',
  delivery: 'Numéroté à l’émission (BL-AAAA-0001), imprimé sans les prix. Il se transforme en facture en un clic.',
};
const DUE_LABEL = { quote: 'Valable jusqu’au', order: 'Livraison prévue le', delivery: 'Date de livraison' };

export function totalsBlock() {
  const d = draftInvoiceData();
  const t = computeTotals(d, { franchise: (Boolean(d.client) && isVatExempt(d, ws.company)) || ws.company.vatRegime === 'franchise' });
  return html`<table class="totals-table">
    <tbody>
      <tr>
        <td>Total HT</td>
        <td class="num">${eur(t.totalHt)}</td>
      </tr>
      ${t.vatBreakdown
        .filter((v) => v.vat)
        .map(
          (v) =>
            html`<tr>
              <td class="text-muted">TVA ${pct(v.rateBp)} sur ${eur(v.base)}</td>
              <td class="num">${eur(v.vat)}</td>
            </tr>`,
        )}
      <tr class="grand">
        <td>Total TTC</td>
        <td class="num">${eur(t.totalTtc)}</td>
      </tr>
      ${d.deposits.map(
        (x) =>
          html`<tr>
            <td class="text-muted">Acompte ${x.number} déduit</td>
            <td class="num">${eur(-x.amountTtc)}</td>
          </tr>`,
      )}
      ${
        d.deposits.length
          ? html`<tr class="grand">
              <td>Net à payer</td>
              <td class="num">${eur(t.netToPay)}</td>
            </tr>`
          : ''
      }
    </tbody>
  </table>`;
}

export function viewInvoiceForm(arg) {
  if (!ui.draft || ui.draft.key !== arg) startDraft(arg);
  const d = ui.draft;
  const franchise = ws.company.vatRegime === 'franchise';
  const nc = d.newClient || {};
  const form = FORM[d.type] || FORM.invoice;
  const title = d.savedId ? `Modifier le brouillon (${form.kind})` : form.title;
  const deposits = draftAvailableDeposits();
  const commercial = ['quote', 'order', 'delivery'].includes(d.type);
  const lang = d.lang || draftClient()?.lang || 'fr';
  const back =
    d.type === 'quote'
      ? ['#/ventes/devis', '← Retour aux devis']
      : commercial
        ? ['#/ventes/commandes', '← Retour aux commandes']
        : ['#/ventes/factures', '← Retour aux factures'];
  return html` <button class="btn-link no-print" data-href="${back[0]}">${back[1]}</button>
    ${viewHeader(title, HINTS[d.type] || 'Le numéro est attribué à l’émission. Une facture émise ne se modifie plus.')} ${rebillNotice(d)}
    <form class="card" data-form="invoice" novalidate style="display:flex;flex-direction:column;gap:16px">
      ${
        d.issues?.length
          ? html`<div class="issues-box" id="invoice-issues" role="alert" tabindex="-1">
              <strong>Pour émettre cette facture, complétez :</strong>
              <ul>
                ${d.issues.map((i) => html`<li>${issueLink(i, d)}</li>`)}
              </ul>
            </div>`
          : ''
      }
      <div class="form-section">
        <h3 class="form-subsection-title">Client</h3>
        <div class="form-grid">
          ${field(
            'Client',
            html`<select class="input" name="clientId" data-rerender>
              ${ws.clients.map((c) => opt(c.id, c.name, d.clientId === c.id))}${opt('__new', '+ Nouveau client', d.clientId === '__new')}
            </select>`,
          )}
          ${
            d.clientId === '__new'
              ? field(
                  'Type de client',
                  html`<select class="input" name="newClient.type" data-rerender>
                    ${opt('B2B', 'Entreprise', nc.type !== 'B2C')}${opt('B2C', 'Particulier', nc.type === 'B2C')}
                  </select>`,
                )
              : ''
          }
        </div>
        ${d.clientId !== '__new' && draftClient() ? clientEditBlock(d) : ''}
        ${
          d.clientId === '__new'
            ? html`<div class="form-grid" style="margin-top:12px">
                ${nc.type !== 'B2C' ? field('SIREN', html`<div style="display:flex;gap:8px"><input class="input" name="newClient.siren" inputmode="numeric" value="${nc.siren || ''}" /><button type="button" class="btn btn-secondary btn-sm" data-action="client-lookup">Remplir</button></div>`, { hint: 'Obligatoire pour une entreprise française.' }) : ''}
                ${field('Nom ou raison sociale', html`<input class="input" name="newClient.name" value="${nc.name || ''}" />`)}
                ${field('Email (relances)', html`<input class="input" name="newClient.email" type="email" value="${nc.email || ''}" />`)}
                ${field('Adresse', html`<input class="input" name="newClient.address" value="${nc.address || ''}" />`, { hint: 'Numéro et rue, code postal et ville.' })}
              </div>`
            : ''
        }
      </div>
      <div class="form-section">
        <h3 class="form-subsection-title">Dates</h3>
        <div class="form-grid">
          ${field("Date d'émission", html`<input class="input" type="date" name="issueDate" value="${d.issueDate}" />`)}
          ${field(DUE_LABEL[d.type] || "Date d'échéance", html`<input class="input" type="date" name="dueDate" value="${d.dueDate}" />`)}
          ${field('Date de livraison ou d’exécution', html`<input class="input" type="date" name="deliveryDate" value="${d.deliveryDate || ''}" />`, { hint: 'Si elle diffère de la date d’émission.' })}
          ${field('Adresse de livraison', html`<input class="input" name="deliveryAddress" value="${d.deliveryAddress || ''}" />`, { hint: 'Si elle diffère de l’adresse du client.' })}
        </div>
      </div>
      <div class="form-section">
        <h3 class="form-subsection-title">Document</h3>
        <div class="form-grid">
          ${field(
            'Langue du document',
            html`<select class="input" name="lang">
              ${Object.entries(DOC_LANGS).map(([k, l]) => opt(k, l, lang === k))}
            </select>`,
            { hint: 'Par défaut, celle de la fiche du client. Libellés et mentions traduits ; la facture reste conforme au droit français.' },
          )}
          ${
            d.type === 'order'
              ? field(
                  'Bon de commande',
                  html`<select class="input" name="orderDirection">
                    ${Object.entries(ORDER_DIRECTIONS).map(([k, l]) => opt(k, l, (d.orderDirection || 'received') === k))}
                  </select>`,
                )
              : ''
          }
          ${
            ['order', 'delivery', 'invoice'].includes(d.type || 'invoice')
              ? field('Référence de commande du client', html`<input class="input" name="clientRef" value="${d.clientRef || ''}" maxlength="60" />`, {
                  hint: 'Son numéro de bon de commande, s’il en a un (facultatif).',
                })
              : ''
          }
        </div>
        ${d.orderRef ? html`<p class="form-hint">Selon le bon de commande ${d.orderRef}.</p>` : ''}
        ${docColorPicker({
          selected: isDocColor(d.docColor) ? d.docColor : companyDocColor(ws.company),
          name: 'docColor',
          hint: 'Présentation seulement (PDF, impression, signature en ligne) : modifiable même après l’émission. Couleur par défaut : Paramètres › Conditions de vente.',
        })}
        ${field(
          d.type === 'quote' ? 'Description de la prestation / objet du devis' : 'Description de la prestation',
          html`<textarea
            class="input"
            name="description"
            rows="3"
            maxlength="5000"
            placeholder="Ex. : réalisation d’un film promotionnel de 3 minutes, tournage sur une journée, livraison en 4K."
          >
${d.description || ''}</textarea>`,
          { hint: 'Facultatif. Imprimée sous le client, avant les lignes ; reprise sur la facture quand le devis est transformé.' },
        )}
        ${
          d.type === 'quote'
            ? field(
                'Date de début ou délai d’exécution',
                html`<input
                  class="input"
                  name="executionDelay"
                  maxlength="200"
                  value="${d.executionDelay || ''}"
                  placeholder="Ex. : début le 5 janvier, durée 3 jours"
                />`,
                {
                  hint: 'À indiquer sur le devis si la date d’exécution n’est pas renseignée.',
                },
              )
            : ''
        }
        ${
          d.type === 'quote' && draftClient()?.type === 'B2C'
            ? html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:flex-start"
                ><input type="checkbox" data-draft-flag="offPremises" ${d.offPremises ? raw('checked') : ''} />Vente hors établissement ou à distance (devis
                signé chez le client, par e-mail…) : informer le client de son droit de rétractation de 14 jours et joindre le formulaire de rétractation</label
              >`
            : ''
        }
        ${
          salesTerms(ws.company).cgv && !['order', 'delivery', 'credit'].includes(d.type)
            ? html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"
                ><input
                  type="checkbox"
                  data-draft-flag="attachTerms"
                  ${termsAttached({ ...d, type: d.type || 'invoice' }, ws.company) ? raw('checked') : ''}
                />Joindre mes conditions générales de vente (page à part en fin de PDF)</label
              >`
            : ''
        }
      </div>
      ${
        deposits.length
          ? html`<div class="form-section">
              <h3 class="form-subsection-title">Acomptes à déduire</h3>
              ${deposits.map((x) => html`<label class="form-field-checkbox" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-action="toggle-deposit" data-id="${x.id}" ${d.depositIds.includes(x.id) ? raw('checked') : ''} />Acompte ${x.number} — ${eur(x.amountTtc)} TTC</label>`)}
            </div>`
          : ''
      }
      <div class="form-section">
        <h3 class="form-subsection-title">Lignes</h3>
        <div class="table-scroll">
          <table class="table lines-table cards-mobile">
            <thead>
              <tr>
                <th style="width:38%">Désignation</th>
                <th>Qté</th>
                <th>Prix unitaire HT</th>
                <th>Remise</th>
                ${franchise ? '' : html`<th>TVA</th>`}
                <th>Nature</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${d.lines.map(
                (l, i) =>
                  html`<tr>
                    <td class="cards-full" data-label="Désignation">
                      <input
                        class="input"
                        name="lines.${i}.label"
                        list="catalog-list"
                        autocomplete="off"
                        aria-label="Désignation, ligne ${i + 1}"
                        value="${l.label}"
                        placeholder="Ex. : Accompagnement mars"
                      />
                      <textarea
                        class="input line-description"
                        name="lines.${i}.description"
                        rows="2"
                        maxlength="5000"
                        aria-label="Description détaillée, ligne ${i + 1} (facultatif)"
                        placeholder="Description détaillée (facultatif)"
                      >
${l.description || ''}</textarea>
                    </td>
                    <td style="width:80px" data-label="Quantité">
                      <input
                        class="input"
                        name="lines.${i}.qty"
                        aria-label="Quantité, ligne ${i + 1}"
                        inputmode="decimal"
                        value="${String(l.qty).replace('.', ',')}"
                      />
                    </td>
                    <td style="width:130px" data-label="Prix unitaire HT">
                      <input
                        class="input"
                        name="lines.${i}.priceText"
                        aria-label="Prix unitaire HT, ligne ${i + 1}"
                        inputmode="decimal"
                        value="${l.priceText}"
                        placeholder="0,00"
                      />
                    </td>
                    <td style="width:90px" data-label="Remise (%)">
                      <input
                        class="input"
                        name="lines.${i}.discountText"
                        aria-label="Remise en %, ligne ${i + 1}"
                        inputmode="decimal"
                        value="${l.discountText ?? ''}"
                        placeholder="0 %"
                      />
                    </td>
                    ${
                      franchise
                        ? ''
                        : html`<td style="width:100px" data-label="TVA">
                            <select class="input" name="lines.${i}.vatRateBp" aria-label="TVA, ligne ${i + 1}">
                              ${VAT_RATES_BP.map((r) => opt(r, pct(r), l.vatRateBp === r))}
                            </select>
                          </td>`
                    }
                    <td style="width:120px" data-label="Nature">
                      <select class="input" name="lines.${i}.nature" aria-label="Nature, ligne ${i + 1}">
                        ${opt('services', 'Service', l.nature === 'services')}${opt('biens', 'Bien', l.nature === 'biens')}
                      </select>
                    </td>
                    <td style="width:44px" class="cards-action">
                      ${d.lines.length > 1 ? html`<button type="button" class="btn-icon" data-action="line-remove" data-index="${i}" aria-label="Supprimer la ligne">${raw(ICONS.close)}</button>` : ''}
                    </td>
                  </tr>`,
              )}
            </tbody>
          </table>
        </div>
        <datalist id="catalog-list">${(ws.company.catalog || []).map((c) => html`<option value="${c.label}"></option>`)}</datalist>
        <button type="button" class="btn btn-secondary btn-sm" data-action="line-add" style="margin-top:10px">+ Ajouter une ligne</button>
        ${(ws.company.catalog || []).length ? '' : html`<p class="form-hint">Astuce : enregistrez vos prestations habituelles dans <a href="#/parametres/catalogue">Paramètres › Prestations et articles</a> pour les retrouver ici avec leur prix.</p>`}
      </div>
      <div id="totals">${totalsBlock()}</div>
      ${checklistBox(draftInvoiceData())}
      ${franchise ? html`<p class="form-hint">Mention ajoutée automatiquement : « TVA non applicable, art. 293 B du CGI ».</p>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary" data-action="invoice-issue">${form.issue}</button>
        ${commercial && d.type !== 'quote' ? '' : html`<button type="button" class="btn btn-gold" data-action="invoice-issue-send">${d.type === 'credit' ? 'Émettre et envoyer l’avoir' : 'Émettre et envoyer au client'}</button>`}
        <button type="button" class="btn btn-secondary" data-action="invoice-save">Enregistrer le brouillon</button>
        <button type="button" class="btn-link" data-action="invoice-cancel">Annuler</button>
      </div>
    </form>`;
}

/** Fiche du client choisi, modifiable sans quitter la facture ; ouverte d'office s'il lui manque une mention. */
export function clientEditBlock(d) {
  const c = ws.clients.find((x) => x.id === d.clientId);
  if (!c) return '';
  const e = { ...c, ...(d.clientEdit || {}) };
  const missing = d.issues?.some((i) => i.field?.startsWith('client.'));
  return html`<details class="client-edit" style="margin-top:12px" ${missing ? raw('open') : ''}>
    <summary style="cursor:pointer;font-size:14px;color:var(--color-primary)">
      ${missing ? 'Compléter la fiche de ce client' : 'Modifier la fiche de ce client'}
    </summary>
    <div class="form-grid" style="margin-top:12px">
      ${c.type !== 'B2C' ? field('SIREN', html`<input class="input" name="clientEdit.siren" inputmode="numeric" value="${e.siren || ''}" />`, { hint: 'Obligatoire pour une entreprise française.' }) : ''}
      ${field('Nom ou raison sociale', html`<input class="input" name="clientEdit.name" value="${e.name || ''}" />`)}
      ${field('Email (relances)', html`<input class="input" name="clientEdit.email" type="email" value="${e.email || ''}" />`)}
      ${field('Adresse', html`<input class="input" name="clientEdit.address" value="${e.address || ''}" />`)}
      ${c.country && c.country !== 'FR' ? field('N° de TVA intracommunautaire', html`<input class="input" name="clientEdit.vatNumber" value="${e.vatNumber || ''}" />`) : ''}
    </div>
  </details>`;
}

export function persistDraft() {
  const d = ui.draft;
  // Modifications de la fiche du client existant, enregistrées avant de reprendre ses données dans la facture.
  if (d.clientEdit && d.clientId !== '__new') {
    const c = ws.clients.find((x) => x.id === d.clientId);
    if (c) {
      const edits = { ...d.clientEdit };
      if (edits.siren !== undefined) edits.siren = edits.siren.replace(/\s/g, '');
      // Adresse modifiée d'un seul tenant ici : les champs découpés de la fiche seront redéduits d'elle.
      if (edits.address !== undefined) Object.assign(edits, { street: undefined, postalCode: undefined, city: undefined });
      ws.saveClient({ ...c, ...edits, id: c.id });
    }
    d.clientEdit = null;
  }
  const unreadable = [];
  d.lines.forEach((l, i) => {
    const price = readPrice(l.priceText);
    if (price === null) unreadable.push({ message: `Ligne ${i + 1} : prix illisible « ${l.priceText} » (exemple : 1 234,56).`, field: `lines.${i}.unitPrice` });
    l.unitPrice = price ?? 0;
    l.qty = Number(String(l.qty).replace(',', '.')) || 0;
    const discount = readDiscount(l.discountText);
    if (discount === null)
      unreadable.push({
        message: `Ligne ${i + 1} : remise illisible « ${l.discountText} » (entre 0 et 100 %, exemple : 10).`,
        field: `lines.${i}.discountText`,
      });
    if (discount) l.discountBp = discount;
    else delete l.discountBp;
  });
  // Rien n'est enregistré tant qu'un prix est illisible : la facture garderait un montant faux.
  if (unreadable.length) {
    d.issues = unreadable;
    d.focusIssues = true;
    return null;
  }
  const data = draftInvoiceData();
  if (d.clientId === '__new') {
    if (!data.client.name?.trim()) {
      d.issues = [{ message: 'Le nom du client est manquant.', field: 'client.name' }];
      d.focusIssues = true;
      return null;
    }
    const client = ws.saveClient(data.client);
    d.clientId = client.id;
    data.client = client;
  }
  const inv = d.savedId ? ws.book.updateDraft(d.savedId, data) : ws.book.createDraft(data);
  d.savedId = inv.id;
  save();
  return inv;
}
