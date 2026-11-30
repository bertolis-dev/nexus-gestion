/**
 * Visuels des tuiles de la caisse : un pictogramme choisi d'après le nom de l'article (« stylo » → stylo,
 * « café » → tasse…), à défaut un paquet. Dessins au trait, couleur héritée de la tuile.
 */
const svg = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const POS_ICONS = {
  book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h7M8 11h5"/>'),
  pen: svg('<path d="M15 4l5 5L9 20H4v-5z"/><path d="M13 6l5 5"/>'),
  cup: svg('<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3v3M12 3v3"/>'),
  candle: svg('<rect x="8" y="10" width="8" height="11" rx="1.5"/><path d="M12 10V7"/><path d="M12 3c1.5 1.6 1.5 3 0 4-1.5-1-1.5-2.4 0-4z"/>'),
  bag: svg('<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  gift: svg('<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8C10 4 6 5 7.5 8M12 8c2-4 6-3 4.5 0"/>'),
  shirt: svg('<path d="M8 3l-5 3 2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>'),
  drop: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  bottle: svg('<path d="M10 2h4v4l2 3v12H8V9l2-3z"/><path d="M8 13h8"/>'),
  bread: svg('<path d="M4 11a4 4 0 0 1 3-5h10a4 4 0 0 1 3 5v8H4z"/><path d="M9 10v6M15 10v6"/>'),
  scissors: svg('<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M8.5 7.5L20 18M8.5 16.5L20 6"/>'),
  flower: svg(
    '<circle cx="12" cy="9" r="2.5"/><path d="M12 6.5a3 3 0 1 1 3 2.5 3 3 0 1 1-3 2.5 3 3 0 1 1-3-2.5 3 3 0 1 1 3-2.5z"/><path d="M12 12v9M12 17c-2 0-4-1-4-3M12 18c2 0 4-1 4-3"/>',
  ),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  leaf: svg('<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>'),
  cake: svg('<path d="M4 21h16v-8H4z"/><path d="M4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 0"/><path d="M12 13V9M12 5.5c.8.8.8 1.7 0 2.3-.8-.6-.8-1.5 0-2.3z"/>'),
  plate: svg('<circle cx="12" cy="13" r="7"/><circle cx="12" cy="13" r="3.5"/><path d="M3 4v5M5 4v5M4 9v12M20 4c-1.5 1-2 3-2 6h2v11"/>'),
  glasses: svg('<circle cx="6.5" cy="15" r="3.5"/><circle cx="17.5" cy="15" r="3.5"/><path d="M10 15h4M3 15l2-8M21 15l-2-8"/>'),
  box: svg('<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>'),
};

// Mots-clés (sans accents, en minuscules) → pictogramme ; le premier qui correspond l'emporte.
const RULES = [
  ['gift', /cadeau|coffret|bon d.achat/],
  ['calendar', /agenda|calendrier|planner/],
  ['book', /livre|guide|carnet|cahier|bloc|roman|bd\b|manga|magazine|revue/],
  ['pen', /stylo|crayon|feutre|marqueur|plume|surligneur/],
  ['cup', /cafe|the\b|thes\b|tisane|infusion|mug|tasse|chocolat chaud|cappuccino|latte/],
  ['candle', /bougie|parfum d.interieur|diffuseur/],
  ['bag', /sac|tote|cabas|pochette|trousse/],
  ['shirt', /t-shirt|tee-shirt|chemise|pull|sweat|robe|vetement|textile|veste|pantalon|jean|echarpe/],
  ['drop', /savon|shampo|creme|gel|lotion|huile|cosmet|serum|parfum/],
  ['bottle', /vin|biere|cidre|jus|soda|eau|sirop|limonade|boisson|champagne|spiritueux/],
  ['bread', /pain|baguette|croissant|viennois|brioche|tarte|quiche|sandwich/],
  ['cake', /gateau|patisserie|macaron|cookie|biscuit|muffin|cake|bonbon|chocolat/],
  ['plate', /menu|plat|repas|salade|formule|dejeuner|diner|pizza|burger/],
  ['scissors', /coupe|coiffure|brushing|couleur|meche|barbe|retouche|couture/],
  ['flower', /fleur|bouquet|plante|rose|orchidee/],
  ['glasses', /lunette|monture|verre/],
  ['leaf', /bio\b|vrac|epice|graine|herbe/],
  ['clock', /atelier|conseil|heure|seance|cours|consultation|forfait|prestation|service|massage|soin/],
];

const plain = (s) =>
  String(s || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

/** Nom du pictogramme pour un article (« box » si aucun mot-clé ne correspond). */
export function posIconName(label, nature) {
  const t = plain(label);
  const hit = RULES.find(([, re]) => re.test(t));
  if (hit) return hit[0];
  return nature === 'services' ? 'clock' : 'box';
}
