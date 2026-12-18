/**
 * Mode « dépôt » : l'entreprise transmet ses factures par la plateforme agréée gratuite de son choix
 * (celle de sa banque ou de son logiciel), en y déposant les PDF Factur-X exportés par Nexus ; les
 * factures déposées sont marquées « Déposée » (cycle de vie, voir lifecycle.js).
 */

import { isCommercial } from './invoices.js?v=8ce4c17';

export const PLATFORMS = {
  qonto: 'Qonto',
  shine: 'Shine',
  pennylane: 'Pennylane',
  tiime: 'Tiime',
  autre: 'Autre plateforme agréée',
};

/**
 * Vente concernée par la facturation électronique (dépôt sur la plateforme agréée) : facture à un client
 * professionnel établi en France. Les ventes aux particuliers (B2C) et à l'étranger (export, clients
 * européens) ne passent pas par la plateforme : elles relèveront de l'e-reporting (transmission des
 * montants, pas de la facture).
 */
export function isEInvoicingSale(inv) {
  const c = inv?.client || {};
  return c.type !== 'B2C' && String(c.country || 'FR').toUpperCase() === 'FR';
}

/** Phrase courte affichée sur les ventes hors facturation électronique. */
export const EREPORTING_NOTE =
  'Vente à un particulier ou à l’étranger : pas de dépôt sur la plateforme agréée ; elle relèvera de l’e-reporting (transmission des montants seulement).';

/**
 * Factures émises (factures, avoirs, acomptes) à des clients professionnels français, pas encore
 * déposées, dans l'ordre de numérotation.
 */
export function depositCandidates(book) {
  return book.invoices
    .filter((i) => i.status === 'issued' && !isCommercial(i) && isEInvoicingSale(i) && !(book.lifecycle[i.id] || []).some((e) => e.status === 'deposee'))
    .sort((a, b) => (a.number || '').localeCompare(b.number || ''));
}

/** Méthodes installées sur Workspace.prototype (voir core/workspace.js). */
export const depositMethods = {
  /** Marque des factures comme déposées sur la plateforme agréée. */
  markDeposited(ids, { date, platform }) {
    const label = PLATFORMS[platform] || PLATFORMS.autre;
    for (const id of ids) {
      const inv = this.book.get(id);
      if (inv.status !== 'issued' || isCommercial(inv)) throw new Error('Seule une facture émise se dépose.');
      if (!isEInvoicingSale(inv)) throw new Error('Seules les factures à des clients professionnels français se déposent sur la plateforme agréée.');
      const events = (this.book.lifecycle[id] ||= []);
      if (events.some((e) => e.status === 'deposee')) continue;
      // Toujours ajouté en fin de liste, même après un statut final (voir currentStatus) : une insertion
      // au milieu décalerait les positions déjà enregistrées en base et le dépôt s'y perdrait.
      events.push({ status: 'deposee', date, source: 'depot', detail: `Déposée sur ${label}` });
    }
  },
};
