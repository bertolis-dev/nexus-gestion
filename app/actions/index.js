/**
 * Écran « index ».
 */

/** Table de toutes les actions (clics sur un élément data-action), réparties par domaine. */
import { actionsTable as site } from './site.js?v=9e679df';
import { actionsTable as shell } from './shell.js?v=9e679df';
import { actionsTable as sales } from './sales.js?v=9e679df';
import { actionsTable as expenses } from './expenses.js?v=9e679df';
import { actionsTable as ocr } from './ocr.js?v=9e679df';
import { actionsTable as bank } from './bank.js?v=9e679df';
import { actionsTable as compta } from './compta.js?v=9e679df';
import { actionsTable as vat } from './vat.js?v=9e679df';
import { actionsTable as closing } from './closing.js?v=9e679df';
import { actionsTable as micro } from './micro.js?v=9e679df';
import { actionsTable as settings } from './settings.js?v=9e679df';
import { actionsTable as clients } from './clients.js?v=9e679df';
import { actionsTable as pilotage } from './pilotage.js?v=9e679df';
import { actionsTable as rebill } from '../views/rebill.js?v=9e679df';
import { actionsTable as caisse } from './caisse.js?v=9e679df';
import { actionsTable as caisseSettings } from '../views/caisse-settings.js?v=9e679df';
import { actionsTable as caissePayout } from '../views/caisse-payout.js?v=9e679df';
import { actionsTable as caissePlus } from './caisse-plus.js?v=9e679df';
import { actionsTable as caisseTools } from './caisse-tools.js?v=9e679df';
import './caisse-keys.js?v=9e679df'; // douchette et dialogues de la caisse (écouteurs clavier)
import { actionsTable as ventes } from './ventes.js?v=9e679df';
import { actionsTable as caisseOffline } from '../caisse-offline.js?v=9e679df';
import { actionsTable as alerts } from './alerts.js?v=9e679df';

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

import { ui } from '../state.js?v=9e679df';

/** Exécute l'action demandée par un clic ; sans effet si elle est inconnue. */
export function runAction(action, ctx) {
  // Après le rendu, le focus revient sur le même bouton (même action, même élément) s'il existe encore.
  const d = ctx.el?.dataset || {};
  ui.refocus = { action, id: d.id, index: d.index, tab: d.tab, value: d.value };
  return ACTIONS[action]?.(ctx);
}
