/**
 * Alertes quotidiennes par e-mail au dirigeant : réglages (company.alerts), prochaines échéances
 * enregistrées pour le serveur (company.alertDeadlines) et aperçu du récapitulatif.
 *
 * L'envoi est fait par la base chaque matin (migration 0040, courriel.alertes_quotidiennes), avec le même
 * mécanisme que les relances automatiques. Solde bancaire, factures en retard et stock y sont recalculés
 * à partir des tables. Les échéances fiscales et sociales, elles, ne sont calculées que par l'échéancier
 * de l'application (core/obligations : TVA, URSSAF, IS et acomptes, CFE, DSN…, avec les statuts saisis) :
 * plutôt que de recoder ces règles en SQL (deux calculs qui finiraient par diverger), l'application
 * enregistre dans les réglages les échéances non réglées des 120 prochains jours, à chaque ouverture de
 * l'entreprise et à chaque enregistrement des réglages d'alerte. Option désactivée par défaut (case
 * « Échéances de l'échéancier » des réglages d'alerte), comme dans la base.
 * Limite assumée : sans ouverture de l'application pendant 4 mois, plus aucune échéance n'est signalée ;
 * une déclaration faite ailleurs que dans Nexus n'est retirée qu'à l'ouverture suivante.
 *
 * Mêmes sections et mêmes phrases que courriel.message_alertes (aperçu identique à l'e-mail).
 */

import { nonReglees, planning } from './obligations/planning.js?v=6eebe11';
import { parseEuros } from './money.js?v=6eebe11';

export class AlertError extends Error {}

export const ALERT_DEFAULTS = {
  enabled: false,
  email: '',
  bank: true,
  bankThreshold: 100000,
  deadlines: false,
  late: true,
  lateDays: 30,
  lateMin: 0,
  stock: true,
};

/** Réglages d'alerte de l'entreprise, complétés par les valeurs par défaut. */
export const alertSettings = (company) => ({ ...ALERT_DEFAULTS, ...(company?.alerts || {}) });

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;
const euros = (text, label) => {
  const v = String(text ?? '').trim();
  if (!v) return 0;
  try {
    return parseEuros(v);
  } catch {
    throw new AlertError(`${label} : montant illisible (exemple : 2 000 ou 1500,50).`);
  }
};

/**
 * Réglages à enregistrer depuis le formulaire (cases cochées : présentes dans `checked`).
 * @param {Record<string, string>} f valeurs du formulaire
 * @param {Set<string>} checked cases cochées
 */
export function parseAlertForm(f, checked) {
  const email = String(f.email || '').trim();
  if (email && (!EMAIL.test(email) || email.length > 200))
    throw new AlertError('Adresse e-mail des alertes invalide (laissez vide pour celle de votre compte).');
  const lateDays = Number(String(f.lateDays ?? '').trim() || 30);
  if (!Number.isInteger(lateDays) || lateDays < 1 || lateDays > 365) throw new AlertError('Retard des factures : un nombre de jours entre 1 et 365.');
  const bankThreshold = euros(f.bankThreshold, 'Seuil du solde bancaire');
  const lateMin = euros(f.lateMin, 'Montant minimal des factures en retard');
  if (lateMin < 0) throw new AlertError('Montant minimal des factures en retard : un montant positif.');
  return {
    enabled: checked.has('enabled'),
    email,
    bank: checked.has('bank'),
    bankThreshold,
    deadlines: checked.has('deadlines'),
    late: checked.has('late'),
    lateDays,
    lateMin,
    stock: checked.has('stock'),
  };
}

const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const frDate = (iso) => iso.split('-').reverse().join('/');
const LINK = /(https?:\/\/|www\.)|[a-z0-9-]{2,}\s*\.\s*(fr|com|net|org|eu|io|gouv)\b/i;

/**
 * Échéances non réglées des `days` prochains jours, tirées de l'échéancier (TVA, URSSAF, IS, CFE, liasse,
 * comptes, DSN…), à enregistrer pour le serveur : 60 au plus, libellés courts sans lien (contrôlés aussi
 * par la base). Une échéance marquée payée (ou déclarée, sans paiement) n'est plus signalée.
 */
