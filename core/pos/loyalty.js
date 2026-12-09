/**
 * Carte de fidélité de la caisse. Règle réglée par le dirigeant (Paramètres › Caisse) : X points par
 * euro payé, remise de Y € pour Z points. Les points ne sont stockés nulle part en double : le solde
 * d'une carte se déduit des ventes de caisse (chaque ticket porte les points gagnés et utilisés, figés
 * et chaînés avec la vente), les retours retirant les points gagnés et rendant les points utilisés au
 * prorata du montant rendu. La base refait le même calcul avant d'accepter une remise (migration 0037).
 *
 * La remise fidélité est une réduction commerciale sur le ticket (pas un moyen de paiement) : elle est
 * répartie sur les lignes (loyaltyCents) au prorata de leur montant, ce qui réduit la TVA de chaque taux
 * et permet les retours au prorata.
 */

import { divRound, sum } from '../money.js?v=bf23008';
import { gtinCheckOk } from './barcode.js?v=bf23008';
import { lineTtc } from './cart.js?v=bf23008';

export class LoyaltyError extends Error {}

export const DEFAULT_LOYALTY = { enabled: false, pointsPerEuro: 1, rewardPoints: 100, rewardCents: 500 };

/** Préfixe des cartes de fidélité (EAN-13 à usage interne, 20 à 29 ; 29 réservé aux cartes). */
export const CARD_PREFIX = '29';

const intIn = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;

/** Règle de fidélité lue dans les réglages (valeurs par défaut si absentes). */
export function loyaltyRule(raw) {
  const r = { ...DEFAULT_LOYALTY, ...(raw || {}) };
  return {
    enabled: Boolean(r.enabled),
    pointsPerEuro: intIn(r.pointsPerEuro, 1, 100) ? r.pointsPerEuro : DEFAULT_LOYALTY.pointsPerEuro,
    rewardPoints: intIn(r.rewardPoints, 1, 1000000) ? r.rewardPoints : DEFAULT_LOYALTY.rewardPoints,
    rewardCents: intIn(r.rewardCents, 1, 100000) ? r.rewardCents : DEFAULT_LOYALTY.rewardCents,
  };
}

/** Contrôle d'une règle saisie (Paramètres › Caisse) : nombres entiers raisonnables. */
export function checkLoyaltyRule({ enabled, pointsPerEuro, rewardPoints, rewardCents }) {
  if (!intIn(pointsPerEuro, 1, 100)) throw new LoyaltyError('Points par euro : un nombre entier de 1 à 100.');
  if (!intIn(rewardPoints, 1, 1000000)) throw new LoyaltyError('Points nécessaires : un nombre entier positif.');
  if (!intIn(rewardCents, 1, 100000)) throw new LoyaltyError('Montant de la remise : entre 0,01 € et 1 000 €.');
  return { enabled: Boolean(enabled), pointsPerEuro, rewardPoints, rewardCents };
}

/** Code lu ou saisi : est-ce une carte de fidélité (EAN-13 commençant par 29, clé correcte) ? */
export const isLoyaltyCard = (code) => /^29\d{11}$/.test(String(code || '')) && gtinCheckOk(code) === true;

/** Clé de contrôle EAN-13 d'un corps de 12 chiffres. */
export function ean13CheckDigit(body12) {
  const total = [...body12].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (total % 10)) % 10);
}

/** Nouveau numéro de carte : 29 + 10 chiffres suivant le plus grand déjà attribué + clé. */
export function newCardCode(clients = []) {
  const used = clients.map((c) => c.loyaltyCard).filter(isLoyaltyCard);
  const max = used.reduce((m, c) => Math.max(m, Number(c.slice(2, 12))), 0);
  if (max >= 9999999999) throw new LoyaltyError('Plus aucun numéro de carte disponible.');
  const body = CARD_PREFIX + String(max + 1).padStart(10, '0');
  return body + ean13CheckDigit(body);
}

/** Client porteur d'une carte, ou null. */
export const clientByCard = (clients = [], card) => (card && clients.find((c) => c.loyaltyCard === card)) || null;

/** Points gagnés pour un montant payé (centimes) : arrondi à l'entier inférieur. */
export const earnedPoints = (paidTtc, rule) => Math.max(0, Math.floor((paidTtc * rule.pointsPerEuro) / 100));

/** Montant rendu (retours non refusés) sur un ticket. */
const refundedOf = (sale, returns) => sum(returns.filter((r) => r.saleId === sale.id && r.refund?.status !== 'failed').map((r) => r.totals.totalTtc));

