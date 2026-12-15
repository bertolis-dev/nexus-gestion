/**
 * Facture PDF Factur-X dans le navigateur : pdf-lib, polices et profil de couleur (copies locales de
 * app/vendor/, 1,4 Mo) chargés seulement à la première facture téléchargée ou envoyée.
 */

import { buildFacturXPdf } from '../core/facturx.js?v=8e8392e';
import { buildCii } from '../core/einvoice.js?v=8e8392e';
import { invoicePaymentQr } from '../core/epc.js?v=8e8392e';
import { isCommercial } from '../core/invoices.js?v=8e8392e';
import { pieceColorId } from '../core/doc-colors.js?v=8e8392e';

let assets = null;
const bytes = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer());

async function loadAssets() {
  if (!assets) {
    const [lib, regular, bold, icc] = await Promise.all([
      import('./vendor/pdf-lib.js?v=8e8392e'),
      bytes('vendor/fonts/manrope-400.ttf'),
      bytes('vendor/fonts/manrope-700.ttf'),
      bytes('vendor/srgb.icc'),
    ]);
    assets = { lib, fonts: { regular, bold }, icc };
  }
  return assets;
}

/** Logo de l'entreprise (Paramètres), enregistré en data URL PNG ou JPEG. */
function logoOf(company) {
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(company?.logo || '');
  return m ? { bytes: Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0)), type: m[1] === 'png' ? 'png' : 'jpg' } : null;
}

const FILE_PREFIX = { credit: 'avoir', quote: 'devis', order: 'bon-de-commande', delivery: 'bon-de-livraison' };
export const pdfFileName = (inv) => `${FILE_PREFIX[inv.type] || 'facture'}-${inv.number}.pdf`;

/**
 * PDF/A-3 Factur-X de la facture émise, avec le logo actuel de l'entreprise, le QR code de virement et
 * la couleur choisie pour la pièce (réglage de l'entreprise, ou `docColor` donné : page de signature).
 */
export async function invoicePdf(inv, company, { outstanding, attachments = [], docColor, einvoice = true } = {}) {
  const payload = invoicePaymentQr(inv, inv.issuer || company, outstanding);
  const paymentQr = payload ? (await import('./vendor/qrcode.js?v=8e8392e')).qrMatrix(payload) : null;
  // Devis, bon de commande ou de livraison : PDF simple, sans facture électronique jointe (pas de Factur-X).
  return buildFacturXPdf({
    ...(await loadAssets()),
    logo: logoOf(company),
    invoice: inv,
    // E-mail : PDF simple, sans facture électronique ni fichier à l'intérieur (les filtres des messageries
    // écartent souvent les PDF qui contiennent des fichiers). Téléchargement : Factur-X complet.
    xml: isCommercial(inv) || !einvoice ? null : buildCii(inv),
    paymentQr,
    attachments: einvoice ? attachments : [],
    docColor: docColor || pieceColorId(inv, company),
  });
}
