/**
 * Écran « index ».
 */

/** Table de toutes les actions (clics sur un élément data-action), réparties par domaine. */
import { actionsTable as site } from './site.js?v=6eebe11';
import { actionsTable as shell } from './shell.js?v=6eebe11';
import { actionsTable as sales } from './sales.js?v=6eebe11';
import { actionsTable as expenses } from './expenses.js?v=6eebe11';
import { actionsTable as ocr } from './ocr.js?v=6eebe11';
import { actionsTable as bank } from './bank.js?v=6eebe11';
import { actionsTable as compta } from './compta.js?v=6eebe11';
import { actionsTable as vat } from './vat.js?v=6eebe11';
import { actionsTable as closing } from './closing.js?v=6eebe11';
import { actionsTable as micro } from './micro.js?v=6eebe11';
import { actionsTable as settings } from './settings.js?v=6eebe11';
import { actionsTable as clients } from './clients.js?v=6eebe11';
import { actionsTable as pilotage } from './pilotage.js?v=6eebe11';
import { actionsTable as rebill } from '../views/rebill.js?v=6eebe11';
import { actionsTable as caisse } from './caisse.js?v=6eebe11';
import { actionsTable as caisseSettings } from '../views/caisse-settings.js?v=6eebe11';
import { actionsTable as caissePayout } from '../views/caisse-payout.js?v=6eebe11';
import { actionsTable as caissePlus } from './caisse-plus.js?v=6eebe11';
import { actionsTable as caisseTools } from './caisse-tools.js?v=6eebe11';
import { actionsTable as caisseHome } from '../views/caisse-home.js?v=6eebe11';
import { actionsTable as productScan } from './product-scan.js?v=6eebe11'; // fiche d'un article, douchette hors de la vente
import './caisse-keys.js?v=6eebe11'; // douchette et dialogues de la caisse (écouteurs clavier)
import './doc-color.js?v=6eebe11'; // couleur d'une pièce choisie sur son écran (écouteur « change »)
import { actionsTable as ventes } from './ventes.js?v=6eebe11';
import { actionsTable as caisseOffline } from '../caisse-offline.js?v=6eebe11';
import { actionsTable as alerts } from './alerts.js?v=6eebe11';
import { actionsTable as devis } from './devis.js?v=6eebe11';
import { actionsTable as dataPortability } from './data-portability.js?v=6eebe11';
import { actionsTable as invoiceEmails } from '../views/invoice-emails.js?v=6eebe11';
import { actionsTable as emailCheck } from '../views/email-check.js?v=6eebe11';
import { actionsTable as payments } from './payments.js?v=6eebe11';
import { actionsTable as echeancier } from './echeancier.js?v=6eebe11';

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
  ...productScan,
  ...ventes,
  ...caisseOffline,
  ...alerts,
  ...devis,
  ...dataPortability,
  ...invoiceEmails,
  ...emailCheck,
  ...payments,
  ...echeancier,
};

import { ui } from '../state.js?v=6eebe11';

/** Exécute l'action demandée par un clic ; sans effet si elle est inconnue. */
export function runAction(action, ctx) {
  // Après le rendu, le focus revient sur le même bouton (même action, même élément) s'il existe encore.
  const d = ctx.el?.dataset || {};
  ui.refocus = { action, id: d.id, index: d.index, tab: d.tab, value: d.value };
  return ACTIONS[action]?.(ctx);
}
