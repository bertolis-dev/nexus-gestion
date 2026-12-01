/**
 * Écran « index ».
 */

/** Table de toutes les actions (clics sur un élément data-action), réparties par domaine. */
import { actionsTable as site } from './site.js?v=d765e26';
import { actionsTable as shell } from './shell.js?v=d765e26';
import { actionsTable as sales } from './sales.js?v=d765e26';
import { actionsTable as expenses } from './expenses.js?v=d765e26';
import { actionsTable as ocr } from './ocr.js?v=d765e26';
import { actionsTable as bank } from './bank.js?v=d765e26';
import { actionsTable as compta } from './compta.js?v=d765e26';
import { actionsTable as vat } from './vat.js?v=d765e26';
import { actionsTable as closing } from './closing.js?v=d765e26';
import { actionsTable as micro } from './micro.js?v=d765e26';
import { actionsTable as settings } from './settings.js?v=d765e26';
import { actionsTable as clients } from './clients.js?v=d765e26';
import { actionsTable as pilotage } from './pilotage.js?v=d765e26';
import { actionsTable as rebill } from '../views/rebill.js?v=d765e26';
import { actionsTable as caisse } from './caisse.js?v=d765e26';
import { actionsTable as caisseSettings } from '../views/caisse-settings.js?v=d765e26';
import { actionsTable as caissePayout } from '../views/caisse-payout.js?v=d765e26';
import { actionsTable as caissePlus } from './caisse-plus.js?v=d765e26';
import { actionsTable as caisseTools } from './caisse-tools.js?v=d765e26';
import './caisse-keys.js?v=d765e26'; // douchette et dialogues de la caisse (écouteurs clavier)
import { actionsTable as ventes } from './ventes.js?v=d765e26';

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
};

import { ui } from '../state.js?v=d765e26';

/** Exécute l'action demandée par un clic ; sans effet si elle est inconnue. */
export function runAction(action, ctx) {
  // Après le rendu, le focus revient sur le même bouton (même action, même élément) s'il existe encore.
  const d = ctx.el?.dataset || {};
  ui.refocus = { action, id: d.id, index: d.index, tab: d.tab, value: d.value };
  return ACTIONS[action]?.(ctx);
}
