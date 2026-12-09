/**
 * Caisse — retour d'articles depuis le ticket d'origine (responsable). Envoi protégé contre le double
 * clic : un seul envoi à la fois, et un identifiant de retour gardé dans ui.posReturn d'un essai à
 * l'autre pour ce ticket (après une erreur ou une coupure, le nouvel essai réutilise le même
 * identifiant : la base, pos_record_return, et l'application rendent alors le même retour, jamais deux).
 */

import * as caisse from '../caisse-cloud.js?v=ec7637b';
import { isPosManager, newSaleRef } from '../caisse-state.js?v=ec7637b';
import { render } from '../render.js?v=ec7637b';
import { cloudState, ui, ws } from '../state.js?v=ec7637b';
import { save, toast } from '../store.js?v=ec7637b';

const nowIso = () => new Date().toISOString();
const user = () => cloudState.session?.user?.id || 'demo';

/** Quantité saisie : nombre positif, 3 décimales au plus (virgule ou point). */
export const returnQtyOk = (v) => /^\d+([.,]\d{1,3})?$/.test(v) && Number(v.replace(',', '.')) > 0;

/** Formulaire « Retour d'articles » envoyé. */
export async function submitReturn(f, fd, form) {
  const saleId = form.dataset.id;
  const sale = ws.posSale(saleId);
  const prev = ui.posReturn?.saleId === saleId ? ui.posReturn : null;
  if (prev?.sending) return true; // double clic : l'envoi précédent n'est pas terminé
  const ref = prev?.ref || newSaleRef();
  ui.posReturn = { saleId, ref, values: { ...f, resell: sale.lines.map((_, i) => fd.has(`resell-${i}`)) } };
  const raw = sale.lines.map((_, i) => String(f[`qty-${i}`] || '').trim());
  const bad = raw.findIndex((v) => v && !returnQtyOk(v));
  if (bad >= 0) {
    ui.posReturn.error = `« ${sale.lines[bad].label} » : quantité illisible (un nombre positif, 3 décimales au plus, exemple : 1 ou 0,25).`;
    render();
    return true;
  }
  const wanted = sale.lines
    .map((_, i) => ({ lineIndex: i, qty: Number((raw[i] || '0').replace(',', '.')), resellable: fd.has(`resell-${i}`) }))
    .filter((w) => w.qty);
  if (!isPosManager()) {
    ui.posReturn.error = 'Les retours sont faits par le responsable.';
    render();
    return true;
  }
  const state = ui.posReturn;
  state.sending = true;
  render();
  // Bouton affiché « Enregistrement… » avant l'envoi ; un second envoi arrivé entre-temps trouve le verrou.
  await new Promise((resolve) => setTimeout(resolve, 0));
  let ret;
  try {
    if (ui.demo) ret = ws.recordReturn(saleId, { id: ref, at: nowIso(), user: user(), reason: f.reason, wanted, refundMethod: f.method });
    else {
      // Retour contrôlé et numéroté par la base : gardé tel quel (aucun recontrôle local qui le refuserait après coup).
      const row = await caisse.recordReturn({ id: ref, saleId, wanted, reason: f.reason, refundMethod: f.method });
      ret = ws.applyReturn(caisse.returnFromRow(row, ws.pos.sales));
    }
  } catch (err) {
    if (ui.posReturn === state) ui.posReturn = { ...state, sending: false, error: err.message };
    render();
    return true;
  }
  // Retour enregistré : le formulaire est vidé, même si le remboursement carte n'a pas pu être lancé.
  ui.posReturn = null;
  save();
  let note = '';
  if (ret.refund.method === 'card' && ret.refund.status === 'pending') {
    try {
      if (ui.demo) ws.completeRefund(ret.id, { status: 'done', refundId: `re_demo${Date.now()}` });
      else {
        const r = await caisse.refundStart(ret.id);
        if (r.refund_status !== 'pending') ws.completeRefund(ret.id, { status: r.refund_status, refundId: r.refund_id });
      }
      save();
    } catch (err) {
      note = ` Remboursement carte pas encore lancé (${err.message}) : il est relancé automatiquement à la prochaine ouverture de la caisse.`;
    }
  }
  const status = ret.refund.status;
  toast(
    status === 'failed'
      ? `Retour ${ret.number} enregistré, mais le remboursement sur la carte a été refusé : refaites le retour (en espèces par exemple).`
      : status === 'pending'
        ? `Retour ${ret.number} enregistré : remboursement carte en cours chez Stripe.${note}`
        : `Retour ${ret.number} enregistré.`,
    status === 'failed' || Boolean(note),
  );
  render();
  return true;
}
