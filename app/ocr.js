/**
 * Lecture des factures par photo (OCR), entièrement dans le navigateur et gratuite : tesseract.js
 * (WebAssembly, dans un Web Worker) avec les données de langue française, pdf.js pour rendre en image
 * la page d'un PDF scanné. Copies locales dans app/vendor/ (scripts/vendor.mjs) importées seulement à
 * la première lecture : rien n'est chargé au démarrage de l'application.
 *
 * Point d'injection pour les tests de bout en bout : setOcrEngine(fn) remplace le moteur par une
 * fonction (fichier, onProgress) → texte, pour vérifier le pré-remplissage sans faire tourner l'OCR.
 */

import { OCR_DIR, PDFJS_DIR } from './vendor/ocr-paths.js?v=9e679df';

const APP = new URL('./', import.meta.url); // dossier app/ (sans le ?v= du fichier)
const at = (path) => new URL(path, APP).href;

let injected = null;

/** Remplace le moteur d'OCR (tests) ; null rétablit Tesseract. */
export function setOcrEngine(fn) {
  injected = fn;
}

export const isPdf = (file) => file?.type === 'application/pdf' || /\.pdf$/i.test(file?.name || '');

/** WebAssembly SIMD disponible (module minimal utilisant une instruction SIMD, détection usuelle). */
function simdSupported() {
  try {
    return WebAssembly.validate(
      new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]),
    );
  } catch {
    return false;
  }
}

const MAX_SIDE = 2400; // au-delà, la lecture est plus lente sans être plus juste

/** Photo redressée (orientation EXIF) et ramenée à 2 400 px de côté au plus, sur fond blanc. */
async function photoCanvas(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas;
}

/** Deux premières pages d'un PDF scanné rendues en image (environ 250 points par pouce). */
async function pdfCanvases(file) {
  const pdfjs = await import(`./${PDFJS_DIR}pdf.min.js`);
  pdfjs.GlobalWorkerOptions.workerSrc = at(`${PDFJS_DIR}pdf.worker.min.js`);
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, wasmUrl: at(`${PDFJS_DIR}wasm/`) });
  const doc = await task.promise;
  const canvases = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, 2); n++) {
      const page = await doc.getPage(n);
      const unit = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3.5, MAX_SIDE / Math.max(unit.width, unit.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: '#ffffff' }).promise;
      canvases.push(canvas);
    }
  } finally {
    await task.destroy();
  }
  return canvases;
}

// Étapes du moteur → part de la barre de progression (le chargement compte pour 30 %).
const STEPS = {
  'loading tesseract core': ['Chargement du moteur de lecture…', 0, 0.15],
  'initializing tesseract': ['Chargement du moteur de lecture…', 0.15, 0.2],
  'loading language traineddata': ['Chargement du français…', 0.2, 0.28],
  'initializing api': ['Préparation…', 0.28, 0.3],
};

/**
 * Texte lu sur une photo ou un PDF scanné. onProgress({ ratio: 0..1, label }) est appelé pendant le
 * chargement et la lecture.
 */
export async function readText(file, onProgress = () => {}) {
  if (injected) return injected(file, onProgress);
  onProgress({ ratio: 0, label: isPdf(file) ? 'Ouverture du PDF…' : 'Préparation de la photo…' });
  const images = isPdf(file) ? await pdfCanvases(file) : [await photoCanvas(file)];
  let page = 0;
  const Tesseract = (await import(`./${OCR_DIR}tesseract.esm.min.js`)).default;
  const worker = await Tesseract.createWorker('fra', 1 /* LSTM seul */, {
    workerPath: at(`${OCR_DIR}worker.min.js`),
    // Fichier .js explicite : le moteur charge le .wasm voisin du worker (même dossier).
    corePath: at(`${OCR_DIR}${simdSupported() ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js'}`),
    langPath: at(OCR_DIR).replace(/\/$/, ''),
    gzip: true,
    workerBlobURL: false, // worker chargé depuis le site (worker-src 'self'), pas depuis une URL blob:
    cacheMethod: 'none', // données de langue gardées par le service worker, pas en double dans IndexedDB
    logger: (m) => {
      const step = STEPS[m.status];
      if (step) onProgress({ ratio: step[1] + (step[2] - step[1]) * (m.progress || 0), label: step[0] });
      else if (m.status === 'recognizing text')
        onProgress({
          ratio: 0.3 + (0.7 * (page + (m.progress || 0))) / images.length,
          label: images.length > 1 ? `Lecture de la page ${page + 1} sur ${images.length}…` : 'Lecture du document…',
        });
    },
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const texts = [];
    for (; page < images.length; page++) texts.push((await worker.recognize(images[page])).data.text);
    onProgress({ ratio: 1, label: 'Lecture terminée' });
    return texts.join('\n');
  } finally {
    await worker.terminate();
  }
}
