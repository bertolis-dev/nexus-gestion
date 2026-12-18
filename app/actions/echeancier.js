/**
 * Actions de l'échéancier : onglets, filtres, navigation du calendrier, statuts (déclarée, payée, note),
 * bandeau de rappel, export .ics, profil fiscal (Paramètres › Profil fiscal). Les statuts sont gardés dans
 * les réglages synchronisés de l'entreprise (company.echeances), modifiables par le dirigeant.
 */

import { buildIcs } from '../../core/agenda-ics.js?v=6eebe11';
import { evenementsIcs, marquerEcheance, planning } from '../../core/obligations/planning.js?v=6eebe11';
import { parseEuros } from '../../core/money.js?v=6eebe11';
import { render } from '../render.js?v=6eebe11';
import { isDirigeant, today, ui, ws } from '../state.js?v=6eebe11';
import { download, save, toast } from '../store.js?v=6eebe11';
import { updateAlertDeadlines } from './alerts.js?v=6eebe11';
import { lireProfil } from '../../core/obligations/profil.js?v=6eebe11';

export const peutModifier = () => isDirigeant();
/** Identifiant HTML d'une échéance (la clé contient « : »). */
export const domId = (cle) => `ech-${cle.replace(/[^A-Za-z0-9-]/g, '-')}`;

// Planning calculé une fois par rendu (bandeau, accueil et écran le partagent), oublié au tour suivant.
let memo = null;
export function planningCourant() {
  const t = today();
  if (memo && memo.ws === ws && memo.t === t) return memo.liste;
  memo = { ws, t, liste: planning(ws, t) };
  setTimeout(() => {
    memo = null;
  }, 0);
  return memo.liste;
}
const oublier = () => {
  memo = null;
};

// ------------------------------------------------------------------ bandeau (fermé pour la session)

const BANDEAU_KEY = 'nexus-echeancier-bandeau';
/** Signature des rappels affichés : un nouveau palier (J-7 après J-15…) rouvre le bandeau. */
export const signatureRappels = (rappels) => rappels.map((e) => `${e.cle}@${e.palier}`).join('|');
export function bandeauFerme(signature) {
  try {
    return sessionStorage.getItem(BANDEAU_KEY) === signature;
  } catch {
    return ui.echeancierBandeau === signature; // stockage indisponible : mémoire de l'onglet
  }
}

// ------------------------------------------------------------------ statuts

function enregistrer(cle, maj, message) {
  if (!peutModifier()) return toast('Les statuts des échéances sont saisis par le dirigeant de l’entreprise.', true);
  try {
    ws.company.echeances = marquerEcheance(ws.company.echeances, cle, maj);
  } catch (err) {
    return toast(err.message, true);
  }
  oublier();
  ui.echeancierEdition = null;
  updateAlertDeadlines(); // une échéance réglée n'est plus signalée par e-mail
  save();
  ui.focusTarget = `#${domId(cle)}`;
  render();
  toast(message);
}

function ouvrir(cle, mode) {
  ui.echeancierEdition = { cle, mode };
  ui.focusTarget = mode === 'payee' ? '#ech-montant' : '#ech-note';
  render();
}

