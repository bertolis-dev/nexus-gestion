/**
 * Facture Factur-X (profil EN 16931) : PDF/A-3B lisible par le client, auquel est jointe la facture
 * électronique CII (factur-x.xml, voir einvoice.js), avec les métadonnées Factur-X.
 *
 * La bibliothèque PDF (pdf-lib + fontkit), les polices et le profil de couleur sont injectés : ce
 * module reste en JavaScript pur, testé sous Node et validé par Mustang (PDF/A-3 et Factur-X) dans
 * scripts/validate-einvoice.mjs ; le navigateur lui passe les copies locales de app/vendor/.
 */

import { issuerName } from './invoices.js?v=8ce4c17';
import {
  descriptionPoints,
  docDate,
  docLabels,
  docLang,
  docMoney,
  docRate,
  isFranchiseDoc,
  legalFormLine,
  lineDiscount,
  natureLine,
  printedMentions,
} from './doc-i18n.js?v=8ce4c17';
import { identificationLine, issuerNameParts } from './company-identity.js?v=8ce4c17';
import { WITHDRAWAL_FORM, offPremises } from './quote-terms.js?v=8ce4c17';
import { DEFAULT_DOC_COLOR, pdfColors } from './doc-colors.js?v=8ce4c17';
import { qtyWithUnit } from './units.js?v=8ce4c17';

export const FACTURX_FILE_NAME = 'factur-x.xml';
const FX_NS = 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#';

const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const isoSeconds = (d) => `${d.toISOString().slice(0, 19)}Z`;

/** Métadonnées XMP : identification PDF/A-3B, Dublin Core, extension Factur-X (schéma déclaré). */
export function facturXXmp({ title, author, date, conformance = 'EN 16931', documentType = 'INVOICE', facturx = true }) {
  const prop = (name, description) =>
    `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`;
  // Devis (sans facture électronique jointe) : PDF/A-3 simple, sans l'extension Factur-X.
  const fxBlock = `<rdf:Description rdf:about="" xmlns:fx="${FX_NS}"><fx:DocumentType>${documentType}</fx:DocumentType><fx:DocumentFileName>${FACTURX_FILE_NAME}</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>${conformance}</fx:ConformanceLevel></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
<pdfaSchema:namespaceURI>${FX_NS}</pdfaSchema:namespaceURI>
<pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property><rdf:Seq>
${prop('DocumentFileName', 'name of the embedded XML invoice file')}
${prop('DocumentType', 'INVOICE')}
${prop('Version', 'The actual version of the Factur-X XML schema')}
${prop('ConformanceLevel', 'The conformance level of the embedded Factur-X data')}
</rdf:Seq></pdfaSchema:property>
</rdf:li></rdf:Bag></pdfaExtension:schemas>
</rdf:Description>`;
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(title)}</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>${xmlEsc(author)}</rdf:li></rdf:Seq></dc:creator></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>Nexus Gestion</pdf:Producer></rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>Nexus Gestion</xmp:CreatorTool><xmp:CreateDate>${isoSeconds(date)}</xmp:CreateDate><xmp:ModifyDate>${isoSeconds(date)}</xmp:ModifyDate></rdf:Description>
${facturx ? fxBlock : ''}
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

// ---------------------------------------------------------------- mise en page

// Couleur principale et d'accent : palette des documents (core/doc-colors.js), bleu marine et or par défaut.
const TEXT = [0.102, 0.114, 0.141]; // #1a1d24
const MUTED = [0.357, 0.384, 0.439]; // #5b6270
const A4 = [595.28, 841.89];
const M = 48; // marges

/** Identifiant de document (trailer /ID) stable pour une facture donnée. */
function documentId(text) {
  let h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < text.length; i++) h = h.map((x, j) => Math.imul(x ^ text.charCodeAt(i), 0x01000193 + j * 2) >>> 0);
  return h.map((x) => x.toString(16).padStart(8, '0')).join('');
}

