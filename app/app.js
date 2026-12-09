import * as cloud from './cloud.js?v=ec7637b';
import { seedDemo } from './demo.js?v=ec7637b';
import { render } from './render.js?v=ec7637b';
import { featureSlug } from './site/landing.js?v=ec7637b';
import { URL_AUTH_ERROR, cloudState, ui } from './state.js?v=ec7637b';
import { loadDemo, loadPrefs } from './store.js?v=ec7637b';
import { afterSignIn, handleAuthEvent, showSessionError } from './sync-ui.js?v=ec7637b';
import { bootOfflineCaisse } from './caisse-snapshot.js?v=ec7637b';
// Modules à effets de bord : écouteurs d'événements du document, installation (PWA).
import './actions/events.js?v=ec7637b';
import './pwa.js?v=ec7637b';

// ------------------------------------------------------------------ démarrage

/**
 * Reprend la session enregistrée. Une coupure réseau ou un service lent au démarrage (réveil du PC,
 * Wi-Fi pas encore prêt) ne renvoie plus à l'écran de connexion : on réessaie jusqu'au retour du
 * réseau, l'utilisateur reste connecté.
 */
async function resume(step) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await step();
    } catch (e) {
      if (!cloud.hasStoredSession() || !cloud.isTransient(e)) throw e;
      // Écran Caisse rechargé pendant une coupure : la caisse s'ouvre sur la copie gardée sur l'appareil.
      if (await bootOfflineCaisse()) throw Object.assign(new Error('Caisse hors connexion'), { abandoned: true });
      ui.booting = true;
      ui.bootMessage = `${cloud.UNREACHABLE_MESSAGE} Vous restez connecté : nouvel essai automatique dans quelques secondes.`;
      render();
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          window.removeEventListener('online', done);
          resolve();
        };
        const timer = setTimeout(done, Math.min(30000, 2000 * attempt));
        window.addEventListener('online', done);
      });
      // Démonstration ouverte entre-temps : on cesse de réessayer, la session reste enregistrée.
      if (ui.demo) throw Object.assign(new Error('Reprise abandonnée'), { abandoned: true });
    }
  }
}

async function boot() {
  loadPrefs();
  // Branché avant toute reprise de session (même abandonnée pour la démonstration).
  cloud.onAuthChange(handleAuthEvent);
  const params = new URLSearchParams(location.search);
  try {
    cloudState.session = await resume(() => cloud.currentSession());
    if (cloudState.session) {
      await resume(async () => {
        ui.booting = false;
        await afterSignIn();
      });
      ui.bootMessage = '';
    } else if (params.has('demo')) {
      ui.booting = false;
      // Sans le paramètre dans l'adresse, un rechargement garde la démonstration en cours au lieu de la réinitialiser.
      history.replaceState(null, '', location.pathname + location.hash);
      return seedDemo();
    } else if (featureSlug()) {
      ui.screen = 'landing';
    } else if (await loadDemo()) {
      ui.screen = 'app';
    } else if (URL_AUTH_ERROR || params.has('desktop')) {
      ui.screen = 'login';
    }
  } catch (e) {
    if (e.abandoned) return;
    // Session valide mais compte impossible à ouvrir : erreur et « Réessayer », jamais l'assistant de création.
    if (cloudState.session) return showSessionError(e);
    ui.screen = 'login';
    ui.auth.error = cloud.friendly(e);
  }
  ui.booting = false;
  render();
}

boot();