export const actionsTable = {
  'echeancier-tab': ({ el }) => {
    const tab = el.dataset.tab;
    ui.echeancierEdition = null;
    ui.focusTarget = `[data-action="echeancier-tab"][data-tab="${tab}"]`;
    if (tab !== 'regles') ui.echeancierOnglet = tab;
    const hash = tab === 'regles' ? '#/echeancier/regles' : '#/echeancier';
    if (location.hash !== hash)
      location.hash = hash; // l'adresse change : rendu au changement d'adresse
    else render();
  },
  'echeancier-mois': ({ el }) => {
    const [y, m] = (ui.echeancierMois || today().slice(0, 7)).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + Number(el.dataset.value), 1));
    ui.echeancierMois = d.toISOString().slice(0, 7);
    render();
  },
  'echeancier-voir': ({ id }) => {
    ui.echeancierOnglet = 'liste';
    ui.echeancierFiltres = null;
    ui.focusTarget = `#${domId(id)}`;
    render();
  },
  'echeancier-declaree': ({ id }) => enregistrer(id, { statut: 'declaree' }, 'Échéance marquée comme déclarée.'),
  'echeancier-reinitialiser': ({ id }) => enregistrer(id, { statut: 'a-venir' }, 'Statut retiré : l’échéance est de nouveau à régler.'),
  'echeancier-payer': ({ id }) => ouvrir(id, 'payee'),
  'echeancier-note': ({ id }) => ouvrir(id, 'note'),
  'echeancier-annuler-edition': () => {
    const cle = ui.echeancierEdition?.cle;
    ui.echeancierEdition = null;
    if (cle) ui.focusTarget = `#${domId(cle)}`;
    render();
  },
  'echeancier-bandeau-fermer': () => {
    const signature = document.querySelector('.ech-bandeau')?.dataset.signature || '';
    ui.echeancierBandeau = signature;
    try {
      sessionStorage.setItem(BANDEAU_KEY, signature);
    } catch {
      // stockage indisponible : fermé pour cet onglet seulement
    }
    ui.focusTarget = 'h1';
    render();
  },
  // Échéances à venir (impôts, TVA, URSSAF, CFE, DSN…) pour Google Agenda, Outlook ou Calendrier.
  'fiscal-ics': () => {
    const events = evenementsIcs(planningCourant(), { siren: ws.company.siren, today: today() });
    if (!events.length) return toast('Aucune échéance à régler dans les 12 prochains mois.', true);
    download(`echeances-fiscales-${today()}.ics`, buildIcs(events, { siren: ws.company.siren, name: ws.company.name }), 'text/calendar;charset=utf-8');
    toast(
      `${events.length} échéance${events.length > 1 ? 's' : ''} exportée${events.length > 1 ? 's' : ''} : ouvrez le fichier pour l’ajouter à votre agenda (rappels 7 jours avant et la veille).`,
    );
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const nom = e.target.dataset?.echeancierFiltre;
    if (!nom) return;
    ui.echeancierFiltres = { ...(ui.echeancierFiltres || {}), [nom]: e.target.value };
    ui.focusTarget = `[data-echeancier-filtre="${nom}"]`;
    render();
  });
  // Calendrier : flèches gauche et droite pour changer de mois (hors champs de saisie).
  document.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || !e.target.closest?.('.ech-calendrier') || e.target.matches('input, select, textarea')) return;
    e.preventDefault();
    const sens = e.key === 'ArrowLeft' ? '-1' : '1';
    actionsTable['echeancier-mois']({ el: { dataset: { value: sens } } });
    document.querySelector(`[data-action="echeancier-mois"][data-value="${sens}"]`)?.focus();
  });
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form.dataset?.form === 'echeance') {
      e.preventDefault();
      const fd = new FormData(form);
      const cle = form.dataset.id;
      if (form.dataset.mode !== 'payee') return enregistrer(cle, { note: fd.get('note') }, 'Note enregistrée.');
      let montantPaye;
      try {
        montantPaye = String(fd.get('montant') || '').trim() ? parseEuros(String(fd.get('montant'))) : null;
      } catch {
        return toast('Montant payé illisible (exemple : 98,40).', true);
      }
      return enregistrer(
        cle,
        { statut: 'payee', montantPaye, datePaiement: String(fd.get('date') || ''), note: fd.get('note') },
        'Échéance marquée comme payée.',
      );
    }
    if (form.dataset?.form === 'profil-fiscal') {
      e.preventDefault();
      if (!peutModifier()) return toast('Le profil fiscal est modifiable par le dirigeant de l’entreprise uniquement.', true);
      let changes;
      try {
        const fd = new FormData(form);
        changes = lireProfil(Object.fromEntries(fd), new Set([...fd.keys()]), ws.company, { locked: ws.identityLocked(), today: today() });
      } catch (err) {
        return toast(err.message, true);
      }
      Object.assign(ws.company, changes);
      oublier();
      updateAlertDeadlines();
      save();
      render();
      toast('Profil fiscal enregistré : l’échéancier est à jour.');
    }
  });
}
