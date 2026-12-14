/**
 * Écran « index ».
 */

/** Table de toutes les actions (clics sur un élément data-action), réparties par domaine. */
import { actionsTable as site } from './site.js?v=f1ad31e';
import { actionsTable as shell } from './shell.js?v=f1ad31e';
import { actionsTable as sales } from './sales.js?v=f1ad31e';
import { actionsTable as expenses } from './expenses.js?v=f1ad31e';
import { actionsTable as ocr } from './ocr.js?v=f1ad31e';
import { actionsTable as bank } from './bank.js?v=f1ad31e';
import { actionsTable as compta } from './compta.js?v=f1ad31e';
import { actionsTable as vat } from './vat.js?v=f1ad31e';
import { actionsTable as closing } from './closing.js?v=f1ad31e';
import { actionsTable as micro } from './micro.js?v=f1ad31e';
import { actionsTable as settings } from './settings.js?v=f1ad31e';
import { actionsTable as clients } from './clients.js?v=f1ad31e';
import { actionsTable as pilotage } from './pilotage.js?v=f1ad31e';
import { actionsTable as rebill } from '../views/rebill.js?v=f1ad31e';
import { actionsTable as caisse } from './caisse.js?v=f1ad31e';
import { actionsTable as caisseSettings } from '../views/caisse-settings.js?v=f1ad31e';
import { actionsTable as caissePayout } from '../views/caisse-payout.js?v=f1ad31e';
import { actionsTable as caissePlus } from './caisse-plus.js?v=f1ad31e';
import { actionsTable as caisseTools } from './caisse-tools.js?v=f1ad31e';
import { actionsTable as caisseHome } from '../views/caisse-home.js?v=f1ad31e';
import './caisse-keys.js?v=f1ad31e'; // douchette et dialogues de la caisse (écouteurs clavier)
import './doc-color.js?v=f1ad31e'; // couleur d'une pièce choisie sur son écran (écouteur « change »)
import { actionsTable as ventes } from './ventes.js?v=f1ad31e';
import { actionsTable as caisseOffline } from '../caisse-offline.js?v=f1ad31e';
import { actionsTable as alerts } from './alerts.js?v=f1ad31e';
import { actionsTable as devis } from './devis.js?v=f1ad31e';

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
  ...caisseHome,
  ...ventes,
  ...caisseOffline,
  ...alerts,
  ...devis,
};

import { ui } from '../state.js?v=f1ad31e';

/** Exécute l'action demandée par un clic ; sans effet si elle est inconnue. */
export function runAction(action, ctx) {
  // Après le rendu, le focus revient sur le même bouton (même action, même élément) s'il existe encore.
  const d = ctx.el?.dataset || {};
  ui.refocus = { action, id: d.id, index: d.index, tab: d.tab, value: d.value };
  return ACTIONS[action]?.(ctx);
}
