/**
 * Facture PDF Factur-X dans le navigateur : pdf-lib, polices et profil de couleur (copies locales de
 * app/vendor/, 1,4 Mo) chargés seulement à la première facture téléchargée ou envoyée.
 */

import { buildFacturXPdf } from '../core/facturx.js?v=9e679df';
import { buildCii } from '../core/einvoice.js?v=9e679df';
import { invoicePaymentQr } from '../core/epc.js?v=9e679df';
import { isCommercial } from '../core/invoices.js?v=9e679df';

let assets = null;
const bytes = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer());

async function loadAssets() {
  if (!assets) {
    const [lib, regular, bold, icc] = await Promise.all([
      import('./vendor/pdf-lib.js?v=9e679df'),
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

/** PDF/A-3 Factur-X de la facture émise, avec le logo actuel de l'entreprise et le QR code de virement. */
export async function invoicePdf(inv, company, { outstanding, attachments = [] } = {}) {
  const payload = invoicePaymentQr(inv, inv.issuer || company, outstanding);
  const paymentQr = payload ? (await import('./vendor/qrcode.js?v=9e679df')).qrMatrix(payload) : null;
  // Devis, bon de commande ou de livraison : PDF simple, sans facture électronique jointe (pas de Factur-X).
  return buildFacturXPdf({
    ...(await loadAssets()),
    logo: logoOf(company),
    invoice: inv,
    xml: isCommercial(inv) ? null : buildCii(inv),
    paymentQr,
    attachments,
  });
}
