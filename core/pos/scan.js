/**
 * Douchette (lecteur de codes-barres en mode clavier) et fiche d'un article, calculs purs :
 *  - reconnaissance d'une rafale de frappes (caractères tapés à quelques millisecondes d'intervalle,
 *    puis Entrée), commune à l'écran de vente, à l'inventaire et aux écrans qui ouvrent la fiche ;
 *  - écran qui reçoit le scan selon l'adresse (vente : ajout au ticket ; inventaire : comptage ;
 *    accueil de la caisse, catalogue, fiche : ouverture de la fiche de l'article) ;
 *  - dernières ventes de caisse et derniers mouvements de stock d'un article.
 */

/** Une douchette tape un caractère toutes les quelques millisecondes ; un humain, bien moins vite. */
export const BURST_MS = 40;
/** Longueur minimale d'une rafale reconnue comme un scan dans un champ de saisie (quantité, remise…). */
export const MIN_SCAN = 6;

/**
 * Lecteur de rafale. `char` à chaque caractère tapé (dans `target`, l'élément qui reçoit la frappe, et
 * `before`, sa valeur avant la rafale) ; `enter` à la touche Entrée : le code lu ({ code, before }) si
 * c'est la fin d'une rafale assez longue dans le même élément, sinon null. `now` en millisecondes.
 */
export function createBurst({ burstMs = BURST_MS, minLength = MIN_SCAN } = {}) {
  const empty = () => ({ target: null, before: '', chars: '', last: -Infinity });
  let st = empty();
  return {
    char(key, now, target = null, before = '') {
      if (now - st.last > burstMs || st.target !== target) st = { target, before, chars: '', last: now };
      st.chars += key;
      st.last = now;
    },
    enter(now, target = null) {
      if (st.target !== target || st.chars.length < minLength || now - st.last > burstMs * 2) return null;
      const out = { code: st.chars, before: st.before };
      st = empty();
      return out;
    },
    reset() {
      st = empty();
    },
  };
}

/** Écrans où une rafale de douchette ouvre la fiche de l'article scanné (hors des champs de saisie). */
const LOOKUP = new Set(['#/caisse', '#/parametres/catalogue']);

/**
 * Écran qui reçoit la douchette, d'après l'adresse : 'vente' (ajout au ticket), 'inventaire'
 * (comptage), 'fiche' (ouverture de la fiche de l'article) ou null (scan ignoré).
 */
export function scanTarget(hash) {
  const h = String(hash || '')
    .split('?')[0]
    .replace(/\/$/, '');
  if (h === '#/caisse/vente') return 'vente';
  if (h === '#/caisse/inventaire') return 'inventaire';
  if (LOOKUP.has(h) || /^#\/caisse\/(article|code)-/.test(h)) return 'fiche';
  return null;
}

/** Adresse de la fiche d'un article, et de la page « code inconnu » (code déjà normalisé). */
export const productHash = (id) => `#/caisse/article-${encodeURIComponent(id)}`;
export const unknownCodeHash = (code) => `#/caisse/code-${encodeURIComponent(code)}`;

const round = (q) => Math.round(q * 1000) / 1000;

/**
 * Données de la fiche d'un article : état du stock (stockLevels, null si l'article n'est pas suivi),
 * dernières ventes de caisse qui le contiennent (de la plus récente à la plus ancienne, quantité et
 * montant TTC de ses lignes ; ventes hors connexion marquées `pending`), derniers mouvements de stock.
 * @returns {{ level, sales: { id, number, at, date, mode, pending, qty, ttc }[], moves: { id, date, qty, reason }[] }}
 */
export function productSheet(item, { sales = [], moves = [], levels = [], limit = 5 } = {}) {
  const level = levels.find((l) => l.item.id === item.id) || null;
  const mine = sales
    .map((s, index) => ({ s, index, lines: (s.lines || []).filter((l) => l.itemId === item.id) }))
    .filter((x) => x.lines.length)
    .map(({ s, index, lines }) => ({
      id: s.id,
      number: s.number || '',
      at: s.localAt || s.at || '',
      date: s.date || '',
      mode: s.mode === 'test' ? 'test' : 'live',
      pending: Boolean(s.pending),
      qty: round(lines.reduce((n, l) => n + Number(l.qty || 0), 0)),
      ttc: lines.reduce((n, l) => n + (Number.isSafeInteger(l.ttc) ? l.ttc : 0), 0),
      index,
    }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.index - a.index)
    .slice(0, limit)
    .map(({ index: _i, ...rest }) => rest);
  const recent = moves
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.itemId === item.id)
    .sort((a, b) => String(b.m.date).localeCompare(String(a.m.date)) || b.index - a.index)
    .slice(0, limit)
    .map(({ m }) => ({ id: m.id, date: m.date, qty: m.qty, reason: m.reason || '' }));
  return { level, sales: mine, moves: recent };
}
