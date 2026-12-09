/**
 * Factures reçues (réimport depuis la plateforme agréée) : XML CII ou UBL, PDF Factur-X (XML joint
 * extrait) ou archive ZIP contenant ces fichiers. pdf-lib n'est chargé que pour un PDF.
 */

import { purchaseLinesFrom, readIncomingInvoice } from '../core/einvoice-in.js?v=ec7637b';
import { MAX_AMOUNT_CENTS, TOO_HIGH } from '../core/money.js?v=ec7637b';
import { findDuplicates } from '../core/purchases.js?v=ec7637b';
import { extractFacturXml } from '../core/facturx.js?v=ec7637b';
import { readZip } from '../core/zip.js?v=ec7637b';

/** Décompression « deflate » native du navigateur. */
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const UNREADABLE_PDF = 'PDF illisible ou sans facture électronique jointe';

async function xmlOf(name, bytes) {
  if (!/\.pdf$/i.test(name)) return new TextDecoder().decode(bytes);
  // Erreurs internes de la lecture du PDF (« Cannot read properties of undefined… ») : message clair.
  let xml;
  try {
    xml = await extractFacturXml(bytes, await import('./vendor/pdf-lib.js?v=ec7637b'));
  } catch (err) {
    // PDF valide sans facture jointe : le message de core/facturx.js est déjà clair.
    throw new Error(/^Ce PDF ne contient/.test(err?.message || '') ? err.message : UNREADABLE_PDF, { cause: err });
  }
  if (!xml) throw new Error(UNREADABLE_PDF);
  return xml;
}

/** Doublons probables parmi les dépenses déjà enregistrées, signalés dès l'aperçu. */
export function receivedDuplicates(inv, purchases = []) {
  try {
    const candidate = {
      supplier: { name: inv.seller.name },
      date: inv.issueDate,
      number: inv.number,
      type: inv.type === 'credit' ? 'credit' : 'invoice',
      lines: purchaseLinesFrom(inv, 'autre'),
    };
    return findDuplicates(candidate, purchases);
  } catch {
    return [];
  }
}

/**
 * { invoices: [{ inv, file, duplicates }], errors: [message] } pour les fichiers choisis.
 * @param {string} ownSiren SIREN de l'entreprise (facture adressée à une autre, ou émise par elle-même)
 * @param {object[]} purchases dépenses déjà enregistrées (détection des doublons dès l'aperçu)
 */
export async function readReceivedInvoices(files, ownSiren, purchases = []) {
  const entries = [];
  const errors = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) {
      try {
        for (const e of await readZip(bytes, { inflate: inflateRaw }))
          if (/\.(xml|pdf)$/i.test(e.name)) entries.push({ name: e.name.split('/').pop(), bytes: e.data });
      } catch (err) {
        errors.push(`${f.name} : ${err.message}`);
      }
    } else entries.push({ name: f.name, bytes });
  }
  const invoices = [];
  for (const e of entries) {
    try {
      const inv = readIncomingInvoice(await xmlOf(e.name, e.bytes), { ownSiren });
      if (![inv.totalTtc, inv.totalHt, inv.totalVat].every((v) => Number.isSafeInteger(v) && Math.abs(v) <= MAX_AMOUNT_CENTS)) throw new Error(TOO_HIGH);
      const type = /\.pdf$/i.test(e.name) ? 'application/pdf' : 'application/xml';
      invoices.push({ inv, file: new File([e.bytes], e.name, { type }), duplicates: receivedDuplicates(inv, purchases) });
    } catch (err) {
      errors.push(`${e.name} : ${err.message}`);
    }
  }
  return { invoices, errors };
}
