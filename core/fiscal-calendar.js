/**
 * Honoraires versés à déclarer (DAS2) et date limite de la déclaration de résultats. Les échéances
 * elles-mêmes (IS, liasse, DAS2, CFE, comptes annuels, déclaration de revenus…) sont produites par
 * l'échéancier : règles dans core/obligations/regles.js, calcul dans core/obligations/moteur.js,
 * planning de l'entreprise dans core/obligations/planning.js.
 */

import { sum } from './money.js?v=8ce4c17';
import { categoryById } from './pcg.js?v=8ce4c17';
import { dateLimite } from './obligations/moteur.js?v=8ce4c17';

/** Seuil de déclaration des honoraires, commissions et droits d'auteur versés (DAS2) : 1 200 € TTC par an et par bénéficiaire. */
export const DAS2_THRESHOLD = 120000;
/** Catégories de dépenses concernées par la DAS2 (comptes 6226, 6222, 6516). */
const DAS2_ACCOUNTS = ['622600', '622200', '651600'];

/**
 * Date limite de la déclaration de résultats (liasse) d'un exercice clos le `end` : vers le 20 mai pour
 * un exercice civil, sinon 3 mois après la clôture plus 15 jours (règle « liasse » de l'échéancier,
 * reportée au jour ouvré suivant).
 */
export function resultsDeadline(end) {
  return dateLimite('liasse', { debut: '', fin: end });
}

/** Bénéficiaires d'honoraires à déclarer (DAS2) sur l'exercice : total TTC versé au-delà du seuil. */
export function das2Beneficiaries(purchases, { start, end }) {
  const totals = new Map();
  for (const p of purchases) {
    if (p.date < start || p.date > end) continue;
    const concerned = p.lines.filter((l) => DAS2_ACCOUNTS.includes(categoryById(l.categoryId)?.account));
    if (!concerned.length) continue;
    const ttc = sum(concerned.map((l) => l.ht + (Number.isSafeInteger(l.vat) ? l.vat : 0))) * (p.type === 'credit' ? -1 : 1);
    const key = p.supplier.name.trim();
    totals.set(key, (totals.get(key) || 0) + ttc);
  }
  return [...totals]
    .filter(([, total]) => total > DAS2_THRESHOLD)
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);
}
