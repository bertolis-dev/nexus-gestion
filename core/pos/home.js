/**
 * Accueil de la caisse (calculs purs) : le jour en un coup d'œil (chiffre d'affaires, tickets, panier
 * moyen, retours, espèces attendues dans le tiroir) et les alertes à traiter avant ou pendant la vente
 * (ventes hors connexion, paiement carte à finaliser, stock bas, clôture oubliée). Montants en centimes,
 * jours au format AAAA-MM-JJ à l'heure de Paris.
 */

import { formatEuros } from '../money.js?v=a23c12d';
import { posStats } from './stats.js?v=a23c12d';
import { parisDate } from './sale.js?v=a23c12d';

const s = (n) => (n > 1 ? 's' : '');
const qty = (q) => String(Math.round(q * 1000) / 1000).replace('.', ',');
const frDay = (day) => day.split('-').reverse().join('/');

/**
 * Résumé d'un jour : ventes enregistrées et ventes hors connexion pas encore envoyées (elles portent
 * `pending: true`), retours remboursés ou en cours (pas ceux refusés), du mode demandé (réel ou test).
 * Avec la session ouverte de la caisse et son récapitulatif (sessionSummary), les espèces attendues.
 * @returns {{ day, tickets, salesTtc, refundsTtc, revenueTtc, basket, returns, pending, openingFloat, expectedCash }}
 */
export function daySummary({ sales = [], returns = [], day, mode = 'live', session = null, sessionSum = null }) {
  const st = posStats(sales, returns, { from: day, to: day, mode });
  const back = returns.filter((r) => r.mode === mode && r.date === day && r.refund?.status !== 'failed');
  return {
    day,
    tickets: st.tickets,
    salesTtc: st.salesTtc,
    refundsTtc: st.refundsTtc,
    revenueTtc: st.revenueTtc,
    basket: st.basket,
    returns: back.length,
    pending: sales.filter((x) => x.pending && x.mode === mode && x.date === day).length,
    openingFloat: session ? session.openingFloat || 0 : null,
    expectedCash: session && sessionSum ? sessionSum.expectedCash : null,
  };
}

/** Ordre d'affichage des alertes : à traiter d'abord, puis à surveiller, puis pour information. */
const RANK = { danger: 0, warning: 1, info: 2 };

/**
 * Alertes de l'accueil de la caisse, de la plus urgente à la moins urgente.
 *  - waiting : ventes hors connexion pas encore enregistrées ({ status: 'pending' | 'refused' }) ;
 *  - attempts : tentatives de paiement par carte ; `counted` : identifiants déjà comptés dans le
 *    paiement en plusieurs fois en cours (pas « à finaliser ») ;
 *  - levels : état du stock (core/stock.js, stockLevels) ;
 *  - sessions, registers : sessions de caisse et caisses (nom), `registerId` : caisse de ce poste ;
 *  - day : aujourd'hui.
 * @returns {{ id, level: 'danger' | 'warning' | 'info', text, href, link }[]}
 */
export function posAlerts({ waiting = [], attempts = [], counted = [], levels = [], sessions = [], registers = [], registerId = null, day }) {
  const out = [];
  const refused = waiting.filter((w) => w.status === 'refused').length;
  const queued = waiting.length - refused;
  if (refused)
    out.push({
      id: 'offline-refused',
      level: 'danger',
      text: `${refused} vente${s(refused)} hors connexion refusée${s(refused)} par le serveur : corrigez la cause indiquée puis renvoyez-${refused > 1 ? 'les' : 'la'}.`,
      href: '#/caisse/attente',
      link: 'Voir les ventes en attente',
    });
  if (queued)
    out.push({
      id: 'offline-pending',
      level: 'warning',
      text: `${queued} vente${s(queued)} encaissée${s(queued)} hors connexion, en attente d’envoi (envoi automatique au retour du réseau).`,
      href: '#/caisse/attente',
      link: 'Voir les ventes en attente',
    });
  const done = new Set(counted);
  // Carte débitée chez le prestataire, vente pas enregistrée (coupure) ; à 0,00 € rien n'a été débité.
  for (const a of attempts.filter((x) => x.registerId === registerId && x.status === 'succeeded' && x.amount > 0 && !x.saleId && !done.has(x.id)))
    out.push({
      id: `card-${a.id}`,
      level: 'danger',
      text: `Paiement par carte de ${formatEuros(a.amount)} confirmé, vente non enregistrée : finalisez-la sans réencaisser le client.`,
      href: '#/caisse/vente',
      link: 'Finaliser dans l’écran de vente',
    });
  const name = (id) => registers.find((r) => r.id === id)?.name || 'Caisse';
  for (const x of sessions.filter((z) => !z.closedAt && z.openedAt && parisDate(z.openedAt) < day)) {
    const mine = x.registerId === registerId;
    out.push({
      id: `stale-${x.id}`,
      level: 'warning',
      text: `${mine ? 'Cette caisse' : `La caisse « ${name(x.registerId)} »`} est ouverte depuis le ${frDay(parisDate(x.openedAt))} : la clôture de ce jour n’a pas été faite.`,
      href: mine ? '#/caisse/cloture' : '',
      link: mine ? 'Clôturer la caisse' : '',
    });
  }
  const low = levels.filter((l) => l.low);
  if (low.length) {
    const shown = low.slice(0, 3).map((l) => `${l.item.label} (${qty(l.level)}, seuil ${qty(Number(l.item.stockAlert))})`);
    const more = low.length - shown.length;
    out.push({
      id: 'stock-low',
      level: 'warning',
      text: `Stock bas : ${shown.join(', ')}${more ? ` et ${more} autre${s(more)} article${s(more)}` : ''}.`,
      href: '#/caisse/inventaire',
      link: 'Voir le stock',
    });
  }
  return out.sort((a, b) => RANK[a.level] - RANK[b.level]);
}
