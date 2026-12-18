/**
 * Workspace — règlements des factures et avoirs : saisie à la main (espèces, chèque, virement, carte,
 * autre), annulation par extourne, remise en banque rapprochée plus tard sans double comptage.
 * Méthodes installées sur Workspace.prototype (voir core/workspace.js).
 *
 * Écriture d'un règlement reçu (journal de trésorerie BQ, comme les règlements rapprochés) :
 *   débit du compte de trésorerie selon le mode, crédit du 411 du client (416 s'il est douteux).
 *  - Espèces → 530000 « Caisse » : l'argent est dans le tiroir ; une remise en banque solde 530 contre 512.
 *  - Chèque → 511200 « Chèques à encaisser » (PCG, subdivision de 511 « Valeurs à l'encaissement ») :
 *    le chèque attend sa remise ; la ligne de remise sur le relevé solde 5112 contre 512.
 *  - Virement, carte → 512 du compte bancaire choisi : l'argent est déjà (ou sera) sur ce compte ; la
 *    ligne du relevé est ensuite seulement associée à ce règlement (aucune nouvelle écriture).
 *  - Autre (plateforme de paiement, mandat…) → 467000 « Autres comptes débiteurs » : somme due par
 *    l'intermédiaire, soldée contre 512 quand il la verse.
 * Remboursement d'un avoir : sens inverse ; un chèque émis est enregistré directement en banque (512).
 *
 * Synchronisation : le règlement est une ligne de la table `settlements` (comme ceux rapprochés), son
 * mode et sa référence étant portés par la colonne `ref` (« manuel:cheque:n° 1234567 »). Une annulation
 * est un règlement négatif (« annulation:<écriture> ») ; rien n'est jamais modifié ni supprimé en base.
 */

import { MAX_AMOUNT_CENTS, TOO_HIGH } from '../money.js?v=8ce4c17';
import { creditsOf, originalOf } from '../receipts.js?v=8ce4c17';
import { isCommercial } from '../invoices.js?v=8ce4c17';
import { LIFECYCLE, currentStatus } from '../lifecycle.js?v=8ce4c17';

/** Modes de règlement proposés, avec leur compte de trésorerie (bank : 512 du compte bancaire choisi). */
export const PAYMENT_MODES = {
  especes: { label: 'Espèces', account: '530000' },
  cheque: { label: 'Chèque', account: '511200', refundBank: true },
  virement: { label: 'Virement', bank: true },
  carte: { label: 'Carte bancaire', bank: true },
  autre: { label: 'Autre', account: '467000' },
};

const MANUAL = 'manuel:';
const CANCEL = 'annulation:';

/** Référence enregistrée pour un règlement saisi : mode et référence libre (n° de chèque…). */
export function manualRef(mode, reference = '') {
  return `${MANUAL}${mode}:${String(reference).trim().slice(0, 80)}`;
}

/**
 * Lecture de la référence d'un règlement : { manual, mode, reference, cancelOf }. Un règlement
 * rapproché d'un relevé (référence = identifiant du mouvement) est un virement reçu en banque.
 */
export function parsePaymentRef(ref = '') {
  const s = String(ref);
  if (s.startsWith(CANCEL)) return { manual: true, mode: null, reference: '', cancelOf: s.slice(CANCEL.length) };
  if (s.startsWith(MANUAL)) {
    const rest = s.slice(MANUAL.length);
    const i = rest.indexOf(':');
    const mode = i < 0 ? rest : rest.slice(0, i);
    return { manual: true, mode: PAYMENT_MODES[mode] ? mode : 'autre', reference: i < 0 ? '' : rest.slice(i + 1), cancelOf: null };
  }
  return { manual: false, mode: 'virement', reference: s, cancelOf: null };
}

/** Libellé du mode d'un règlement (livre des recettes, fiche de la facture). */
export function paymentModeLabel(p) {
  const { mode, cancelOf } = parsePaymentRef(p.ref);
  return cancelOf ? 'Annulation' : PAYMENT_MODES[mode].label;
}

/** Règlements annulés et leurs annulations : ni encaissement, ni remboursement (saisie erronée). */
export function cancelledEntryIds(payments = []) {
  const ids = new Set();
  for (const p of payments) {
    const { cancelOf } = parsePaymentRef(p.ref);
    if (cancelOf) ids.add(cancelOf).add(p.entryId);
  }
  return ids;
}

const fr = (c) => (c / 100).toFixed(2).replace('.', ',');

