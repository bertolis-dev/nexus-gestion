/**
 * Téléphone : menu complet en feuille (bouton « Menu » de la barre du bas). Un vrai fond cliquable
 * (#nav-backdrop) ferme la feuille au lieu d'activer l'élément caché dessous ; à l'ouverture, le focus
 * va dans la feuille et y reste (Tab / Maj+Tab) ; Échap la referme et rend le focus au bouton « Menu ».
 */

import { garderFocus } from './tour.js?v=db4e67d';

const $ = (id) => document.getElementById(id);
const TOGGLES = '[data-action="toggle-nav"]';

/** Feuille ouverte (classe « open » sur le menu). */
export const navOpen = () => Boolean($('sidebar-nav')?.classList.contains('open'));

/** Ouverte et affichée en feuille (téléphone) : seul cas où le focus est gardé dans le menu. */
const sheetShown = () => navOpen() && $('nav-backdrop') && getComputedStyle($('nav-backdrop')).display !== 'none';

function setExpanded(open) {
  for (const b of document.querySelectorAll(TOGGLES)) b.setAttribute('aria-expanded', String(open));
}

/** Bouton qui ouvre le menu et qui est visible (barre du bas sur téléphone, sinon bouton du haut). */
const menuButton = () => [$('mobile-tabbar')?.querySelector(TOGGLES), $('btn-mobile-nav-toggle')].find((b) => b?.getClientRects().length);

export function openNav() {
  const nav = $('sidebar-nav');
  if (!nav) return;
  nav.classList.add('open');
  if ($('nav-backdrop')) $('nav-backdrop').hidden = false;
  setExpanded(true);
  (nav.querySelector('[aria-current="page"]') || nav.querySelector('button, [href]'))?.focus();
}

/** Referme la feuille ; renvoie vrai si elle était ouverte. */
export function closeNav({ restoreFocus = false } = {}) {
  if (!navOpen()) return false;
  $('sidebar-nav').classList.remove('open');
  if ($('nav-backdrop')) $('nav-backdrop').hidden = true;
  setExpanded(false);
  if (restoreFocus) menuButton()?.focus();
  return true;
}

export const toggleNav = () => (navOpen() ? closeNav({ restoreFocus: true }) : openNav());

// Capture : la feuille passe avant les autres raccourcis clavier de la page qu'elle recouvre.
document.addEventListener(
  'keydown',
  (e) => {
    if (!sheetShown()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeNav({ restoreFocus: true });
    } else if (e.key === 'Tab') garderFocus(e, $('sidebar-nav'));
  },
  true,
);
