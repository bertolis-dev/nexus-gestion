/**
 * Afficheur client : la caisse publie le ticket en cours (articles, total, reste dû) puis le
 * « Merci » avec la monnaie rendue, vers la fenêtre caisse-client.html ouverte sur un second écran.
 * BroadcastChannel entre fenêtres du même site ; à défaut, dernier état écrit dans localStorage, que
 * l'afficheur lit à l'événement « storage ». Rien ne sort de l'appareil.
 */

export const DISPLAY_CHANNEL = 'nexus-caisse-afficheur';
export const DISPLAY_KEY = 'nexus_caisse_afficheur';

let channel = null;
let last = null;
let provider = null;

function open() {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(DISPLAY_CHANNEL);
  // Afficheur ouvert après coup (ou rechargé) : il demande l'état courant.
  channel.onmessage = (e) => {
    if (e.data?.type === 'hello') publish(provider?.() || last, { force: true });
  };
  return channel;
}

/** Fonction qui renvoie l'état à afficher quand l'afficheur le demande. */
export const setDisplayProvider = (fn) => {
  provider = fn;
  open();
};

/** Envoie un état à l'afficheur (sans effet s'il est identique au précédent). */
export function publish(state, { force = false } = {}) {
  if (!state) return;
  const msg = { ...state, sentAt: Date.now() };
  const same = last && JSON.stringify({ ...last, sentAt: 0 }) === JSON.stringify({ ...msg, sentAt: 0 });
  if (same && !force) return;
  last = msg;
  try {
    open()?.postMessage(msg);
  } catch {
    // canal fermé : le repli localStorage suffit
  }
  try {
    localStorage.setItem(DISPLAY_KEY, JSON.stringify(msg));
  } catch {
    // stockage indisponible : BroadcastChannel seul
  }
}

/** Ouvre l'afficheur dans une seconde fenêtre (à placer sur l'écran tourné vers le client). */
export function openDisplayWindow() {
  open();
  const w = window.open('caisse-client.html', 'nexus-afficheur', 'popup,width=1024,height=700');
  if (w) publish(provider?.() || last, { force: true });
  return w;
}
