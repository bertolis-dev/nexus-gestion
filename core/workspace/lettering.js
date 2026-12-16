/**
 * Workspace — lettrage des pièces soldées : groupe facture + avoirs + règlements, pièce et ses
 * règlements, factures d'un exercice précédent (à-nouveaux).
 * Méthodes installées sur Workspace.prototype (voir core/workspace.js).
 */

import { sum } from '../money.js?v=c32d147';
import { creditsOf, groupBalance } from '../receipts.js?v=c32d147';

const tryLetter = (ledger, refs, date) => {
  try {
    ledger.letter(refs, date);
    return true;
  } catch {
    return false; // solde non nul, ligne verrouillée… : à lettrer à la main
  }
};

export const letteringMethods = {
  /** Groupe soldé (facture + avoirs + règlements) : lettrage de toutes ses lignes client. */
  _letterGroupIfSettled(inv, date) {
    if (groupBalance(this.book.invoices, this.book.payments, inv) !== 0) return;
    const docs = [inv, ...creditsOf(this.book.invoices, inv)];
    const refs = this._openRefs([
      ...docs.map((d) => ({ entryId: d.entryId, lineIndex: 0 })),
      ...docs.flatMap((d) => (this.book.payments[d.id] || []).map((p) => ({ entryId: p.entryId, lineIndex: p.lineIndex }))),
    ]);
    // Solde non nul dans l'exercice (pièce d'un exercice précédent, écart absorbé) : lettrage manuel.
    if (refs.length >= 2) tryLetter(this.ledger, refs, date);
  },

  /**
   * Pièce soldée : sa ligne de tiers et celles de ses règlements. Les lignes déjà lettrées (règlement
   * saisi puis annulé, lettré avec son extourne) sont laissées de côté.
   */
  _letterSettled(docRef, payments, date) {
    const refs = this._openRefs([docRef, ...payments.map((p) => ({ entryId: p.entryId, lineIndex: p.lineIndex }))]);
    // Solde non nul (écart absorbé ailleurs, trop-perçu) : la pièce reste à lettrer manuellement.
    if (refs.length >= 2) tryLetter(this.ledger, refs, date);
  },

  /** Références dont l'écriture est dans l'exercice et la ligne pas encore lettrée. */
  _openRefs(refs) {
    return refs.filter((r) => {
      const e = this.ledger.entries.find((x) => x.id === r.entryId);
      return e && e.lines[r.lineIndex] && !e.lines[r.lineIndex].letter;
    });
  },

  /** Facture d'un exercice précédent soldée : lettrage de sa ligne d'à-nouveau, ou du compte du client. */
  _letterPriorYear(inv, doc, payments, date) {
    const account = doc.thirdPartyAccount;
    const aux = this.invoiceAux(inv);
    const opening = this.ledger.entries.filter((x) => x.source?.kind === 'opening');
    for (const e of opening) {
      const lineIndex = e.lines.findIndex((l) => l.account === account && l.aux === aux && !l.letter && l.label.includes(inv.number));
      if (lineIndex < 0) continue;
      const inLedger = payments.filter((p) => this.ledger.entries.some((x) => x.id === p.entryId)).map((p) => ({ entryId: p.entryId, lineIndex: p.lineIndex }));
      if (tryLetter(this.ledger, [{ entryId: e.id, lineIndex }, ...inLedger], date)) return;
    }
    // Réglée en partie l'an passé (règlement repris en à-nouveau) : tout le compte, s'il est revenu à zéro.
    const refs = [];
    for (const e of this.ledger.entries)
      e.lines.forEach((l, lineIndex) => {
        if (l.account === account && l.aux === aux && !l.letter) refs.push({ entryId: e.id, lineIndex, amount: l.debit - l.credit });
      });
    if (refs.length >= 2 && !sum(refs.map((r) => r.amount)))
      tryLetter(
        this.ledger,
        refs.map(({ entryId, lineIndex }) => ({ entryId, lineIndex })),
        date,
      );
  },
};