/**
 * PDF/A-3B Factur-X d'une facture émise.
 * @param {object} p
 * @param {object} p.lib pdf-lib ({ PDFDocument, PDFName, PDFString, PDFHexString, rgb, fontkit })
 * @param {{regular: Uint8Array, bold: Uint8Array}} p.fonts polices TTF incorporées
 * @param {Uint8Array} p.icc profil de couleur sRGB (intention de sortie PDF/A)
 * @param {{bytes: Uint8Array, type: "png"|"jpg"}} [p.logo] logo de l’entreprise
 * @param {object} p.invoice facture émise (numéro, émetteur, client, lignes, totaux, mentions)
 * @param {string} p.xml facture électronique CII (buildCii)
 * @param {{ name: string, bytes: Uint8Array, mime?: string, description?: string }[]} [p.attachments] pièces jointes
 * @param {string} [p.docColor] couleur du document (palette de core/doc-colors.js) ; présentation seulement
 * @returns {Promise<Uint8Array>}
 */
export async function buildFacturXPdf({
  lib,
  fonts,
  icc,
  logo = null,
  invoice,
  xml,
  now = new Date(),
  paymentQr = null,
  attachments = [],
  docColor = DEFAULT_DOC_COLOR,
}) {
  const { PDFDocument, PDFName, PDFString, PDFHexString, rgb, fontkit } = lib;
  // Bandeau du tableau, titre, nom, total (MAIN) ; filets (ACCENT). Le XML Factur-X n'en dépend pas.
  const { main: MAIN, accent: ACCENT } = pdfColors(docColor);
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  // Copie des octets : pdf-lib lit le tampon sous-jacent sans tenir compte d'un éventuel décalage (Buffer de Node).
  const logoBytes = logo ? Uint8Array.from(logo.bytes) : null;
  const logoImg = logo ? await (logo.type === 'jpg' ? doc.embedJpg(logoBytes) : doc.embedPng(logoBytes)) : null;
  const color = (c) => rgb(...c);
  const issuer = invoice.issuer || {};
  const client = invoice.client || {};
  // Langue de la pièce (fiche client ou choix sur la pièce) : libellés, montants et mentions traduits.
  const lang = docLang(invoice);
  // Franchise en base de TVA : ni « HT » ni « TTC » (« Prix unitaire », « Total », « Total à payer »).
  const franchise = isFranchiseDoc(invoice, issuer);
  const L = docLabels(lang, { franchise });
  const money = (cents) => docMoney(cents, lang);
  const frDate = docDate;
  const rate = (bp) => docRate(bp, lang);
  const colon = lang === 'en' ? ':' : ' :';
  const type = L.titles[invoice.type] ? invoice.type : 'invoice';
  const title = `${L.names[type]} ${invoice.number}`;
  // Bon de livraison : quantités seulement (ni prix ni totaux) ; mention de réception en bas.
  const noPrices = invoice.type === 'delivery';

  // Caractères absents de la police remplacés (PDF/A interdit le glyphe .notdef).
  const clean = (font, s) =>
    [...String(s ?? '').replace(/[\u00A0\u202F\u2009]/g, ' ')]
      .map((ch) => (ch === '\n' || font.embedder?.font?.hasGlyphForCodePoint?.(ch.codePointAt(0)) !== false ? ch : '?'))
      .join('');
  const width = (text, size, font = regular) => font.widthOfTextAtSize(clean(font, text), size);
  // Retour à la ligne dans une largeur donnée ; un mot plus long que la ligne est coupé.
  const wrap = (text, size, max, font = regular) => {
    const out = [];
    const split = (word) => {
      const parts = [];
      let cur = '';
      for (const ch of word) {
        if (cur && font.widthOfTextAtSize(cur + ch, size) > max) {
          parts.push(cur);
          cur = ch;
        } else cur += ch;
      }
      return [...parts, cur];
    };
    for (const para of clean(font, text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).flatMap((w) => (font.widthOfTextAtSize(w, size) > max ? split(w) : [w]))) {
        const next = line ? `${line} ${word}` : word;
        if (line && font.widthOfTextAtSize(next, size) > max) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  };

  let page;
  let y;
  let inTable = false; // en-tête du tableau des lignes répété sur chaque nouvelle page du tableau
  const pages = [];
  const newPage = () => {
    page = doc.addPage(A4);
    pages.push(page);
    y = A4[1] - M;
  };
  const text = (s, x, yy, { size = 10, font = regular, c = TEXT, align = 'left', maxWidth } = {}) => {
    const t = clean(font, s);
    const w = font.widthOfTextAtSize(t, size);
    const xx = align === 'right' ? x - w : x;
    page.drawText(t, { x: xx, y: yy, size, font, color: color(c), ...(maxWidth ? { maxWidth } : {}) });
  };
  const ensure = (h) => {
    if (y - h < M + 40) {
      newPage();
      if (inTable) tableHeader();
    }
  };

  // ---- en-tête : émetteur, titre et références
  newPage();
  let x0 = M;
  if (logoImg) {
    // Logo à 40 px de haut, largeur proportionnelle (au plus 120 px).
    const scale = Math.min(40 / logoImg.height, 120 / logoImg.width);
    page.drawImage(logoImg, { x: M, y: y - logoImg.height * scale + 4, width: logoImg.width * scale, height: logoImg.height * scale });
    x0 = M + logoImg.width * scale + 12;
  }
  const right = A4[0] - M;
  // Nom (retour à la ligne avant le titre du document) ; entrepreneur individuel : « EI » accolé au
  // nom, plus petit et gris (C. com. art. L526-22), jamais sur une ligne seule.
  const parts = issuerNameParts(issuer);
  const nameMax = Math.max(right - x0 - width(L.titles[type], 22, bold) - 16, 120);
  const nameLines = wrap(parts.name, 14, nameMax, bold);
  nameLines.forEach((l, i) => text(l, x0, y - 14 - i * 16, { size: 14, font: bold, c: MAIN }));
  if (parts.suffix) text(parts.suffix, x0 + width(nameLines.at(-1), 14, bold) + 4, y - 14 - (nameLines.length - 1) * 16, { size: 9, c: MUTED });
  const nameShift = (nameLines.length - 1) * 16;
  // Adresse, SIREN et immatriculation (« RCS Lyon 732 829 320 », « SIREN … · RM 77 », C. com. art.
  // R123-237), TVA, puis forme juridique et capital (« EURL au capital de 1 000 € », art. R123-238).
  const issuerLines = [
    ...(issuer.address ? wrap(issuer.address, 9, Math.max(nameMax, 200)) : []),
    identificationLine(issuer, lang),
    issuer.vatNumber ? `${L.vatNo} ${issuer.vatNumber}` : '',
    legalFormLine(issuer, lang),
  ].filter(Boolean);
  issuerLines.forEach((l, i) => text(l, x0, y - 30 - nameShift - i * 12, { size: 9, c: MUTED }));
  text(L.titles[type], right, y - 18, { size: 22, font: bold, c: MAIN, align: 'right' });
  text(`${L.number} ${invoice.number}`, right, y - 36, { size: 11, font: bold, align: 'right' });
  text(`${L.date}${colon} ${frDate(invoice.issueDate)}`, right, y - 50, { size: 9.5, c: MUTED, align: 'right' });
  const dueLabel = { quote: L.validUntil, order: L.plannedDelivery, delivery: L.deliveredOn }[invoice.type];
  const dueText = dueLabel ? `${dueLabel} ${frDate(invoice.dueDate)}` : `${L.dueDate}${colon} ${frDate(invoice.dueDate)}`;
  const refs = [invoice.orderRef, invoice.clientRef ? `${lang === 'en' ? 'Ref.' : 'Réf.'} ${invoice.clientRef}` : ''].filter(Boolean).join(' · ');
  // Un avoir n'a pas d'échéance (rien à payer) ; nature des opérations sur les factures, acomptes et avoirs.
  const headLines = [
    invoice.dueDate && invoice.type !== 'credit' ? dueText : '',
    invoice.creditOf ? L.creditOf(invoice.creditOf) : refs,
    noPrices || ['quote', 'order'].includes(invoice.type) ? '' : natureLine(invoice.operationNature, lang),
  ].filter(Boolean);
  headLines.forEach((l, i) => text(l, right, y - 63 - i * 13, { size: 9.5, c: MUTED, align: 'right' }));
  y -= Math.max(40 + nameShift + issuerLines.length * 12, 73 + headLines.length * 13, 86);
  page.drawRectangle({ x: M, y, width: 64, height: 3, color: color(ACCENT) });
  y -= 22;

  // ---- client et livraison
  const partyLabel = { delivery: L.recipient, order: L.client, quote: L.client }[invoice.type] || L.billedTo;
  text(partyLabel, M, y, { size: 9, font: bold, c: MUTED });
  // Deux colonnes de largeur bornée : un nom ou une adresse longs passent à la ligne dans la colonne
  // du client, sans jamais chevaucher le bloc « Livraison ».
  const hasDelivery = Boolean(invoice.deliveryDate || invoice.deliveryAddress);
  const half = A4[0] / 2;
  const clientMax = hasDelivery ? half - M - 16 : right - M;
  const clientRows = [
    client.name,
    client.address,
    client.country && client.country !== 'FR' ? client.country : '',
    client.siren ? `SIREN ${client.siren}` : '',
    client.vatNumber ? `${L.vatNo} ${client.vatNumber}` : '',
  ]
    .filter(Boolean)
    .flatMap((l, i) => wrap(l, 10, clientMax, i === 0 ? bold : regular).map((t) => ({ t, font: i === 0 ? bold : regular })));
  clientRows.forEach((r, i) => text(r.t, M, y - 14 - i * 13, { size: 10, font: r.font }));
  let deliveryRows = [];
  if (hasDelivery) {
    text(L.delivery, half, y, { size: 9, font: bold, c: MUTED });
    deliveryRows = [invoice.deliveryDate ? L.deliveryOn(frDate(invoice.deliveryDate)) : '', invoice.deliveryAddress || '']
      .filter(Boolean)
      .flatMap((l) => wrap(l, 10, right - half));
    deliveryRows.forEach((l, i) => text(l, half, y - 14 - i * 13, { size: 10 }));
  }
  y -= 20 + Math.max(clientRows.length, deliveryRows.length) * 13;

  // Liste à points (description du document ou d'une ligne) : petit rond, texte en retrait suspendu.
  const bullets = (points, x, maxW, { size = 9.5, c = undefined, lead = 13 } = {}) => {
    for (const p of points) {
      const lines = wrap(p, size, maxW - 12);
      ensure(lead);
      page.drawCircle({ x: x + 3, y: y + size * 0.32, size: 1.6, color: color(c === MUTED ? MUTED : MAIN) });
      lines.forEach((l, i) => {
        if (i) ensure(lead);
        text(l, x + 12, y, { size, ...(c ? { c } : {}) });
        y -= lead;
      });
    }
  };

  // ---- lignes
  const cols = { label: M + 8, qty: 365, price: 440, vat: 482, total: right - 8 };
  const exempt = noPrices || invoice.totals?.vatBreakdown?.every((r) => r.rateBp === 0);
  const qtyX = noPrices ? cols.total : cols.qty;
  // Place laissée à la quantité et à son unité (« 12,5 semaines ») : la désignation s'arrête avant.
  const qtyW = Math.max(40, ...(invoice.lines || []).map((l) => width(qtyWithUnit(l, lang), 9.5) + 10));
  function tableHeader() {
    page.drawRectangle({ x: M, y: y - 20, width: right - M, height: 20, color: color(MAIN) });
    const h = { size: 9, font: bold, c: [1, 1, 1] };
    text(L.label, cols.label, y - 13.5, h);
    text(L.qty, qtyX, y - 13.5, { ...h, align: 'right' });
    if (!noPrices) text(L.unitPrice, cols.price, y - 13.5, { ...h, align: 'right' });
    if (!exempt) text(L.vat, cols.vat, y - 13.5, { ...h, align: 'right' });
    if (!noPrices) text(L.totalHt, cols.total, y - 13.5, { ...h, align: 'right' });
    y -= 34;
  }
  ensure(80);
  inTable = true;
  tableHeader();
  for (const l of invoice.lines || []) {
    const labelLines = wrap(l.label, 9.5, cols.qty - cols.label - (noPrices ? 50 : qtyW));
    // Remise de la ligne : mention obligatoire (C. com. art. L.441-9), sous la désignation.
    if (l.discountBp && !noPrices) labelLines.push(lineDiscount(l, lang));
    // Description détaillée sous la désignation : toute la largeur du tableau, page suivante si besoin.
    const descPoints = descriptionPoints(l.description);
    const h = labelLines.length * 12 + 8;
    ensure(h + (descPoints.length ? 11 : 0));
    labelLines.forEach((t, i) => text(t, cols.label, y - i * 12, { size: 9.5 }));
    const qtyMilli = Math.round(Number(l.qty) * 1000);
    const gross = Math.round((qtyMilli * l.unitPrice) / 1000);
    const ht = gross - Math.round((gross * (l.discountBp || 0)) / 10000);
    text(qtyWithUnit(l, lang), qtyX, y, { size: 9.5, align: 'right' });
    if (!noPrices) text(money(l.unitPrice), cols.price, y, { size: 9.5, align: 'right' });
    if (!exempt) text(rate(l.vatRateBp), cols.vat, y, { size: 9.5, align: 'right' });
    if (!noPrices) text(money(ht), cols.total, y, { size: 9.5, align: 'right' });
    y -= h;
    if (descPoints.length) {
      y += 3;
      bullets(descPoints, cols.label, right - 8 - cols.label, { size: 8.5, c: MUTED, lead: 11 });
      y -= 3;
    }
    // Filet entre deux lignes : sous les jambages de la ligne écrite, au-dessus de la suivante.
    page.drawLine({ start: { x: M, y: y + 11 }, end: { x: right, y: y + 11 }, thickness: 0.5, color: color([0.84, 0.855, 0.878]) });
  }

  inTable = false;
  // ---- totaux
  const t = invoice.totals || {};
  // Franchise : un seul total (pas de « Total HT » suivi du même montant), précédé des acomptes déduits.
  const rows = franchise ? [] : [[L.totalHt, money(t.totalHt || 0)]];
  if (!exempt && !franchise) for (const r of t.vatBreakdown || []) rows.push([L.vatOn(rate(r.rateBp), money(r.base)), money(r.vat)]);
  // Sans acompte déduit, le total TTC n'est écrit qu'une fois : en gras, sur la dernière ligne.
  if (t.depositsDeducted) rows.push([franchise ? L.totalHt : L.totalTtc, money(t.totalTtc || 0)], [L.depositsPaid, money(-t.depositsDeducted)]);
  if (noPrices) y -= 10;
  else {
    ensure(rows.length * 15 + 40);
    y -= 6;
    for (const [label, value] of rows) {
      text(label, cols.price - 60, y, { size: 9.5, c: MUTED });
      text(value, cols.total, y, { size: 9.5, align: 'right' });
      y -= 15;
    }
    page.drawRectangle({ x: cols.price - 60, y: y + 6, width: right - (cols.price - 60), height: 1.5, color: color(ACCENT) });
    y -= 10;
    const net = t.netToPay ?? t.totalTtc ?? 0;
    const netLabel = { credit: L.creditAmount, quote: L.totalTtc, order: L.totalTtc }[invoice.type] || L.netToPay;
    text(netLabel, cols.price - 60, y, { size: 12, font: bold, c: MAIN });
    text(money(net), cols.total, y, { size: 12, font: bold, c: MAIN, align: 'right' });
    y -= 30;
  }

  // ---- description de la prestation / objet du document : sous le tarif, en liste à points
  const docPoints = descriptionPoints(invoice.description);
  if (docPoints.length) {
    ensure(40);
    text(L.descriptionTitle, M, y, { size: 10, font: bold, c: MAIN });
    page.drawRectangle({ x: M, y: y - 6, width: 40, height: 1.5, color: color(ACCENT) });
    y -= 22;
    bullets(docPoints, M, right - M);
    y -= 12;
  }

  // ---- paiement et mentions (conditions de paiement : factures et acomptes, ni devis, ni bons, ni avoirs)
  const payment = [];
  const payable = !invoice.type || invoice.type === 'invoice' || invoice.type === 'deposit';
  if (payable && invoice.dueDate) payment.push(L.payBy(frDate(invoice.dueDate)));
  if (issuer.iban && payable) payment.push(`${L.transfer}${colon} IBAN ${issuer.iban}${issuer.bic ? ` · BIC ${issuer.bic}` : ''}`);
  // QR code de virement SEPA (core/epc.js) : matrice de modules fournie par l'appelant.
  if (paymentQr?.length) {
    const size = 74;
    const cell = size / paymentQr.length;
    ensure(size + 18);
    const top = y + 6;
    paymentQr.forEach((row, r) => {
      // Modules sombres consécutifs d'une ligne regroupés en un seul rectangle.
      for (let c = 0; c < row.length; c++) {
        if (!row[c]) continue;
        let end = c;
        while (end + 1 < row.length && row[end + 1]) end++;
        page.drawRectangle({ x: M + c * cell, y: top - (r + 1) * cell, width: (end - c + 1) * cell, height: cell, color: color([0, 0, 0]) });
        c = end;
      }
    });
    const tx = M + size + 14;
    text(L.payTitle, tx, top - 16, { size: 10, font: bold, c: MAIN });
    text(L.payHint1, tx, top - 31, { size: 8.5, c: MUTED });
    text(L.payHint2, tx, top - 43, { size: 8.5, c: MUTED });
    y = top - size - 22;
  }
  const notes = [...payment, ...printedMentions(invoice)];
  for (const note of notes) {
    const lines = wrap(note, 8.5, right - M);
    ensure(lines.length * 11 + 4);
    lines.forEach((l, i) => text(l, M, y - i * 11, { size: 8.5, c: MUTED }));
    y -= lines.length * 11 + 4;
  }

  // ---- devis : zone « Bon pour accord » à remplir par le client (date, nom, signature).
  if (invoice.type === 'quote' && !noPrices) {
    const bw = 250;
    const bh = 86;
    ensure(bh + 20);
    y -= 10;
    const bx = right - bw;
    page.drawRectangle({ x: bx, y: y - bh, width: bw, height: bh, borderColor: color(MAIN), borderWidth: 0.8 });
    text(L.acceptTitle, bx + 12, y - 18, { size: 10.5, font: bold, c: MAIN });
    text(L.acceptDate, bx + 12, y - 38, { size: 8.5, c: MUTED });
    text(L.acceptSign, bx + 12, y - 56, { size: 8.5, c: MUTED });
    y -= bh + 12;
  }

  // ---- conditions générales de vente jointes (texte figé à l'émission), sur une page à part
  const longText = (title, subtitle, body) => {
    text(title, M, y - 14, { size: 13, font: bold, c: MAIN });
    if (subtitle) text(subtitle, M, y - 30, { size: 8.5, c: MUTED });
    y -= subtitle ? 48 : 34;
    for (const l of wrap(body, 8.5, right - M)) {
      ensure(11);
      text(l, M, y, { size: 8.5 });
      y -= 11;
    }
  };
  if (String(invoice.terms || '').trim() && !noPrices) {
    newPage();
    longText(L.termsTitle, L.termsOf(invoice.number), invoice.terms.trim());
  }
  // ---- vente hors établissement à un particulier : formulaire type de rétractation (C. consom. R221-1)
  if (invoice.type === 'quote' && offPremises(invoice)) {
    const form = (WITHDRAWAL_FORM[lang] || WITHDRAWAL_FORM.fr).replace('{entreprise}', issuerName(issuer)).replace('{adresse}', issuer.address || '');
    if (pages.length === 1 || y < 300) newPage();
    else y -= 24;
    const [formTitle, ...rest] = form.split('\n');
    longText(formTitle, '', rest.join('\n'));
  }

  // ---- pied de page (toutes les pages)
  pages.forEach((p, i) => {
    page = p;
    const footer = `${issuerName(issuer)} · SIREN ${issuer.siren || ''} · ${invoice.number} · ${L.page(i + 1, pages.length)}`;
    text(footer, A4[0] / 2 - width(footer, 7.5) / 2, 24, { size: 7.5, c: MUTED });
  });

  // ---- structure PDF/A-3 : métadonnées, intention de sortie, facture électronique jointe
  const ctx = doc.context;
  doc.setTitle(title);
  doc.setAuthor(issuerName(issuer));
  doc.setCreator('Nexus Gestion');
  doc.setProducer('Nexus Gestion');
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  const xmp = new TextEncoder().encode(facturXXmp({ title, author: issuerName(issuer), date: now, facturx: Boolean(xml) }));
  const meta = ctx.stream(xmp, { Type: 'Metadata', Subtype: 'XML', Length: xmp.length });
  doc.catalog.set(PDFName.of('Metadata'), ctx.register(meta));

  const profile = ctx.flateStream(icc, { N: 3 });
  const intent = ctx.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFA1',
    OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'),
    Info: PDFString.of('sRGB IEC61966-2.1'),
    DestOutputProfile: ctx.register(profile),
  });
  doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([ctx.register(intent)]));

  // Fichiers joints : la facture électronique (relation « Alternative »), puis les pièces jointes
  // facultatives (justificatif d'une dépense refacturée…, relation « Supplement »).
  const specs = [];
  const embed = (name, bytes, mime, desc, relationship) => {
    const file = ctx.flateStream(bytes, {
      Type: 'EmbeddedFile',
      Subtype: PDFName.of(mime),
      Params: { Size: bytes.length, ModDate: PDFString.fromDate(now) },
    });
    const fileRef = ctx.register(file);
    specs.push([
      name,
      ctx.register(
        ctx.obj({
          Type: 'Filespec',
          F: PDFString.of(name),
          UF: PDFHexString.fromText(name),
          Desc: PDFString.of(desc),
          AFRelationship: relationship,
          EF: { F: fileRef, UF: fileRef },
        }),
      ),
    ]);
  };
  if (xml) embed(FACTURX_FILE_NAME, new TextEncoder().encode(xml), 'text/xml', 'Factur-X', 'Alternative');
  for (const a of attachments) embed(a.name, a.bytes, a.mime || 'application/octet-stream', a.description || 'Pièce jointe', 'Supplement');
  if (specs.length) {
    doc.catalog.set(PDFName.of('AF'), ctx.obj(specs.map(([, ref]) => ref)));
    doc.catalog.set(PDFName.of('Names'), ctx.obj({ EmbeddedFiles: { Names: specs.flatMap(([name, ref]) => [PDFHexString.fromText(name), ref]) } }));
  }
  doc.catalog.set(PDFName.of('ViewerPreferences'), ctx.obj({ DisplayDocTitle: true }));
  doc.catalog.set(PDFName.of('Lang'), PDFString.of(L.pdfLang));

  const id = PDFHexString.of(documentId(`${issuer.siren}|${invoice.number}|${now.toISOString()}`));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
  return doc.save({ useObjectStreams: false });
}

