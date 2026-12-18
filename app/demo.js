/**
 * Entreprise de démonstration.
 */

import { parseBankCsv } from '../core/bank.js?v=8ce4c17';
import { Workspace } from '../core/workspace.js?v=8ce4c17';
import { createDeliveryFromOrder } from '../core/orders.js?v=8ce4c17';
import { vatNumberFromSiren } from '../core/company.js?v=8ce4c17';
import { render } from './render.js?v=8ce4c17';
import { frDate, setWs, today, ui, ws } from './state.js?v=8ce4c17';
import { save, toast } from './store.js?v=8ce4c17';
import { resetDemoQueue } from './caisse-offline.js?v=8ce4c17';
import { CGV_TEMPLATE } from '../core/quote-terms.js?v=8ce4c17';
import { markQuote, recordQuoteSent } from '../core/quote-status.js?v=8ce4c17';

// ------------------------------------------------------------------ démonstration

export function seedDemo() {
  ui.demo = true;
  resetDemoQueue();
  const year = Number(today().slice(0, 4));
  const d = (m, day) => `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const cm = Number(today().slice(5, 7));
  const back = (months, day) => new Date(Date.UTC(year, cm - 1 - months, day)).toISOString().slice(0, 10);
  setWs(
    new Workspace({
      company: {
        name: 'Atelier Durand EURL',
        siren: '732829320',
        address: '12 rue des Lilas, 69003 Lyon',
        street: '12 rue des Lilas',
        postalCode: '69003',
        city: 'Lyon',
        legalForm: 'EURL',
        registration: 'RCS Lyon',
        registrationKind: 'rcs',
        registrationPlace: 'Lyon',
        // Conditions de vente : CGV (modèle) jointes aux devis, devis gratuit, acompte de 30 %.
        salesTerms: { cgv: CGV_TEMPLATE, attachQuotes: true, attachInvoices: false, quoteFee: 'free', depositPct: 30, paymentTerms: '' },
        capital: '1 000 €',
        vatRegime: 'reel-normal',
        vatNumber: vatNumberFromSiren('732829320'),
        vatOnDebits: false,
        taxRegime: 'is-reel',
        defaultNature: 'services',
        fiscalYear: { start: d(1, 1), end: d(12, 31) },
        paymentTermsDays: 30,
        iban: 'FR76 3000 6000 0112 3456 7890 189',
        // Entreprise de démonstration cliente de Nexus RH : import et réglage des salaires affichés.
        nexusRh: true,
        // Caisse : quelques articles avec code-barres (dont un code commençant par des zéros), module affiché,
        // carte de fidélité proposée (1 point par euro, 5 € de remise pour 100 points).
        posEnabled: true,
        posLoyalty: { enabled: true, pointsPerEuro: 1, rewardPoints: 100, rewardCents: 500 },
        catalog: [
          {
            id: 'cat-demo-1',
            label: 'Carnet de notes A5',
            unitPrice: 750,
            priceTtc: 900,
            vatRateBp: 2000,
            nature: 'biens',
            barcode: '0012345678905',
            favorite: true,
            category: 'Papeterie',
            tracked: true,
            stockInitial: 40,
            stockAlert: 5,
          },
          {
            id: 'cat-demo-2',
            label: 'Stylo plume',
            unitPrice: 1042,
            priceTtc: 1250,
            vatRateBp: 2000,
            nature: 'biens',
            barcode: '3760012345670',
            favorite: true,
            category: 'Papeterie',
            tracked: true,
            stockInitial: 25,
            stockAlert: 3,
          },
          {
            id: 'cat-demo-3',
            label: 'Guide de la création d’entreprise',
            unitPrice: 1896,
            vatRateBp: 550,
            nature: 'biens',
            barcode: '9782070612758',
            favorite: true,
            category: 'Librairie',
            tracked: true,
            stockInitial: 12,
          },
          { id: 'cat-demo-4', label: 'Atelier conseil (1 h)', unitPrice: 6000, vatRateBp: 2000, nature: 'services', favorite: true, category: 'Services' },
          // Articles de boutique (écran Caisse) : un onglet par catégorie.
          { id: 'cat-demo-5', label: 'Agenda 2027', unitPrice: 1375, priceTtc: 1650, vatRateBp: 2000, nature: 'biens', category: 'Papeterie' },
          { id: 'cat-demo-6', label: 'Café en grains 250 g', unitPrice: 701, priceTtc: 740, vatRateBp: 550, nature: 'biens', category: 'Épicerie' },
          { id: 'cat-demo-7', label: 'Thé vert bio 100 g', unitPrice: 777, priceTtc: 820, vatRateBp: 550, nature: 'biens', category: 'Épicerie' },
          { id: 'cat-demo-8', label: 'Bougie parfumée', unitPrice: 1575, priceTtc: 1890, vatRateBp: 2000, nature: 'biens', category: 'Maison' },
          { id: 'cat-demo-9', label: 'Mug céramique', unitPrice: 917, priceTtc: 1100, vatRateBp: 2000, nature: 'biens', category: 'Maison' },
          { id: 'cat-demo-10', label: 'Tote bag en coton', unitPrice: 1250, priceTtc: 1500, vatRateBp: 2000, nature: 'biens', category: 'Maison' },
          { id: 'cat-demo-11', label: 'Savon artisanal', unitPrice: 575, priceTtc: 690, vatRateBp: 2000, nature: 'biens', category: 'Maison' },
        ],
      },
    }),
  );
  // Martin SAS a une carte de fidélité de la caisse (EAN-13 interne en 29).
  const martin = ws.saveClient({
    name: 'Martin SAS',
    siren: '552100554',
    address: '1 place Bellecour, 69002 Lyon',
    email: 'compta@martin.example',
    loyaltyCard: '2900000000018',
  });
  const bio = ws.saveClient({ name: 'Bio & Co SARL', siren: '443061841', address: '8 quai Rambaud, 69002 Lyon', email: 'factures@bioco.example' });
  ws.ledger.addDraft({
    journal: 'AN',
    date: d(1, 1),
    label: "Solde bancaire à l'ouverture",
    lines: [
      { account: '512000', debit: 850000 },
      { account: '455000', credit: 850000 },
    ],
  });
  const mk = (client, issue, due, lines) => ws.issueInvoice(ws.book.createDraft({ client, issueDate: issue, dueDate: due, lines }).id);
  const f1 = mk(martin, back(3, 5), back(2, 5), [{ label: 'Accompagnement stratégique', qty: 4, unitPrice: 65000, vatRateBp: 2000, nature: 'services' }]);
  mk(bio, back(2, 10), back(1, 9), [{ label: 'Audit des process', qty: 1, unitPrice: 180000, vatRateBp: 2000, nature: 'services' }]);
  const f3 = mk(martin, back(1, 3), back(0, 3), [
    { label: 'Atelier équipe', qty: 2, unitPrice: 90000, vatRateBp: 2000, nature: 'services' },
    { label: 'Supports imprimés', qty: 20, unitPrice: 1250, vatRateBp: 2000, nature: 'biens' },
  ]);
  ws.book.createDraft({
    client: bio,
    issueDate: today(),
    dueDate: back(-1, Number(today().slice(8, 10))),
    lines: [{ label: 'Suivi mensuel', qty: 1, unitPrice: 75000, vatRateBp: 2000, nature: 'services' }],
  });
  ws.addPurchase({ supplier: { name: 'Orange' }, date: back(2, 2), number: 'OR-2211', categoryId: 'telecom', ttc: 4799, documentName: 'orange.pdf' });
  ws.addPurchase({ supplier: { name: 'LDLC' }, date: back(2, 15), number: 'LD-9087', categoryId: 'materiel-info', ttc: 162000, documentName: 'ldlc.pdf' });
  ws.addPurchase({ supplier: { name: 'Regus' }, date: back(1, 1), number: 'RG-445', categoryId: 'loyer', ttc: 54000, documentName: 'regus.pdf' });
  const money = (c) => (c / 100).toFixed(2).replace('.', ',');
  ws.importTransactions(
    parseBankCsv(
      [
        'Date;Libellé;Montant',
        `${frDate(back(2, 8))};VIR MARTIN SAS ${f1.number};${money(f1.totals.totalTtc)}`,
        `${frDate(back(2, 4))};PRLV ORANGE OR-2211;-47,99`,
        `${frDate(back(2, 18))};CB LDLC LD-9087;-1620,00`,
        `${frDate(back(1, 2))};PRLV REGUS RG-445;-540,00`,
        `${frDate(back(1, 28))};FRAIS TENUE DE COMPTE;-9,00`,
        `${frDate(back(0, 2))};VIR MARTIN SAS ${f3.number};${money(f3.totals.totalTtc)}`,
        `${frDate(back(0, 1))};CB SNCF PARIS LYON;-89,00`,
      ].join('\n'),
    ),
  );
  for (const t of ws.transactions.slice(0, 4)) {
    const [best] = ws.suggestionsFor(t.id);
    if (best)
      ws.matchTransaction(
        t.id,
        best.docs.map((doc, i) => ({ doc, amount: best.amounts[i] })),
      );
  }
  // Devis : un refusé, un accepté (marqués à la main) et un envoyé en attente, décrits, CGV jointes ; plus un
  // abonnement mensuel, pour que les onglets Devis et Récurrentes ne soient pas vides.
  const refused = ws.issueInvoice(
    ws.book.createDraft({
      type: 'quote',
      client: bio,
      issueDate: back(1, 3),
      dueDate: back(0, 3),
      executionDelay: 'deux semaines après l’accord',
      lines: [{ label: 'Identité visuelle complète', qty: 1, unitPrice: 320000, vatRateBp: 2000, nature: 'services' }],
    }).id,
  );
  recordQuoteSent(ws.book, refused.id, { date: back(1, 3), detail: 'démonstration : envoi simulé' });
  markQuote(ws.book, refused.id, { status: 'refused', date: back(1, 12), reason: 'Budget reporté à l’an prochain' });
  const accepted = ws.issueInvoice(
    ws.book.createDraft({
      type: 'quote',
      client: martin,
      issueDate: back(1, 15),
      dueDate: back(0, 15),
      executionDelay: 'début sous 10 jours, durée 2 jours',
      description: 'Audit de l’ergonomie de l’espace client et recommandations priorisées.',
      lines: [
        {
          label: 'Audit ergonomique',
          description: 'Entretiens utilisateurs, analyse des parcours, rapport.',
          qty: 2,
          unitPrice: 60000,
          vatRateBp: 2000,
          nature: 'services',
        },
      ],
    }).id,
  );
  recordQuoteSent(ws.book, accepted.id, { date: back(1, 15), detail: 'démonstration : envoi simulé' });
  markQuote(ws.book, accepted.id, { status: 'accepted', date: back(1, 18), reason: 'Accord par e-mail' });
  const quote = ws.book.createDraft({
    type: 'quote',
    client: martin,
    issueDate: back(0, 1),
    dueDate: back(-1, 1),
    deliveryDate: back(-1, 15),
    description: 'Refonte du parcours de commande en ligne : ateliers, maquettes et accompagnement des équipes.',
    lines: [
      {
        label: 'Refonte du parcours client',
        description: 'Ateliers de cadrage, maquettes des écrans clés, tests auprès de 5 clients.',
        qty: 3,
        unitPrice: 85000,
        vatRateBp: 2000,
        nature: 'services',
      },
      { label: 'Formation des équipes (demi-journée)', qty: 2, unitPrice: 45000, vatRateBp: 2000, nature: 'services' },
    ],
  });
  ws.issueInvoice(quote.id);
  recordQuoteSent(ws.book, quote.id, { date: back(0, 1), detail: 'démonstration : envoi simulé' });
  // Une commande reçue de Bio & Co, livrée en partie : l'onglet « Commandes et livraisons » montre le circuit.
  const order = ws.issueInvoice(
    ws.book.createDraft({
      type: 'order',
      orderDirection: 'received',
      clientRef: 'CDE-2291',
      client: bio,
      issueDate: back(1, 20),
      dueDate: back(0, 5),
      lines: [
        { label: 'Kakémonos imprimés', qty: 4, unitPrice: 12000, vatRateBp: 2000, nature: 'biens' },
        { label: 'Pose sur le stand', qty: 1, unitPrice: 30000, vatRateBp: 2000, nature: 'services' },
      ],
    }).id,
  );
  const delivery = createDeliveryFromOrder(ws.book, order.id, { issueDate: back(1, 27) });
  ws.book.updateDraft(delivery.id, { lines: [{ ...delivery.lines[0], qty: 2 }] });
  ws.issueInvoice(delivery.id);
  ws.saveRecurring({
    client: bio,
    frequency: 'monthly',
    anchorDate: back(-1, 1),
    paymentDays: 30,
    lines: [{ label: 'Maintenance mensuelle', qty: 1, unitPrice: 35000, vatRateBp: 2000, nature: 'services' }],
  });
  // Pilotage : budget de l'année, temps passé à facturer et un trajet en voiture, pour des écrans parlants.
  ws.saveBudget({ ca: 9000000, externes: 1800000, achats: 400000, impots: 150000 });
  for (const [day, label, minutes] of [
    [3, 'Atelier de cadrage', 150],
    [5, 'Maquettes des écrans', 240],
    [6, 'Atelier de cadrage', 90],
  ])
    ws.saveTimeEntry({ date: back(0, day), clientId: bio.id, label, minutes, rate: 7000 });
  ws.addMileage({
    date: back(0, 4),
    km: 64,
    horsepower: 5,
    driver: 'Claire Durand',
    from: 'Lyon',
    to: 'Villefranche-sur-Saône',
    purpose: 'rendez-vous Bio & Co',
  });
  save();
  location.hash = '#/accueil';
  render();
  toast('Entreprise de démonstration chargée.');
}
