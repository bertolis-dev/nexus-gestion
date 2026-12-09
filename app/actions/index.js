/**
 * Écran « index ».
 */

/** Table de toutes les actions (clics sur un élément data-action), réparties par domaine. */
import { actionsTable as site } from './site.js?v=e5d40c4';
import { actionsTable as shell } from './shell.js?v=e5d40c4';
import { actionsTable as sales } from './sales.js?v=e5d40c4';
import { actionsTable as expenses } from './expenses.js?v=e5d40c4';
import { actionsTable as ocr } from './ocr.js?v=e5d40c4';
import { actionsTable as bank } from './bank.js?v=e5d40c4';
import { actionsTable as compta } from './compta.js?v=e5d40c4';
import { actionsTable as vat } from './vat.js?v=e5d40c4';
import { actionsTable as closing } from './closing.js?v=e5d40c4';
import { actionsTable as micro } from './micro.js?v=e5d40c4';
import { actionsTable as settings } from './settings.js?v=e5d40c4';
import { actionsTable as clients } from './clients.js?v=e5d40c4';
import { actionsTable as pilotage } from './pilotage.js?v=e5d40c4';
import { actionsTable as rebill } from '../views/rebill.js?v=e5d40c4';
import { actionsTable as caisse } from './caisse.js?v=e5d40c4';
import { actionsTable as caisseSettings } from '../views/caisse-settings.js?v=e5d40c4';
import { actionsTable as caissePayout } from '../views/caisse-payout.js?v=e5d40c4';
import { actionsTable as caissePlus } from './caisse-plus.js?v=e5d40c4';
import { actionsTable as caisseTools } from './caisse-tools.js?v=e5d40c4';
import './caisse-keys.js?v=e5d40c4'; // douchette et dialogues de la caisse (écouteurs clavier)
import { actionsTable as ventes } from './ventes.js?v=e5d40c4';
import { actionsTable as caisseOffline } from '../caisse-offline.js?v=e5d40c4';
import { actionsTable as alerts } from './alerts.js?v=e5d40c4';

const ACTIONS = {
  ...site,
  ...shell,
  ...sales,
  ...expenses,
  ...ocr,
  ...bank,
  ...compta,
  ...vat,
  ...closing,
  ...micro,
  ...settings,
  ...clients,
  ...pilotage,
  ...rebill,
  ...caisse,
  ...caisseSettings,
  ...caissePayout,
  ...caissePlus,
  ...caisseTools,
  ...ventes,
  ...caisseOffline,
  ...alerts,
};

import { ui } from '../state.js?v=e5d40c4';

/** Exécute l'action demandée par un clic ; sans effet si elle est inconnue. */
export function runAction(action, ctx) {
  // Après le rendu, le focus revient sur le même bouton (même action, même élément) s'il existe encore.
  const d = ctx.el?.dataset || {};
  ui.refocus = { action, id: d.id, index: d.index, tab: d.tab, value: d.value };
  return ACTIONS[action]?.(ctx);
}
