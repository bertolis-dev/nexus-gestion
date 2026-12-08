/**
 * Sauvegarde automatique dans un dossier de l'ordinateur (par exemple un dossier OneDrive ou Dropbox,
 * donc copié hors de l'hébergeur) : une copie complète par jour, à l'ouverture de l'application,
 * les 30 plus récentes gardées. Navigateurs Chrome et Edge (accès aux dossiers) ; le dossier est
 * choisi une fois par l'utilisateur, l'autorisation est redemandée si le navigateur l'a oubliée.
 */
import { cloudState, today, ui, ws } from './state.js?v=497e671';

const DB = 'nexus-gestion-sauvegarde';
const KEEP = 30;
const PREFIX = 'nexus-gestion-';

export const backupSupported = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('kv', mode);
    const req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}
const getVal = (k) => kv('readonly', (s) => s.get(k));
const setVal = (k, v) => kv('readwrite', (s) => s.put(v, k));
const delVal = (k) => kv('readwrite', (s) => s.delete(k));

/** État affiché dans Paramètres › Mes données : { folder, last, needsPermission }. */
export async function backupStatus() {
  if (!backupSupported()) return { supported: false };
  const handle = await getVal('dir').catch(() => null);
  if (!handle) return { supported: true, folder: null };
  const perm = await handle.queryPermission({ mode: 'readwrite' }).catch(() => 'denied');
  return { supported: true, folder: handle.name, last: await getVal(lastKey()).catch(() => null), needsPermission: perm !== 'granted' };
}

// Entreprise ouverte : la dernière copie, l'essai du jour et les fichiers sont propres à chacune.
const sid = () => cloudState.meta?.structureId || '';
const lastKey = () => `last:${sid() || 'local'}`;
const filePrefix = () => `${PREFIX}${slug(ws.company.name)}${sid() ? `-${sid().slice(0, 8)}` : ''}-`;

const slug = (s) =>
  String(s || 'entreprise')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 40) || 'entreprise';

async function writeBackup(handle) {
  const day = today();
  const name = `${filePrefix()}${day}.json`;
  const file = await handle.getFileHandle(name, { create: true });
  const w = await file.createWritable();
  await w.write(JSON.stringify(ws.toJSON(), null, 2));
  await w.close();
  // On garde les 30 copies les plus récentes de cette entreprise (le nom contient la date : tri alphabétique).
  const mine = [];
  for await (const [n, h] of handle.entries())
    if (h.kind === 'file' && n.startsWith(filePrefix()) && /^\d{4}-\d{2}-\d{2}\.json$/.test(n.slice(filePrefix().length))) mine.push(n);
  mine.sort();
  for (const old of mine.slice(0, Math.max(0, mine.length - KEEP))) await handle.removeEntry(old).catch(() => {});
  const last = { day, at: new Date().toISOString(), name };
  await setVal(lastKey(), last);
  ui.backupInfo = null;
  return last;
}

/** Choix du dossier (clic de l'utilisateur), puis première copie tout de suite. */
export async function chooseBackupFolder() {
  const handle = await window.showDirectoryPicker({ id: 'nexus-sauvegarde', mode: 'readwrite', startIn: 'documents' });
  await setVal('dir', handle);
  ui.backupPaused = false;
  return writeBackup(handle);
}

/** Autorisation oubliée par le navigateur : redemandée sur un clic, puis copie du jour. */
export async function resumeBackup() {
  const handle = await getVal('dir');
  if (!handle) return null;
  if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') return null;
  ui.backupPaused = false;
  return writeBackup(handle);
}

export async function stopBackup() {
  await delVal('dir');
  ui.backupPaused = false;
}

const tried = new Set();
/**
 * À l'ouverture (une fois par jour et par session) : copie du jour si le dossier est autorisé ;
 * sinon `ui.backupPaused` signale qu'il faut un clic pour réautoriser. Jamais en démonstration.
 */
export async function autoBackup(onChange) {
  const attempt = `${sid()}|${today()}`;
  if (ui.demo || !ws || !backupSupported() || tried.has(attempt)) return;
  tried.add(attempt);
  try {
    const handle = await getVal('dir');
    if (!handle) return;
    const last = await getVal(lastKey());
    if (last?.day === today()) return;
    if ((await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      ui.backupPaused = true;
      ui.backupInfo = null;
      return onChange?.();
    }
    await writeBackup(handle);
  } catch {
    // Dossier supprimé ou déplacé : on le signale comme en pause, sans bloquer l'application.
    ui.backupPaused = true;
    ui.backupInfo = null;
    onChange?.();
  }
}
