/**
 * Workspace — encaissements du micro-entrepreneur (livre des recettes, URSSAF, seuils) : règlements des
 * factures (rapprochés ou saisis à la main, avec leur vrai mode) et ventes de caisse, retours déduits.
 * Méthodes reprises par microMethods (core/workspace/micro.js).
 */

import { divRound, sum } from '../money.js?v=ea23db2';
import { lineHt } from '../invoices.js?v=ea23db2';
import { htByNature } from '../pos/sale.js?v=ea23db2';
import { categoryById } from '../pcg.js?v=ea23db2';
import { cancelledEntryIds, paymentModeLabel } from './payments.js?v=ea23db2';

/** Libellés des modes de règlement de la caisse. */
export const POS_METHOD_LABELS = { cash: 'Espèces', card: 'Carte bancaire', cheque: 'Chèque', voucher: 'Titre-restaurant' };

const categoryLabel = (id) => {
  try {
    return categoryById(id).label;
  } catch {
    return ''; // catégorie retirée depuis : la ligne reste, sans libellé
  }
};

const methodsOf = (payments) => [...new Set(payments.map((p) => POS_METHOD_LABELS[p.method] || 'Autre'))].join(' + ');

export const microReceiptMethods = {
  /**
   * Encaissements (base du chiffre d'affaires à déclarer en micro-entreprise) : une ligne par
   * encaissement et par nature { date, invoiceNumber, clientName, amount, method, activity, nature, source }.
   * Hors taxes si l'entreprise facture la TVA ; ventes (biens) et prestations (services) séparées pour une
   * activité mixte ; remboursements d'avoirs et retours de caisse en négatif. Un règlement saisi par
   * erreur puis annulé ne compte pas. Ventes de caisse réelles seulement (jamais le mode test) ; la
   * facture établie sur un ticket n'est pas recomptée (le ticket porte l'encaissement).
   */
  microReceipts() {
    const franchise = this.company.vatRegime === 'franchise';
    const servicesActivity = this.company.microActivity === 'bnc' ? 'bnc' : 'bic-services';
    const out = [];
    const push = (base, goods, services) => {
      if (goods) out.push({ ...base, amount: goods, activity: 'bic-vente', nature: 'biens' });
      if (services) out.push({ ...base, amount: services, activity: servicesActivity, nature: 'services' });
    };
    for (const inv of this.book.invoices) {
      const payments = this.book.payments[inv.id] || [];
      if (!payments.length) continue;
      const cancelled = cancelledEntryIds(payments);
      const goodsHt = sum(inv.lines.filter((l) => l.nature !== 'services').map(lineHt));
      const totalHt = sum(inv.lines.map(lineHt));
      for (const p of payments) {
        if (cancelled.has(p.entryId)) continue;
        const amount = franchise || !inv.totals.totalTtc ? p.amount : divRound(p.amount * inv.totals.totalHt, inv.totals.totalTtc);
        const goods = totalHt ? divRound(amount * goodsHt, totalHt) : 0;
        push({ date: p.date, invoiceNumber: inv.number, clientName: inv.client.name, method: paymentModeLabel(p), source: 'invoice' }, goods, amount - goods);
      }
    }
    const pos = this.pos || { sales: [], returns: [] };
    const invoiceOf = (sale) => (sale.invoiceId ? this.book.invoices.find((i) => i.id === sale.invoiceId && i.status === 'issued') : null);
    for (const s of pos.sales) {
      if (s.mode !== 'live') continue;
      const inv = invoiceOf(s);
      const ht = htByNature(s.lines, s.totals);
      push(
        {
          date: s.date,
          invoiceNumber: inv ? `${s.number} (facture ${inv.number})` : s.number,
          clientName: inv ? inv.client.name : 'Vente de caisse',
          method: methodsOf(s.payments),
          source: 'pos',
        },
        ht.biens,
        ht.services,
      );
    }
    for (const r of pos.returns) {
      if (r.mode !== 'live' || r.refund?.status !== 'done' || !r.totals.totalTtc) continue;
      const ht = htByNature(r.lines, r.totals);
      push(
        {
          date: r.date,
          invoiceNumber: `${r.number} (retour ${r.saleNumber})`,
          clientName: 'Retour en caisse',
          method: POS_METHOD_LABELS[r.refund.method],
          source: 'pos',
        },
        -ht.biens,
        -ht.services,
      );
    }
    return out;
  },

  /**
   * Registre des achats (micro-entreprise de vente ou d'hébergement, CGI art. 50-0) : une ligne par
   * facture d'achat { date, number, supplierName, label, amount, paid } — TTC en franchise de TVA, HT
   * sinon ; un avoir fournisseur en négatif.
   */
  microPurchases() {
    const franchise = this.company.vatRegime === 'franchise';
    return this.purchases.map((p) => {
      const sign = p.type === 'credit' ? -1 : 1;
      const ht = sum(p.lines.map((l) => l.ht));
      const labels = [...new Set(p.lines.map((l) => categoryLabel(l.categoryId)).filter(Boolean))].join(', ');
      return {
        date: p.date,
        number: p.number || '',
        supplierName: p.supplier.name,
        label: labels,
        amount: sign * (franchise ? p.totalTtc : ht),
        paid: p.paid >= p.totalTtc,
      };
    });
  },
};
