/**
 * Paramètres › Mes données : export complet en ZIP et restauration d'une sauvegarde.
 *
 * Sécurité : en mode connecté, une sauvegarde n'écrase jamais les données en base. Elle s'ouvre
 * seulement en lecture seule, dans un espace à part (ui.backupView), qui n'est ni enregistré ni
 * synchronisé ; seule la démonstration (données dans ce navigateur) peut être remplacée.
 */

import { BackupError, readBackup, sirenWarning } from '../../core/backup.js?v=ea23db2';
import { Workspace } from '../../core/workspace.js?v=ea23db2';
import { buildFullExport } from '../data-export.js?v=ea23db2';
import { render } from '../render.js?v=ea23db2';
import { resetCompanyUi, setWs, ui, ws } from '../state.js?v=ea23db2';
import { download, save, toast } from '../store.js?v=ea23db2';
import { zipProgressHtml } from '../views/data-portability.js?v=ea23db2';

/** Met à jour la barre de progression sans redessiner l'écran (la saisie en cours n'est pas perdue). */
function showProgress(p) {
  ui.zipExport = p;
  const el = document.getElementById('zip-progress');
  if (el) el.outerHTML = zipProgressHtml(p).s;
}

async function readFileText(file) {
  if (file.size > 200 * 1024 * 1024) throw new BackupError('Fichier trop volumineux pour une sauvegarde Nexus Gestion.');
  return file.text();
}

export const actionsTable = {
  'data-export-zip': async () => {
    if (ui.zipExport) return;
    ui.zipExport = { done: 0, total: 1, label: 'Démarrage' };
    render();
    try {
      const { fileName, bytes, counts } = await buildFullExport({ onProgress: showProgress });
      download(fileName, bytes, 'application/zip');
      toast(`Export complet téléchargé : ${counts.pdf} PDF, ${counts.fec} FEC, ${counts.receipts} justificatif(s).`);
    } catch (err) {
      toast(`Export impossible : ${err?.message || err}`, true);
    } finally {
      ui.zipExport = null;
      render();
    }
  },
  'restore-cancel': async () => {
    ui.pendingRestore = null;
    return render();
  },
  /** Démonstration : la sauvegarde remplace les données fictives de ce navigateur. */
  'restore-demo': async () => {
    const p = ui.pendingRestore;
    if (!p || !ui.demo) return;
    const warn = sirenWarning(p.summary, ws.company);
    if (!confirm(`${warn ? `${warn}\n\n` : ''}Remplacer les données de démonstration par cette sauvegarde (${p.summary.name}) ?`)) return;
    setWs(new Workspace({ company: p.state.company, state: p.state }));
    resetCompanyUi();
    ui.demo = true;
    save();
    render();
    toast(`Sauvegarde restaurée : ${p.summary.invoices} facture(s), ${p.summary.entries} écriture(s).`);
  },
  /** Mode connecté : consultation seule, dans une vue séparée ; rien n'est remplacé ni envoyé. */
  'restore-readonly': async () => {
    const p = ui.pendingRestore;
    if (!p) return;
    ui.backupView = { state: p.state, summary: p.summary };
    ui.pendingRestore = null;
    render();
    document.querySelector('[data-backup-viewer]')?.scrollIntoView({ block: 'start' });
  },
  'backup-view-close': async () => {
    ui.backupView = null;
    return render();
  },
};

// Choix du fichier de sauvegarde : contrôlé (format, version, entreprise) puis aperçu, sans rien remplacer.
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (!el?.matches?.('[data-restore-file]') || !el.files?.[0]) return;
  const file = el.files[0];
  try {
    const { state, summary } = readBackup(await readFileText(file));
    ui.pendingRestore = { state, summary, fileName: file.name };
    render();
  } catch (err) {
    el.value = '';
    toast(err instanceof BackupError ? err.message : `Fichier illisible : ${err?.message || err}`, true);
  }
});