/** Noms usuels du XML joint à une facture PDF (Factur-X, ZUGFeRD, XRechnung). */
const EMBEDDED_NAMES = /^(factur-x|zugferd-invoice|xrechnung|order-x)\.xml$/i;

/**
 * XML de la facture électronique jointe à un PDF reçu (Factur-X) ; erreur claire si le PDF n'en
 * contient pas (simple PDF, à saisir comme une dépense ordinaire).
 */
export async function extractFacturXml(bytes, lib) {
  const { PDFDocument, PDFName, PDFArray, PDFDict, decodePDFRawStream } = lib;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const specs = [];
  const af = doc.catalog.lookupMaybe(PDFName.of('AF'), PDFArray);
  if (af) for (let i = 0; i < af.size(); i++) specs.push(af.lookup(i, PDFDict));
  const names = doc.catalog
    .lookupMaybe(PDFName.of('Names'), PDFDict)
    ?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict)
    ?.lookupMaybe(PDFName.of('Names'), PDFArray);
  if (names) for (let i = 1; i < names.size(); i += 2) specs.push(names.lookup(i, PDFDict));
  for (const spec of specs) {
    const name = (spec.lookup(PDFName.of('UF')) || spec.lookup(PDFName.of('F')))?.decodeText?.() || '';
    if (!EMBEDDED_NAMES.test(name)) continue;
    const ef = spec.lookup(PDFName.of('EF'), PDFDict);
    const stream = ef.lookup(PDFName.of('F')) || ef.lookup(PDFName.of('UF'));
    return new TextDecoder().decode(decodePDFRawStream(stream).decode());
  }
  throw new Error('Ce PDF ne contient aucune facture électronique (Factur-X) : enregistrez-le comme une dépense avec son justificatif.');
}
