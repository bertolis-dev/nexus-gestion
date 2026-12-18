/**
 * Paramètres › Mes données : export complet en ZIP (avec progression) et restauration d'une sauvegarde.
 *
 * Restauration : en démonstration, la sauvegarde remplace les données de démonstration. En mode
 * connecté, rien n'est jamais remplacé en base : la sauvegarde s'ouvre en lecture seule, dans une vue
 * séparée (consultation hors ligne de l'ancienne copie, jamais synchronisée).
 */

import { issuedDocuments, sirenWarning } from '../../core/backup.js?v=6eebe11';
import { DOCUMENT_LABELS } from '../../core/invoices.js?v=6eebe11';
import { field, html, raw } from '../html.js?v=6eebe11';
import { eur, frDate, ui, ws } from '../state.js?v=6eebe11';
import { badge } from '../ui/common.js?v=6eebe11';

/** Barre de progression de l'export (mise à jour directement, sans redessiner toute la page). */
export function zipProgressHtml(p) {
  if (!p) return html`<div id="zip-progress" hidden></div>`;
  return html`<div id="zip-progress" role="status" aria-live="polite" style="display:flex;flex-direction:column;gap:4px;max-width:480px">
    <progress max="${p.total}" value="${p.done}" style="width:100%" aria-label="Préparation de l’archive"></progress>
    <span class="text-muted" style="font-size:13px">Préparation de l’archive : ${p.done} / ${p.total} · ${p.label}</span>
  </div>`;
}

export function exportZipCard() {
  const busy = Boolean(ui.zipExport);
  return html`<div class="card" style="display:flex;flex-direction:column;gap:10px;margin-top:16px">
    <h2>Export complet (ZIP)</h2>
    <p class="text-muted" style="margin:0">
      Un seul fichier avec tout : sauvegarde, FEC de chaque exercice, PDF de vos factures et avoirs, justificatifs et un fichier LISEZMOI. Vous pouvez continuer
      à travailler pendant la préparation.
    </p>
    <div>
      <button class="btn btn-primary" data-action="data-export-zip" ${busy ? raw('disabled aria-busy="true"') : ''}>
        ${busy ? 'Préparation en cours…' : 'Exporter tout en ZIP'}
      </button>
    </div>
    ${zipProgressHtml(ui.zipExport)}
  </div>`;
}

export function restoreCard() {
  const p = ui.pendingRestore;
  return html`<div class="card" style="display:flex;flex-direction:column;gap:10px;margin-top:16px">
    <h2>Restaurer une sauvegarde</h2>
    <p class="text-muted" style="margin:0">
      ${
        ui.demo
          ? 'Choisissez un fichier de sauvegarde Nexus (.json) : il remplacera les données de démonstration.'
          : 'Choisissez un fichier de sauvegarde Nexus (.json) pour le consulter en lecture seule. Vos données en ligne ne sont jamais remplacées.'
      }
    </p>
    ${
      p
        ? restorePreview(p)
        : field('Fichier de sauvegarde', html`<input class="input" type="file" accept=".json,application/json" data-restore-file style="max-width:420px" />`)
    }
  </div>`;
}

function restorePreview(p) {
  const s = p.summary;
  const warn = sirenWarning(s, ws.company);
  return html`<div class="notice-gold" data-restore-preview style="display:flex;flex-direction:column;gap:6px">
    <strong>${s.name}${s.siren ? ` · SIREN ${s.siren}` : ''}</strong>
    <span>
      ${s.invoices} facture(s), ${s.credits} avoir(s), ${s.clients} client(s), ${s.entries} écriture(s)
      ${s.from ? ` · du ${frDate(s.from)} au ${frDate(s.to)}` : ''}${s.exportedAt ? ` · sauvegarde du ${frDate(s.exportedAt.slice(0, 10))}` : ''}
    </span>
    <span class="text-muted" style="font-size:13px">Fichier : ${p.fileName}</span>
    ${warn ? html`<p role="alert" class="issues-box" style="margin:0">${warn}</p>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
      ${
        ui.demo
          ? html`<button class="btn btn-primary" data-action="restore-demo">Remplacer les données de démonstration</button>`
          : html`<button class="btn btn-primary" data-action="restore-readonly">Ouvrir en lecture seule</button>`
      }
      <button class="btn btn-secondary" data-action="restore-cancel">Annuler</button>
    </div>
  </div>`;
}

/** Vue séparée, en lecture seule, d'une ancienne sauvegarde (mode connecté) : rien n'est synchronisé. */
export function backupViewer() {
  const v = ui.backupView;
  if (!v) return '';
  const s = v.summary;
  const docs = issuedDocuments(v.state).sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  const entries = [...(v.state.ledger?.entries || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return html`<div class="card" data-backup-viewer style="display:flex;flex-direction:column;gap:12px;border:2px solid var(--landing-gold-500)">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <h2 style="margin:0">Sauvegarde en lecture seule : ${s.name}</h2>
      ${badge('Lecture seule, hors ligne', 'warning')}
    </div>
    <p class="text-muted" style="margin:0">
      Consultation de l’ancienne copie${s.exportedAt ? ` du ${frDate(s.exportedAt.slice(0, 10))}` : ''}. Rien n’est modifié ni envoyé : vos données en ligne
      restent celles affichées partout ailleurs.
    </p>
    ${sirenWarning(s, ws.company) ? html`<p role="alert" class="issues-box" style="margin:0">${sirenWarning(s, ws.company)}</p>` : ''}
    <h3 style="margin:0">Factures et avoirs (${docs.length})</h3>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Numéro</th>
            <th>Date</th>
            <th>Client</th>
            <th style="text-align:right">Total TTC</th>
          </tr>
        </thead>
        <tbody>
          ${docs.slice(0, 300).map(
            (i) =>
              html`<tr>
                <td data-label="Numéro">${DOCUMENT_LABELS[i.type] || 'Facture'} ${i.number}</td>
                <td data-label="Date">${frDate(i.issueDate)}</td>
                <td data-label="Client">${i.client?.name || ''}</td>
                <td data-label="Total TTC" style="text-align:right">${eur(i.totals?.totalTtc)}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <h3 style="margin:0">Écritures (${entries.length})</h3>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Journal</th>
            <th>Libellé</th>
          </tr>
        </thead>
        <tbody>
          ${entries.slice(0, 300).map(
            (e) =>
              html`<tr>
                <td data-label="Date">${frDate(e.date)}</td>
                <td data-label="Journal">${e.journal}</td>
                <td data-label="Libellé">${e.label || ''}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    ${docs.length > 300 || entries.length > 300 ? html`<p class="text-muted" style="margin:0">Seules les 300 plus récentes de chaque liste sont affichées.</p>` : ''}
    <div><button class="btn btn-secondary" data-action="backup-view-close">Fermer la sauvegarde</button></div>
  </div>`;
}
