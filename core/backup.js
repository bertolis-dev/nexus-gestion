/**
 * Sauvegarde complète et restauration (Paramètres › Mes données).
 *
 * - makeBackup : fichier JSON de sauvegarde (format et version notés, entreprise identifiée).
 * - readBackup : relit un fichier de sauvegarde Nexus (ce format, l'export de la démonstration ou une
 *   copie brute de l'état) ; refuse un fichier d'un autre logiciel ou d'une version plus récente.
 * - exerciseFecs : FEC de chaque exercice (en cours et clos) pour l'export complet en ZIP.
 * - readmeText : fichier LISEZMOI.txt de l'archive.
 *
 * La restauration ne remplace jamais les données en base : en mode connecté, la sauvegarde s'ouvre en
 * lecture seule dans une vue séparée (voir app/views/data-portability.js).
 */

import { Ledger } from './ledger.js?v=6eebe11';
import { encodeLatin9, exportFEC } from './reports.js?v=6eebe11';
import { SCHEMA_VERSION, migrateState } from './schema.js?v=6eebe11';
import { isCommercial } from './invoices.js?v=6eebe11';

export const BACKUP_FORMAT = 'nexus-gestion-sauvegarde';
export const BACKUP_VERSION = 1;

export class BackupError extends Error {}

/** Fichier de sauvegarde : l'état complet, avec format, version, date et entreprise. */
export function makeBackup(state, { exportedAt = new Date().toISOString() } = {}) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    application: 'Nexus Gestion',
    exportedAt,
    company: { name: state.company?.name || '', siren: state.company?.siren || '' },
    state,
  };
}

const isState = (s) => Boolean(s && typeof s === 'object' && s.company && typeof s.company === 'object' && s.book && s.ledger);

/** Pièces émises (factures, avoirs, acomptes), hors devis, bons de commande et de livraison. */
export const issuedDocuments = (state) => (state.book?.invoices || []).filter((i) => i.status === 'issued' && !isCommercial(i));

/**
 * Relit un fichier de sauvegarde (texte JSON ou objet déjà lu). Renvoie { state, summary } ;
 * lève BackupError avec un message clair si le fichier ne convient pas.
 */
export function readBackup(input) {
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      throw new BackupError('Ce fichier n’est pas une sauvegarde Nexus Gestion lisible (JSON invalide).');
    }
  }
  if (!data || typeof data !== 'object') throw new BackupError('Ce fichier n’est pas une sauvegarde Nexus Gestion.');
  if (data.format === BACKUP_FORMAT && Number(data.version) > BACKUP_VERSION) {
    throw new BackupError('Cette sauvegarde vient d’une version plus récente de Nexus Gestion : mettez la page à jour, puis réessayez.');
  }
  const raw = isState(data) ? data : isState(data.state) ? data.state : null;
  if (!raw) {
    // Export du serveur (lignes des tables) : lisible par un tableur, pas restaurable tel quel.
    if (data.structure || data.invoices || data.entries)
      throw new BackupError(
        'Ce fichier est l’export des données du serveur : il se consulte avec un tableur. Pour restaurer, choisissez le fichier « sauvegarde-nexus-….json ».',
      );
    throw new BackupError('Ce fichier n’est pas une sauvegarde Nexus Gestion (entreprise, factures ou écritures absentes).');
  }
  if ((raw.schemaVersion || 1) > SCHEMA_VERSION) {
    throw new BackupError('Cette sauvegarde vient d’une version plus récente de Nexus Gestion : mettez la page à jour, puis réessayez.');
  }
  const fy = raw.company.fiscalYear;
  if (!fy?.start || !fy?.end) throw new BackupError('Sauvegarde incomplète : l’exercice comptable de l’entreprise est absent.');
  if (!Array.isArray(raw.book.invoices) || !Array.isArray(raw.ledger.entries)) {
    throw new BackupError('Sauvegarde abîmée : la liste des factures ou des écritures est illisible.');
  }
  const state = migrateState(structuredClone(raw));
  return { state, summary: backupSummary(state, { exportedAt: data.exportedAt || data.exported_at || null }) };
}