export function upcomingDeadlines(ws, today, days = 120) {
  const until = addDays(today, days);
  const all = nonReglees(planning(ws, today, { jours: days, recul: 0 })).map((e) => ({ date: e.date, label: e.titre }));
  const seen = new Set();
  const items = all
    .filter((e) => e.date >= today && e.date <= until && !LINK.test(e.label))
    .map((e) => ({ date: e.date, label: e.label.slice(0, 200) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label))
    .filter((e) => !seen.has(`${e.date}|${e.label}`) && seen.add(`${e.date}|${e.label}`))
    .slice(0, 60);
  return { computedAt: today, items };
}

/** Montant comme la base (courriel.montant) : « 1 234,56 € ». */
export function montant(cents) {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${String(abs % 100).padStart(2, '0')} €`;
}
const qty = (q) => String(Math.round(q * 1000) / 1000).replace('.', ',');

/**
 * Points à signaler aujourd'hui (même calcul que courriel.alertes_du_jour) : [{ key, section, text }].
 * `deadlines` : échéances enregistrées (par défaut celles des réglages).
 */
export function alertItems(ws, settings, today, { deadlines = ws.company.alertDeadlines?.items || [] } = {}) {
  const a = { ...ALERT_DEFAULTS, ...settings };
  const out = [];
  if (a.bank) {
    const lines = ws.ledger.lines().filter((l) => l.account.startsWith('512'));
    const balance = lines.reduce((t, l) => t + l.debit - l.credit, 0);
    if (lines.length && balance < a.bankThreshold)
      out.push({
        key: 'solde',
        section: 'solde',
        text: `Solde des comptes bancaires : ${montant(balance)}, sous votre seuil de ${montant(a.bankThreshold)}.`,
      });
  }
  if (a.deadlines) {
    const until = addDays(today, 7);
    for (const d of [...deadlines]
      .filter((x) => x.date >= today && x.date <= until)
      .sort((x, y) => x.date.localeCompare(y.date) || x.label.localeCompare(y.label)))
      out.push({ key: `echeance:${d.date}:${d.label}`, section: 'echeance', text: `${frDate(d.date)} : ${d.label.slice(0, 200)}` });
  }
  if (a.late) {
    const limit = addDays(today, -a.lateDays);
    const min = Math.max(a.lateMin, 1);
    const events = ws.book.lifecycle || {};
    const late = ws.book.invoices
      .filter((i) => i.status === 'issued' && ['invoice', 'deposit'].includes(i.type) && i.dueDate < limit)
      .filter((i) => !(events[i.id] || []).some((e) => ['refusee', 'rejetee', 'encaissee'].includes(e.status)))
      .map((i) => ({ i, due: ws.book.outstanding(i) }))
      .filter((x) => x.due >= min)
      .sort((x, y) => x.i.dueDate.localeCompare(y.i.dueDate) || String(x.i.number).localeCompare(String(y.i.number)))
      .slice(0, 20);
    for (const { i, due } of late) {
      const days = Math.round((Date.parse(today) - Date.parse(i.dueDate)) / 86400000);
      out.push({
        key: `facture:${i.id}`,
        section: 'facture',
        text: `${i.number} — ${i.client?.name || 'client'} : ${montant(due)} restant dû, échue depuis ${days} jours (${frDate(i.dueDate)}).`,
      });
    }
  }
  if (a.stock)
    for (const s of ws
      .stockLevels()
      .filter((x) => x.item.stockAlert != null && x.item.stockAlert !== '' && x.level <= Number(x.item.stockAlert))
      .sort((x, y) => x.item.label.localeCompare(y.item.label)))
      out.push({
        key: `stock:${s.item.id}`,
        section: 'stock',
        text: `${s.item.label.slice(0, 120)} : ${qty(s.level)} en stock (seuil d'alerte ${qty(Number(s.item.stockAlert))}).`,
      });
  return out;
}

const TITLES = { solde: 'Solde bancaire', echeance: 'Échéances dans les 7 jours', facture: 'Factures clients en retard', stock: 'Stock bas' };

/** Objet et texte du récapitulatif (même texte que courriel.message_alertes). */
export function alertMessage(company, items, today) {
  const name = company || 'votre entreprise';
  let body = `Bonjour,\n\nVoici les points d'attention de ${name} ce matin :`;
  for (const k of Object.keys(TITLES)) {
    const mine = items.filter((i) => i.section === k);
    if (mine.length) body += `\n\n${TITLES[k]}\n${mine.map((i) => `- ${i.text}`).join('\n')}`;
  }
  body +=
    '\n\nCes alertes vous sont envoyées au plus une fois par jour, sans répéter un point déjà signalé. Pour ne plus les recevoir : Nexus Gestion › Paramètres › Alertes par e-mail.\n\nNexus Gestion';
  return { subject: `Alertes du ${frDate(today)} : ${name}`.slice(0, 200), body };
}