export const paymentMethods = {
  /**
   * Après un règlement (rapproché ou saisi) d'une facture ou d'un avoir : TVA sur encaissements,
   * lettrage du groupe soldé et statut « encaissée ».
   */
  _afterSalePayment(inv, doc, date, { source, detail }) {
    if (inv.type === 'credit') {
      const original = originalOf(this.book.invoices, inv);
      if (original) {
        this._syncReceiptVat(original, date);
        this._letterGroupIfSettled(original, date);
      }
      return;
    }
    this._syncReceiptVat(inv, date);
    if (this.book.outstanding(inv) !== 0) return;
    if (creditsOf(this.book.invoices, inv).length) this._letterGroupIfSettled(inv, date);
    else if (this.ledger.entries.some((e) => e.id === inv.entryId))
      this._letterSettled({ entryId: inv.entryId, lineIndex: 0 }, this.book.payments[inv.id], date);
    // Facture d'un exercice précédent : sa ligne d'à-nouveau avec ses règlements, sinon (réglée en partie
    // l'an passé) tout le compte du client dès qu'il revient à zéro.
    else this._letterPriorYear(inv, doc, this.book.payments[inv.id] || [], date);
    const last = currentStatus(this.book.lifecycle[inv.id] || []);
    // Pas de statut automatique après un statut final (facture refusée puis payée : à traiter à la main).
    if (!last || !LIFECYCLE[last.status].final) this.book.recordStatus(inv.id, { status: 'encaissee', date, source, detail });
  },

  /**
   * Règlement saisi à la main sur une facture émise (reçu) ou un avoir (remboursé).
   * @param {{ date: string, amount: number, mode: string, reference?: string, bankAccountId?: string }} p
   * montant en centimes, positif ; au plus le reste dû (ou le reste à rembourser)
   */
  recordManualPayment(invoiceId, { date, amount, mode, reference = '', bankAccountId = 'default' }) {
    const inv = this.book.get(invoiceId);
    if (inv.status !== 'issued' || isCommercial(inv) || inv.saleId) throw new Error('Seule une facture ou un avoir émis reçoit un règlement.');
    const m = PAYMENT_MODES[mode];
    if (!m) throw new Error('Choisissez le mode de règlement.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Indiquez la date du règlement.');
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Indiquez un montant supérieur à 0.');
    if (amount > MAX_AMOUNT_CENTS) throw new Error(TOO_HIGH);
    const refund = inv.type === 'credit';
    const doc = this.openDocs().find((d) => d.id === inv.id && d.kind === (refund ? 'credit' : 'invoice'));
    if (!doc) throw new Error(refund ? 'Cet avoir n’a plus rien à rembourser.' : 'Cette facture est déjà entièrement réglée.');
    if (amount > doc.outstanding)
      throw new Error(`Le montant dépasse ${refund ? 'le reste à rembourser' : 'le reste dû'} (${fr(doc.outstanding)} €) : un trop-perçu se règle à part.`);
    const bank = this.bankAccounts.find((a) => a.id === bankAccountId) || this.bankAccounts[0];
    const treasury = m.bank || (refund && m.refundBank) ? bank.glAccount : m.account;
    const label = `${refund ? 'Remboursement' : 'Règlement'} ${inv.number} ${inv.client.name} (${m.label.toLowerCase()})`;
    const lines = [
      { account: treasury, label, debit: refund ? 0 : amount, credit: refund ? amount : 0 },
      {
        account: doc.thirdPartyAccount,
        aux: doc.aux,
        auxLabel: doc.partyName,
        label: `Règlement ${inv.number}`,
        debit: refund ? amount : 0,
        credit: refund ? 0 : amount,
      },
    ];
    const pieceRef = String(reference).trim().slice(0, 40) || inv.number;
    const entry = this.ledger.addDraft({ journal: 'BQ', date, label, pieceRef, pieceDate: date, source: { kind: 'manual-payment', id: inv.id, mode }, lines });
    // Saisi après la déclaration de TVA de son mois : la TVA sur encaissement passe dans la première
    // période non déclarée (même règle qu'un règlement rapproché).
    const undeclared = this._firstUndeclaredDay();
    const vatDate = undeclared && date < undeclared ? { vatDate: undeclared } : {};
    const payment = { amount: refund ? -amount : amount, date, ref: manualRef(mode, reference), entryId: entry.id, lineIndex: 1, ...vatDate };
    this.book.recordPayment(inv.id, payment);
    this._afterSalePayment(inv, doc, date, { source: 'manuel', detail: `${m.label}${reference ? ` ${reference}` : ''}` });
    return payment;
  },

  /** Règlements saisis à la main encore annulables : ni annulés, ni déjà rapprochés d'un relevé. */
  canCancelPayment(invoiceId, entryId) {
    const list = this.book.payments[invoiceId] || [];
    const p = list.find((x) => x.entryId === entryId);
    if (!p || !parsePaymentRef(p.ref).manual || parsePaymentRef(p.ref).cancelOf) return false;
    if (cancelledEntryIds(list).has(entryId)) return false;
    const entry = this.ledger.entries.find((e) => e.id === entryId);
    if (!entry || (entry.lines[0].letter && !entry.lines[0].account.startsWith('512'))) return false;
    return !this.transactions.some((t) => t.entryId === entryId);
  },

  /**
   * Annule un règlement saisi par erreur : écriture d'extourne (sens inverse, à la date choisie),
   * règlement négatif du même montant, lettrage des deux lignes entre elles ; le reste dû revient.
   */
  cancelManualPayment(invoiceId, entryId, { date }) {
    const inv = this.book.get(invoiceId);
    const p = (this.book.payments[invoiceId] || []).find((x) => x.entryId === entryId);
    if (!p || !this.canCancelPayment(invoiceId, entryId))
      throw new Error('Ce règlement ne peut pas être annulé ici (déjà annulé, rapproché d’un relevé bancaire ou enregistré par la banque).');
    const original = this.ledger.entries.find((e) => e.id === entryId);
    // Groupe déjà lettré (facture soldée) : délettré, il sera relettré au prochain règlement complet.
    const code = original.lines[p.lineIndex].letter;
    if (code) this.ledger.unletter(code);
    const label = `Annulation ${original.label}`;
    const reversal = this.ledger.addDraft({
      journal: 'BQ',
      date,
      label,
      pieceRef: original.pieceRef,
      pieceDate: date,
      source: { kind: 'manual-payment-cancel', id: invoiceId, of: entryId },
      lines: original.lines.map((l) => ({ ...l, label: `Annulation ${l.label}`, debit: l.credit, credit: l.debit })),
    });
    const undeclared = this._firstUndeclaredDay();
    const vatDate = undeclared && date < undeclared ? { vatDate: undeclared } : {};
    this.book.recordPayment(invoiceId, { amount: -p.amount, date, ref: `${CANCEL}${entryId}`, entryId: reversal.id, lineIndex: p.lineIndex, ...vatDate });
    for (const i of [0, p.lineIndex])
      this.ledger.letter(
        [
          { entryId, lineIndex: i },
          { entryId: reversal.id, lineIndex: i },
        ],
        date,
      );
    const target = inv.type === 'credit' ? originalOf(this.book.invoices, inv) : inv;
    if (target) {
      this._syncReceiptVat(target, date);
      this._letterGroupIfSettled(target, date);
    }
    return reversal;
  },

  /**
   * Règlements saisis à la main pas encore retrouvés sur un relevé, proposés au rapprochement :
   * espèces, chèques et « autre » (compte d'attente non lettré), virements et cartes déjà en 512 (aucun
   * mouvement bancaire associé). Encaissement : « payment-in » ; remboursement : « payment-out ».
   */
  _manualPaymentDocs() {
    const docs = [];
    for (const inv of this.book.invoices) {
      const list = this.book.payments[inv.id];
      if (!list?.length || inv.status !== 'issued') continue;
      const cancelled = cancelledEntryIds(list);
      for (const p of list) {
        const { manual, mode, reference, cancelOf } = parsePaymentRef(p.ref);
        if (!manual || cancelOf || cancelled.has(p.entryId)) continue;
        const entry = this.ledger.entries.find((e) => e.id === p.entryId);
        const line = entry?.lines[0];
        if (!line) continue;
        const inBank = line.account.startsWith('512');
        if (inBank ? this.transactions.some((t) => t.entryId === p.entryId) : line.letter) continue;
        docs.push({
          id: p.entryId,
          kind: p.amount > 0 ? 'payment-in' : 'payment-out',
          number: `${PAYMENT_MODES[mode].label.toLowerCase()} ${inv.number}${reference ? ` (${reference})` : ''}`,
          partyName: inv.client.name,
          date: p.date,
          dueDate: p.date,
          outstanding: Math.abs(p.amount),
          thirdPartyAccount: line.account,
          aux: '',
          invoiceId: inv.id,
          inBank,
        });
      }
    }
    return docs;
  },

  /** Remise en banque d'un règlement saisi (chèque, espèces, autre) : lettrage du compte d'attente. */
  _depositManualPayment(doc, amount, ref, date) {
    if (amount !== doc.outstanding) throw new Error(`Le règlement saisi (${doc.number}) se rapproche pour son montant exact (${fr(doc.outstanding)} €).`);
    this.ledger.letter([{ entryId: doc.id, lineIndex: 0 }, ref], date);
  },

  /**
   * Mouvement bancaire d'un virement ou d'une carte déjà saisi en 512 : simplement associé au
   * règlement (aucune écriture, le paiement est déjà compté).
   */
  _confirmBankPayment(txId, allocations) {
    const tx = this._openTx(txId);
    const [{ doc }] = allocations;
    if (allocations.length !== 1) throw new Error('Un règlement déjà saisi en banque s’associe seul à son mouvement bancaire.');
    if (Math.abs(tx.amount) !== doc.outstanding || tx.amount > 0 !== (doc.kind === 'payment-in'))
      throw new Error(`Le mouvement bancaire doit avoir le montant exact du règlement saisi (${fr(doc.outstanding)} €).`);
    const line = this.ledger.entries.find((e) => e.id === doc.id).lines[0];
    if (line.account !== this.bankGlOf(tx)) throw new Error('Ce règlement a été saisi sur un autre compte bancaire que celui de ce mouvement.');
    tx.status = 'matched';
    tx.entryId = doc.id;
    return this.ledger.entries.find((e) => e.id === doc.id);
  },
};