/**
 * Points d'un ticket : gagnés (réduits au prorata du montant rendu, arrondi inférieur) et utilisés
 * (rendus au prorata du montant rendu, arrondi inférieur : un retour complet rend tous les points de
 * la remise fidélité). Le remboursement d'un retour exclut déjà la part de remise fidélité des articles
 * rendus (partialTtc) ; sans ces points rendus, le client perdrait la remise sur des articles rapportés.
 * La part de remise d'une ligne étant proportionnelle à son montant payé, le prorata du montant payé
 * rendu est celui de la remise rendue.
 * @returns {{ earned: number, used: number }}
 */
export function salePoints(sale, returns = []) {
  const l = sale.loyalty;
  if (!l) return { earned: 0, used: 0 };
  const total = sale.totals.totalTtc;
  const back = Math.min(total, refundedOf(sale, returns));
  const earned = total > 0 ? Math.floor((l.earned * (total - back)) / total) : 0;
  const used = (l.used || 0) - (total > 0 ? Math.floor(((l.used || 0) * back) / total) : 0);
  return { earned, used };
}

/** Solde de points d'une carte d'après les tickets (même mode : les tickets de test restent à part). */
export function loyaltyBalance(sales = [], returns = [], card, mode = 'live') {
  let points = 0;
  for (const s of sales) {
    if (s.mode !== mode || s.loyalty?.card !== card) continue;
    const p = salePoints(s, returns);
    points += p.earned - p.used;
  }
  return points;
}

/** Nombre de remises utilisables : limité par les points et par le montant du ticket. */
export function maxRewards(balance, rule, ticketTtc) {
  if (!rule.enabled || balance < rule.rewardPoints) return 0;
  return Math.max(0, Math.min(Math.floor(balance / rule.rewardPoints), Math.floor(ticketTtc / rule.rewardCents)));
}

/**
 * Répartit une remise (centimes) sur les lignes au prorata de leur montant hors remise fidélité :
 * part d'une ligne = arrondi(D × cumul jusqu'à elle / total) − arrondi(D × cumul avant elle / total),
 * ce qui donne exactement D au total sans dépasser le montant d'aucune ligne. Calcul refait par la base.
 * @returns nouvelles lignes (loyaltyCents posé, ou retiré si la remise est nulle)
 */
export function applyLoyaltyDiscount(lines, discount) {
  const bases = lines.map((l) => lineTtc({ ...l, loyaltyCents: 0 }));
  const total = sum(bases);
  if (!Number.isSafeInteger(discount) || discount < 0 || discount > total) throw new LoyaltyError('Remise fidélité supérieure au montant du ticket.');
  let cum = 0;
  return lines.map((l, i) => {
    const before = cum;
    cum += bases[i];
    const share = discount ? divRound(discount * cum, total) - divRound(discount * before, total) : 0;
    const { loyaltyCents, ...rest } = l;
    return share ? { ...rest, loyaltyCents: share } : rest;
  });
}

/**
 * Fidélité d'un ticket au moment de la vente : contrôle des points disponibles et figement des points
 * gagnés (sur le montant payé, après remise) et utilisés.
 * @returns {{ card, clientId, rewards, used, earned, discount } | null}
 */
export function saleLoyalty({ card, clientId = null, rewards = 0 }, { rule, balance, lines, totalTtc }) {
  if (!card) return null;
  if (!rule.enabled) throw new LoyaltyError('La carte de fidélité n’est pas activée (Paramètres › Caisse).');
  if (!/^[0-9A-Z.-]{4,48}$/.test(card)) throw new LoyaltyError('Numéro de carte illisible.');
  if (!Number.isSafeInteger(rewards) || rewards < 0) throw new LoyaltyError('Nombre de remises illisible.');
  const used = rewards * rule.rewardPoints;
  if (used > balance) throw new LoyaltyError(`Points insuffisants : ${balance} disponible${balance > 1 ? 's' : ''}, ${used} nécessaires.`);
  const discount = sum(lines.map((l) => l.loyaltyCents || 0));
  if (discount !== rewards * rule.rewardCents) throw new LoyaltyError('Remise fidélité différente de la règle de la caisse.');
  const expected = applyLoyaltyDiscount(lines, discount);
  if (expected.some((l, i) => (l.loyaltyCents || 0) !== (lines[i].loyaltyCents || 0))) throw new LoyaltyError('Remise fidélité mal répartie sur les lignes.');
  return { card, clientId, rewards, used, earned: earnedPoints(totalTtc, rule), discount };
}
