// Service worker : rend Nexus installable (PWA) et accélère les visites suivantes.
//  - Fichiers versionnés (?v=…, ajouté à la mise en ligne par scripts/version-assets.mjs) : servis
//    depuis le cache, puisqu'une nouvelle version porte une nouvelle adresse (jamais de fichier
//    périmé). L'ancienne version d'un même fichier est retirée du cache.
//  - Moteurs de lecture des factures (vendor/ocr-<empreinte>/, vendor/pdfjs-<empreinte>/, scripts/vendor.mjs) :
//    le nom du dossier porte l'empreinte de son contenu, une adresse ne change donc jamais de contenu.
//    Servis depuis le cache (le .wasm et les données de langue, ~3,5 Mo, ne sont téléchargés qu'une
//    fois) ; les fichiers d'une empreinte remplacée sont retirés du cache.
//  - Tout le reste (page, scripts et styles non versionnés, images) : réseau d'abord ; la dernière
//    réponse reçue est gardée en cache et servie si le réseau manque, pour que l'application (et l'écran
//    Caisse, qui encaisse sans internet) s'ouvre hors connexion.
//  - Jamais intercepté : requêtes autres que GET ou vers un autre site (Supabase, API publiques) — un
//    POST rejoué par le service worker peut arriver corrompu (observé sur Chrome Android).
const CACHE = 'nexus-gestion';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function versioned(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    const url = new URL(request.url);
    for (const old of await cache.keys()) {
      const o = new URL(old.url);
      if (o.pathname === url.pathname && o.search !== url.search) await cache.delete(old);
    }
    await cache.put(request, response.clone());
  }
  return response;
}

const IMMUTABLE = /\/vendor\/(ocr|pdfjs)-[0-9a-f]{8}\//;

async function immutable(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    const lib = IMMUTABLE.exec(new URL(request.url).pathname);
    for (const old of await cache.keys()) {
      const o = IMMUTABLE.exec(new URL(old.url).pathname);
      if (o && o[1] === lib[1] && o[0] !== lib[0]) await cache.delete(old);
    }
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, { ignoreSearch = false } = {}) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
    return response;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch });
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (IMMUTABLE.test(url.pathname)) return event.respondWith(immutable(event.request));
  if (url.searchParams.has('v')) return event.respondWith(versioned(event.request));
  if (event.request.mode === 'navigate') return event.respondWith(networkFirst(event.request, { ignoreSearch: true }));
  event.respondWith(networkFirst(event.request));
});
