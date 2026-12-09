/**
 * Écran « site ».
 */

import { seedDemo } from '../demo.js?v=bf23008';
import { promptInstall } from '../pwa.js?v=bf23008';
import { $, render } from '../render.js?v=bf23008';
import { closeLightbox, openLightbox } from '../site/landing.js?v=bf23008';
import { ui } from '../state.js?v=bf23008';
import { toast } from '../store.js?v=bf23008';

/** Actions « site » : data-action → fonction. */
export const actionsTable = {
  'goto-login': async ({ action }) => {
    ui.screen = 'login';
    ui.auth = { ...ui.auth, view: action === 'goto-signup' ? 'signup' : 'login', error: '', info: '' };
    window.scrollTo(0, 0);
    return render();
  },
  'goto-signup': (ctx) => actionsTable['goto-login'](ctx),
  'feature-back': async () => {
    ui.backToFeatures = true;
    if (location.hash) location.hash = '';
    else document.getElementById('landing-fonctionnalites')?.scrollIntoView({ block: 'start' });
    return;
  },
  lightbox: async ({ el }) => {
    return openLightbox(el.dataset.src, el.dataset.alt || el.getAttribute('alt') || '', el);
  },
  'lightbox-close': async () => {
    return closeLightbox();
  },
  'goto-landing': async () => {
    ui.screen = 'landing';
    return render();
  },
  'auth-view': async ({ el }) => {
    ui.auth = { ...ui.auth, view: el.dataset.view, error: '', info: '' };
    return render();
  },
  'toggle-password': async ({ el }) => {
    const input = el.parentElement.querySelector('input');
    input.type = input.type === 'password' ? 'text' : 'password';
    el.setAttribute('aria-pressed', String(input.type === 'text'));
    el.setAttribute('aria-label', input.type === 'text' ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    return;
  },
  'landing-menu': async ({ el }) => {
    const open = $('landing-nav-links').classList.toggle('open');
    el.setAttribute('aria-expanded', String(open));
  },
  // Questions fréquentes : une seule réponse ouverte ; attribut hidden et aria-expanded tenus à jour.
  faq: async ({ index }) => {
    ui.faqOpen = ui.faqOpen === index ? null : index;
    for (const q of document.querySelectorAll('.landing-faq-question[data-action="faq"]')) {
      const open = q.dataset.index === ui.faqOpen;
      q.setAttribute('aria-expanded', String(open));
      q.closest('.landing-faq-item')?.classList.toggle('landing-faq-item-open', open);
      const answer = document.getElementById(q.getAttribute('aria-controls'));
      if (answer) answer.hidden = !open;
    }
  },
  install: async () => {
    if (!promptInstall()) toast('Ouvrez le menu ⋮ de votre navigateur puis « Installer Nexus Gestion ».');
    return;
  },
  demo: async () => {
    ui.booting = false; // depuis l'écran « service injoignable » : la démonstration prend la main
    ui.bootMessage = '';
    return seedDemo();
  },
};
