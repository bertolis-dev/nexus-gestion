/**
 * Paramètres › Alertes par e-mail : enregistrement des réglages, échéances calculées enregistrées pour
 * le serveur (core/alerts.js explique ce choix), aperçu du récapitulatif (calculé par la base en mode
 * connecté, par l'application en démonstration).
 */

import { AlertError, alertItems, alertMessage, alertSettings, parseAlertForm, upcomingDeadlines } from '../../core/alerts.js?v=1dc2b5f';
import * as cloud from '../cloud.js?v=1dc2b5f';
import { serverHas } from '../capabilities.js?v=1dc2b5f';
import { render } from '../render.js?v=1dc2b5f';
import { cloudState, today, ui, ws } from '../state.js?v=1dc2b5f';
import { save, toast } from '../store.js?v=1dc2b5f';

const canWrite = () => ui.demo || ['dirigeant', 'expert', 'collaborateur'].includes(cloudState.role);
const same = (a, b) => JSON.stringify(a?.items || []) === JSON.stringify(b?.items || []);

/**
 * Prochaines échéances enregistrées dans les réglages (lues par le serveur chaque matin) : seulement si
 * les alertes d'échéance sont activées et si la liste a changé (ou date de plus de 7 jours).
 * Renvoie vrai si les réglages ont été modifiés (l'appelant enregistre).
 */
export function updateAlertDeadlines() {
  if (!ws || ui.posOfflineBoot || (!ui.demo && !serverHas('alerts')) || !canWrite()) return false;
  const a = alertSettings(ws.company);
  if (!a.enabled || !a.deadlines) return false;
  const now = today();
  const next = upcomingDeadlines(ws, now);
  const old = ws.company.alertDeadlines;
  const stale = !old?.computedAt || Date.parse(now) - Date.parse(old.computedAt) > 7 * 86400000;
  if (same(old, next) && !stale) return false;
  ws.company.alertDeadlines = next;
  return true;
}
export function refreshAlertDeadlines() {
  if (updateAlertDeadlines()) save();
}

/** Aperçu de démonstration (ou hors migration) : même calcul et même texte que la base. */
export function localPreview() {
  const now = today();
  const a = alertSettings(ws.company);
  const items = alertItems(ws, a, now, { deadlines: upcomingDeadlines(ws, now).items });
  return { recipient: a.email || 'adresse de votre compte', items, message: alertMessage(ws.company.name, items, now), local: true };
}

export const actionsTable = {
  'alerts-preview': async () => {
    if (ui.demo) {
      ui.alertsPreview = localPreview();
      return render();
    }
    ui.alertsPreview = { loading: true };
    render();
    try {
      ui.alertsPreview = await cloud.rpc('alerts_preview', { p_structure: cloudState.meta.structureId });
    } catch (err) {
      ui.alertsPreview = null;
      toast(`Aperçu indisponible : ${err.message}`, true);
    }
    render();
  },
};

if (typeof document !== 'undefined')
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form.dataset?.form !== 'alerts-settings') return;
    e.preventDefault();
    const fd = new FormData(form);
    const checked = new Set(['enabled', 'bank', 'deadlines', 'late', 'stock'].filter((k) => fd.has(k)));
    let alerts;
    try {
      alerts = parseAlertForm(Object.fromEntries(fd), checked);
    } catch (err) {
      if (err instanceof AlertError) return toast(err.message, true);
      throw err;
    }
    ws.company.alerts = alerts;
    updateAlertDeadlines();
    save();
    ui.alertsPreview = ui.demo ? localPreview() : null;
    toast(alerts.enabled ? 'Alertes enregistrées : un récapitulatif part chaque matin s’il y a du nouveau.' : 'Alertes désactivées.');
    render();
  });
