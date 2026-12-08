/**
 * TVA d'une facture de vente : répartition par nature d'opération et par taux, acomptes déduits, part
 * exigible à la facturation et à l'encaissement. Réexporté par core/invoices.js.
 */

import { divRound, sum } from './money.js?v=9e679df';
import { lineHt } from './invoices.js?v=9e679df';

/**
 * TVA d'une facture répartie par nature d'opération et par taux : { biens: [...], services: [...] },
 * chaque élément { rateBp, base, vat }. La part des services est calculée au prorata de sa base,
 * celle des biens prend le reste : la somme égale toujours le total de la facture.
 */
export function vatByNature(inv) {
  const out = { biens: [], services: [] };
  for (const v of inv.totals.vatBreakdown) {
    if (!v.vat) continue;
    const servicesBase = sum(inv.lines.filter((l) => l.nature === 'services' && l.vatRateBp === v.rateBp).map(lineHt));
    const servicesVat = v.base ? divRound(v.vat * servicesBase, v.base) : 0;
    if (servicesBase) out.services.push({ rateBp: v.rateBp, base: servicesBase, vat: servicesVat });
    if (v.base - servicesBase) out.biens.push({ rateBp: v.rateBp, base: v.base - servicesBase, vat: v.vat - servicesVat });
  }
  return out;
}

/** Répartition exacte d'un montant entier selon des poids (le reste d'arrondi sur le dernier). */
function allocate(total, weights) {
  const all = sum(weights);
  if (!all) return weights.map((_, i) => (i === weights.length - 1 ? total : 0));
  let left = total;
  return weights.map((w, i) => {
    if (i === weights.length - 1) return left;
    const part = divRound(total * w, all);
    left -= part;
    return part;
  });
}

/**
 * Acomptes déduits d'une facture finale, par taux : ventilation de chaque acompte (enregistrée avec
 * lui), sinon au prorata de la TVA de la facture (factures enregistrées avant cette ventilation).
 */
export function depositsByRate(inv) {
  const out = new Map();
  for (const d of inv.deposits || []) {
    let rows = d.vatBreakdown;
    if (!rows?.length) {
      const rates = inv.totals.vatBreakdown.filter((v) => v.vat);
      const weights = rates.map((v) => v.vat);
      const bases = allocate(d.amountHt, weights);
      const vats = allocate(d.amountVat, weights);
      rows = rates.map((v, i) => ({ rateBp: v.rateBp, base: bases[i], vat: vats[i] }));
    }
    for (const r of rows) {
      const o = out.get(r.rateBp) || { base: 0, vat: 0 };
      o.base += r.base;
      o.vat += r.vat;
      out.set(r.rateBp, o);
    }
  }
  return out;
}

/**
 * TVA d'une facture nette de ses acomptes, par taux, répartie entre la part exigible à la facturation
 * (`issue`) et celle exigible à l'encaissement (`receipt`) :
 *  - prestations de services : à l'encaissement, sauf option pour les débits ;
 *  - livraisons de biens : à la facturation, sauf un acompte (et l'avoir qui l'annule), exigible à son
 *    encaissement (CGI art. 269-2-a, depuis le 01/01/2023) — `receiptGoods`.
 * Le total des deux parts vaut exactement la TVA de la facture moins celle des acomptes déduits.
 */
export function vatSplit(inv, { vatOnDebits = inv.issuer?.vatOnDebits, receiptGoods = inv.type === 'deposit' } = {}) {
  const deposits = depositsByRate(inv);
  const rates = new Map(inv.totals.vatBreakdown.filter((v) => v.vat || deposits.has(v.rateBp)).map((v) => [v.rateBp, v]));
  for (const rateBp of deposits.keys()) if (!rates.has(rateBp)) rates.set(rateBp, { rateBp, base: 0, vat: 0 });
  const issue = [];
  const receipt = [];
  for (const v of rates.values()) {
    const d = deposits.get(v.rateBp) || { base: 0, vat: 0 };
    const base = v.base - d.base;
    const vat = v.vat - d.vat;
    if (!base && !vat) continue;
    // Part « services » du taux, d'après les lignes ; un taux présent seulement dans l'acompte suit la
    // nature de la facture.
    const servicesBase = sum(inv.lines.filter((l) => l.nature === 'services' && l.vatRateBp === v.rateBp).map(lineHt));
    const share = v.base ? [servicesBase, v.base] : inv.operationNature === 'services' ? [1, 1] : [0, 1];
    const services = { rateBp: v.rateBp, base: divRound(base * share[0], share[1]), vat: divRound(vat * share[0], share[1]) };
    const goods = { rateBp: v.rateBp, base: base - services.base, vat: vat - services.vat };
    if (services.base || services.vat) (vatOnDebits ? issue : receipt).push(services);
    if (goods.base || goods.vat) (receiptGoods ? receipt : issue).push(goods);
  }
  return { issue, receipt };
}