/** Aperçu affiché avant toute restauration : entreprise, nombre de pièces, période couverte. */
export function backupSummary(state, { exportedAt = null } = {}) {
  const docs = issuedDocuments(state);
  const dates = [...docs.map((i) => i.issueDate), ...(state.ledger?.entries || []).map((e) => e.date)].filter(Boolean).sort();
  return {
    name: state.company?.name || 'Entreprise sans nom',
    siren: state.company?.siren || '',
    invoices: docs.filter((i) => i.type !== 'credit').length,
    credits: docs.filter((i) => i.type === 'credit').length,
    clients: (state.clients || []).length,
    entries: (state.ledger?.entries || []).length,
    purchases: (state.purchases || []).length,
    from: dates[0] || state.company?.fiscalYear?.start || null,
    to: dates.at(-1) || state.company?.fiscalYear?.end || null,
    fiscalYear: state.company?.fiscalYear || null,
    exportedAt,
  };
}

/** Avertissement si la sauvegarde appartient à une autre entreprise (SIREN différent), sinon null. */
export function sirenWarning(summary, company) {
  const a = String(summary?.siren || '').replace(/\s/g, '');
  const b = String(company?.siren || '').replace(/\s/g, '');
  if (!a || !b || a === b) return null;
  return `Attention : cette sauvegarde est celle d’une autre entreprise (SIREN ${a}, et non ${b}).`;
}

/**
 * FEC de chaque exercice : en cours (écritures validées seulement : les brouillons n'ont pas encore de
 * place dans le FEC) et exercices clos. Renvoie [{ name, bytes, entries, skipped, error }].
 */
export function exerciseFecs({ chart, siren, current, archives = [] }) {
  const out = [];
  const years = [...archives.map((a) => ({ ...a, closed: true })), ...(current ? [{ ...current, closed: false }] : [])];
  for (const y of years) {
    const all = y.ledger?.entries || [];
    const validated = all.filter((e) => e.status === 'validated');
    const label = `${y.fiscalYear.start.slice(0, 4)}${y.fiscalYear.end.slice(0, 4) !== y.fiscalYear.start.slice(0, 4) ? `-${y.fiscalYear.end.slice(0, 4)}` : ''}`;
    try {
      const ledger = new Ledger({ chart, fiscalYear: y.fiscalYear, state: { ...structuredClone(y.ledger), entries: structuredClone(validated) } });
      const fec = exportFEC(ledger, { siren, closingDate: y.fiscalYear.end });
      out.push({ name: `fec/${fec.fileName}`, bytes: encodeLatin9(fec.content), entries: validated.length, skipped: all.length - validated.length, label });
    } catch (err) {
      out.push({ name: null, bytes: null, entries: validated.length, skipped: all.length - validated.length, label, error: err.message });
    }
  }
  return out;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Contenu du fichier LISEZMOI.txt de l'export complet. */
export function readmeText({ company, date, demo = false, counts = {}, notes = [] }) {
  const lines = [
    'Nexus Gestion : export complet de vos données',
    '='.repeat(44),
    '',
    `Entreprise : ${company?.name || ''}${company?.siren ? ` (SIREN ${company.siren})` : ''}`,
    `Date de l’export : ${date}`,
    demo ? 'Données de démonstration (fictives).' : '',
    '',
    'Contenu de l’archive',
    '--------------------',
    `- sauvegarde-nexus-….json : sauvegarde complète, à réimporter dans Paramètres › Mes données › Restaurer une sauvegarde.`,
    counts.serverExport ? '- donnees-serveur.json : export des tables du serveur (lisible par un tableur ou un autre logiciel).' : '',
    `- fec/ : fichier des écritures comptables de chaque exercice (${plural(counts.fec || 0, 'fichier')}), au format exigé par l’administration fiscale.`,
    `- factures/ : PDF de vos factures, avoirs et acomptes émis (${plural(counts.pdf || 0, 'fichier')}), avec la facture électronique jointe (Factur-X).`,
    `- justificatifs/ : pièces jointes à vos dépenses et paiements (${plural(counts.receipts || 0, 'fichier')}).`,
    '',
    'Conservation',
    '------------',
    'Factures et pièces comptables se conservent 10 ans (article L123-22 du Code de commerce).',
    'Gardez cette archive dans un endroit sûr, de préférence en deux exemplaires.',
  ];
  if (notes.length) lines.push('', 'À savoir', '--------', ...notes.map((n) => `- ${n}`));
  return `${lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\r\n')}\r\n`;
}
