/**
 * Export complet en un seul fichier ZIP (Paramètres › Mes données) : sauvegarde JSON, FEC de chaque
 * exercice, PDF de toutes les pièces émises, justificatifs disponibles et LISEZMOI.txt.
 *
 * Préparé par étapes, avec une pause entre deux fichiers : l'interface reste utilisable et la
 * progression s'affiche (onProgress). Une pièce illisible n'arrête pas l'export : elle est signalée
 * dans le LISEZMOI.
 */

import { exerciseFecs, issuedDocuments, makeBackup, readmeText } from '../core/backup.js?v=6eebe11';
import { ledgerStateFromRows } from '../core/sync.js?v=6eebe11';
import { createZip } from '../core/zip.js?v=6eebe11';
import * as cloud from './cloud.js?v=6eebe11';
import { invoicePdf, pdfFileName } from './facturx-ui.js?v=6eebe11';
import { cloudState, today, ui, ws } from './state.js?v=6eebe11';

const pause = () => new Promise((r) => setTimeout(r, 0));
const enc = (s) => new TextEncoder().encode(s);
const safeName = (s) => String(s || 'fichier').replace(/[\\/:*?"<>|]+/g, '-');

/** Exercices clos : archives locales (démonstration), sinon relus en base. */
async function closedYears() {
  if (ui.demo || !cloudState.meta) return ws.archives.map((a) => ({ fiscalYear: a.fiscalYear, ledger: a.ledger }));
  const rows = await cloud.closedFiscalYears(cloudState.meta.structureId);
  const years = [];
  for (const r of rows) {
    const entries = await cloud.fiscalYearEntries(cloudState.meta.structureId, r.id);
    years.push({ fiscalYear: { start: r.start_date, end: r.end_date }, ledger: ledgerStateFromRows(entries, r) });
  }
  return years.reverse();
}

/** Justificatifs stockés (mode connecté) ; la démonstration n'a pas de pièce réelle. */
async function receiptFiles(notes, step) {
  if (ui.demo || !cloudState.meta) return [];
  const files = [];
  const used = new Set();
  for (const doc of cloudState.documents || []) {
    step(`Justificatif ${doc.original_name || ''}`);
    try {
      const bytes = new Uint8Array(await (await fetch(await cloud.receiptUrl(doc.storage_path))).arrayBuffer());
      let name = `justificatifs/${safeName(doc.linked_entity || 'piece')}-${safeName(doc.original_name || doc.id)}`;
      while (used.has(name)) name = name.replace(/(\.[^.]*)?$/, '-bis$1');
      used.add(name);
      files.push({ name, data: bytes });
    } catch {
      notes.push(`Justificatif « ${doc.original_name || doc.storage_path} » illisible pour le moment : téléchargez-le depuis la dépense.`);
    }
    await pause();
  }
  return files;
}

/**
 * Prépare l'archive ; onProgress({ done, total, label }) à chaque étape. Renvoie
 * { fileName, bytes, counts }.
 */
export async function buildFullExport({ onProgress = () => {} } = {}) {
  const state = ws.toJSON();
  const docs = issuedDocuments(state);
  const nDocs = (cloudState.documents || []).length;
  const total = 4 + docs.length + (ui.demo ? 0 : nDocs);
  let done = 0;
  const step = (label) => onProgress({ done: ++done, total, label });
  const notes = [];
  const files = [];
  const date = today();

  step('Sauvegarde complète');
  files.push({ name: `sauvegarde-nexus-${date}.json`, data: enc(JSON.stringify(makeBackup(state), null, 2)) });
  let serverExport = false;
  if (!ui.demo && cloudState.meta) {
    try {
      files.push({ name: 'donnees-serveur.json', data: enc(JSON.stringify(await cloud.exportStructure(cloudState.meta.structureId), null, 2)) });
      serverExport = true;
    } catch (err) {
      notes.push(`Export des tables du serveur indisponible (${cloud.friendly(err)}).`);
    }
  }
  await pause();

  step('Fichiers des écritures comptables (FEC)');
  let archives = [];
  try {
    archives = await closedYears();
  } catch (err) {
    notes.push(`Exercices clos non relus (${cloud.friendly(err)}) : leur FEC se télécharge depuis Comptabilité › Exercices clos.`);
  }
  const fecs = exerciseFecs({
    chart: ws.chart,
    siren: ws.company.siren,
    current: { fiscalYear: ws.company.fiscalYear, ledger: ws.ledger.toJSON() },
    archives,
  });
  for (const f of fecs) {
    if (f.bytes) files.push({ name: f.name, data: f.bytes });
    else notes.push(`FEC de l’exercice ${f.label} non produit : ${f.error}`);
    if (f.bytes && f.skipped) notes.push(`FEC de l’exercice ${f.label} : ${f.skipped} écriture(s) pas encore validée(s) n’y figurent pas.`);
  }
  await pause();

  let pdf = 0;
  for (const inv of docs) {
    step(`PDF ${inv.number}`);
    try {
      files.push({ name: `factures/${safeName(pdfFileName(inv))}`, data: await invoicePdf(inv, ws.company) });
      pdf++;
    } catch {
      notes.push(`PDF de la pièce ${inv.number} non produit : téléchargez-le depuis sa fiche.`);
    }
    await pause();
  }

  const receipts = await receiptFiles(notes, step);
  files.push(...receipts);
  if (ui.demo) notes.push('Démonstration : aucun justificatif réel n’est stocké, le dossier justificatifs/ est vide.');

  step('Lisez-moi');
  const counts = { fec: fecs.filter((f) => f.bytes).length, pdf, receipts: receipts.length, serverExport };
  files.push({ name: 'LISEZMOI.txt', data: enc(readmeText({ company: ws.company, date, demo: ui.demo, counts, notes })) });
  await pause();
  step('Compression');
  const bytes = createZip(files);
  return { fileName: `nexus-gestion-export-complet-${safeName(ws.company.siren || 'entreprise')}-${date}.zip`, bytes, counts, files: files.map((f) => f.name) };
}
