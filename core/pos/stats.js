/**
 * Statistiques de caisse sur une période (jour, semaine du lundi au dimanche, mois) : nombre de
 * tickets, chiffre d'affaires TTC (retours déduits), panier moyen, meilleures ventes en quantité et en
 * chiffre d'affaires, ventes par heure (heure de Paris). Ventes réelles seulement (le mode test est à
 * part). Jours au format AAAA-MM-JJ, à l'heure de Paris (parisDate).
 */

import { divRound, sum } from '../money.js?v=1dc2b5f';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const utc = (day) => new Date(`${day}T00:00:00Z`);

/** Heure de Paris (0 à 23) d'un horodatage. */
export const parisHour = (at) => Number(new Date(at).toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }));

/** Bornes d'une période contenant `day` : { from, to } inclus. */
export function periodRange(kind, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) throw new Error('Jour illisible.');
  const d = utc(day);
  if (kind === 'week') {
    const back = (d.getUTCDay() + 6) % 7; // lundi = 0
    const from = new Date(d.getTime() - back * 864e5);
    return { from: iso(from), to: iso(new Date(from.getTime() + 6 * 864e5)) };
  }
  if (kind === 'month') {
    const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    return { from: iso(from), to: iso(to) };
  }
  return { from: day, to: day };
}

/** Période précédente ou suivante de même nature (navigation). */
export function shiftPeriod(kind, day, step) {
  const d = utc(day);
  if (kind === 'month') return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + step, 1)));
  return iso(new Date(d.getTime() + step * (kind === 'week' ? 7 : 1) * 864e5));
}

/**
 * @returns {{ tickets, salesTtc, refundsTtc, revenueTtc, basket, items: { itemId, label, qty, ttc }[], byRevenue, byHour: { hour, tickets, ttc }[] }}
 */
export function posStats(sales = [], returns = [], { from, to, mode = 'live' }) {
  const inRange = (x) => x.mode === mode && x.date >= from && x.date <= to;
  const mine = sales.filter(inRange);
  const back = returns.filter((r) => inRange(r) && r.refund?.status !== 'failed');
  const items = new Map();
  const add = (l, sign) => {
    const k = l.itemId || l.label;
    const it = items.get(k) || { itemId: l.itemId, label: l.label, qty: 0, ttc: 0 };
    it.qty = Math.round((it.qty + sign * l.qty) * 1000) / 1000;
    it.ttc += sign * l.ttc;
    items.set(k, it);
  };
  for (const s of mine) for (const l of s.lines) add(l, 1);
  for (const r of back) for (const l of r.lines) add(l, -1);
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, tickets: 0, ttc: 0 }));
  for (const s of mine) {
    // Vente hors connexion : heure de la vente sur le poste, pas l'heure d'envoi.
    const h = byHour[parisHour(s.localAt || s.at)];
    h.tickets++;
    h.ttc += s.totals.totalTtc;
  }
  const salesTtc = sum(mine.map((s) => s.totals.totalTtc));
  const refundsTtc = sum(back.map((r) => r.totals.totalTtc));
  const list = [...items.values()].filter((i) => i.qty > 0 || i.ttc > 0);
  return {
    tickets: mine.length,
    salesTtc,
    refundsTtc,
    revenueTtc: salesTtc - refundsTtc,
    basket: mine.length ? divRound(salesTtc, mine.length) : 0,
    items: [...list].sort((a, b) => b.qty - a.qty || b.ttc - a.ttc || a.label.localeCompare(b.label, 'fr')),
    byRevenue: [...list].sort((a, b) => b.ttc - a.ttc || b.qty - a.qty || a.label.localeCompare(b.label, 'fr')),
    byHour,
  };
}
