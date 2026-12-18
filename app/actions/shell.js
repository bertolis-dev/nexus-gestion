/**
 * Écran « shell ».
 */

import * as cloud from '../cloud.js?v=ea23db2';
import { removeDemo } from '../demo-store.js?v=ea23db2';
import { $, render, renderApp } from '../render.js?v=ea23db2';
import { cloudState, freshOnboarding, resetCompanyUi, setWs, today, ui, ws } from '../state.js?v=ea23db2';
import { download, setTheme, toast } from '../store.js?v=ea23db2';
import { chooseBackupFolder, resumeBackup, stopBackup } from '../backup-folder.js?v=ea23db2';
import { afterSignIn, openStructure, openStructureAndShow, refreshEmailStatus, showSessionError } from '../sync-ui.js?v=ea23db2';
import { closeNav, toggleNav } from '../ui/mobile-nav.js?v=ea23db2';
import { dropSnapshots } from '../caisse-snapshot.js?v=ea23db2';
import { makeBackup } from '../../core/backup.js?v=ea23db2';
import { openGuide, openGuideForCurrentScreen } from '../views/guide.js?v=ea23db2';

/** Version publiée plus récente que celle chargée ? (numéro ?v=… ajouté à la mise en ligne) */
async function newerVersionAvailable() {
  const current = /[?&]v=([\w-]+)/.exec(document.querySelector('script[src*="app.js"]')?.src || '')?.[1];
  if (!current) return false;
  try {
    const page = await (await fetch(location.pathname, { cache: 'no-store' })).text();
    const latest = /app\.js\?v=([\w-]+)/.exec(page)?.[1];
    return Boolean(latest && latest !== current);
  } catch {
    return false;
  }
}

/** Actions « shell » : data-action → fonction. */
export const actionsTable = {
  'guide-open': async () => {
    $('user-menu-panel').classList.remove('open');
    $('btn-user-menu')?.setAttribute('aria-expanded', 'false');
    openGuide();
  },
  'guide-help': async () => openGuideForCurrentScreen(),
  'forecast-toggle': async () => {
    ui.forecastOpen = !ui.forecastOpen;
    return render();
  },
  // Alerte de trésorerie (« À faire ») : prévision dépliée et affichée.
  'forecast-show': async () => {
    ui.forecastOpen = true;
    render();
    const card = $('tresorerie-prevue');
    card?.scrollIntoView({ block: 'start' });
    card?.focus({ preventScroll: true });
  },
  'toggle-nav': async () => toggleNav(),
  // Fond assombri sous le menu en feuille (téléphone) : le toucher referme la feuille.
  'close-nav': async () => closeNav(),
  'user-menu': async ({ el }) => {
    const open = $('user-menu-panel').classList.toggle('open');
    el.setAttribute('aria-expanded', String(open));
    return;
  },
  theme: async ({ el }) => {
    const value = el.dataset.value;
    setTheme(value);
    renderApp();
    // Le menu du compte est redessiné : le focus revient sur le thème choisi.
    document.querySelector(`#user-menu-panel [data-action="theme"][data-value="${CSS.escape(value)}"]`)?.focus();
  },
  // Compte impossible à ouvrir (écran d'erreur) : nouvel essai.
  'session-retry': async () => {
    Object.assign(ui, { sessionError: null, booting: true, bootMessage: '' });
    render();
    try {
      cloudState.session = await cloud.currentSession();
      ui.booting = false;
      if (!cloudState.session) {
        ui.screen = 'login';
        return render();
      }
      await afterSignIn();
    } catch (err) {
      showSessionError(err);
    }
  },
  /**
   * Mise à jour : les modifications en attente sont d'abord enregistrées, puis les données rechargées
   * depuis la base sans quitter l'écran ni perdre une saisie en cours. Si une nouvelle version de
   * l'application est en ligne, la page est rechargée pour la prendre (sauf saisie en cours).
   */
  reload: async ({ el }) => {
    if (ui.reloading) return;
    ui.reloading = true;
    el?.classList.add('is-spinning');
    el?.setAttribute('aria-busy', 'true');
    try {
      const newer = await newerVersionAvailable();
      const editing = /^#\/(ventes\/(nouve|modifier-)|clients\/nouveau)/.test(location.hash);
      if (newer && !editing) {
        if (cloudState.outbox) await cloudState.outbox.flush();
        return location.reload();
      }
      if (ui.demo || !cloudState.meta) {
        render();
        return toast(newer ? 'Nouvelle version disponible : enregistrez votre saisie, puis mettez à jour.' : 'Affichage à jour.');
      }
      await cloudState.outbox?.flush();
      if (cloudState.outbox?.error) return;
      await openStructure(cloudState.meta.structureId);
      await refreshEmailStatus();
      render();
      toast(newer ? 'Données à jour. Nouvelle version disponible : enregistrez votre saisie, puis mettez à jour.' : 'Données à jour.');
    } catch (err) {
      toast(cloud.friendly(err), true);
    } finally {
      ui.reloading = false;
      const btn = document.querySelector('[data-action="reload"]');
      btn?.classList.remove('is-spinning');
      btn?.removeAttribute('aria-busy');
    }
  },
  print: async () => {
    return window.print();
  },
  'backup-folder': async () => {
    try {
      const last = await chooseBackupFolder();
      ui.backupInfo = null;
      toast(`Sauvegarde automatique activée : ${last.name} enregistré.`);
    } catch (err) {
      ui.backupInfo = null;
      if (err?.name !== 'AbortError') toast(`Dossier inaccessible : ${err?.message || err}`, true);
    }
    return render();
  },
  'backup-resume': async () => {
    try {
      const last = await resumeBackup();
      ui.backupInfo = null;
      if (last) toast(`Sauvegarde du jour enregistrée : ${last.name}.`);
      else toast('Accès au dossier refusé : la sauvegarde automatique reste en pause.', true);
    } catch (err) {
      toast(`Dossier inaccessible : ${err?.message || err}. Choisissez-le à nouveau dans Paramètres › Mes données.`, true);
    }
    return render();
  },
  'backup-stop': async () => {
    await stopBackup();
    ui.backupInfo = null;
    toast('Sauvegarde automatique arrêtée. Les copies déjà faites restent dans le dossier.');
    return render();
  },
  'setup-hide': async () => {
    try {
      localStorage.setItem(`nexus-premiers-pas-masques-${cloudState.meta?.structureId || 'local'}`, '1');
    } catch {
      // Stockage indisponible : la liste reviendra à la prochaine ouverture.
    }
    toast('Premiers pas masqués. Vous retrouverez chaque réglage dans les Paramètres.');
    return render();
  },
  backup: async () => {
    // Format daté et versionné, relu par Paramètres › Mes données › Restaurer une sauvegarde (core/backup.js).
    return download(`nexus-gestion-${today()}.json`, JSON.stringify(makeBackup(ws.toJSON()), null, 2), 'application/json');
  },
  'demo-exit': async () => {
    removeDemo();
    setWs(null);
    resetCompanyUi();
    ui.demo = false;
    ui.screen = 'landing';
    $('app-shell').dataset.ready = '';
    location.hash = '';
    render();
    // Focus sur le titre de la page d'accueil publique (pas laissé sur le corps de page).
    requestAnimationFrame(() => {
      const h = document.querySelector('#landing-root h1');
      if (!h) return;
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    });
  },
  'structure-open': async ({ id }) => {
    try {
      await openStructureAndShow(id);
    } catch (err) {
      toast(cloud.friendly(err), true);
    }
  },
  'structure-switch': async () => {
    if (cloudState.status.pending && !confirm('Des modifications ne sont pas encore enregistrées. Changer d’entreprise quand même ?')) return;
    setWs(null);
    resetCompanyUi();
    ui.picking = true;
    ui.screen = 'login';
    location.hash = '';
    return render();
  },
  'sign-out': async () => {
    const pending = Math.max(cloudState.status.pending || 0, cloud.pendingEverywhere());
    if (
      pending &&
      !confirm(
        `${pending} modification(s) ne sont pas encore enregistrées (cette entreprise ou une autre). Se déconnecter les effacera de ce navigateur. Continuer ?`,
      )
    )
      return;
    // Déconnexion demandée : pas de message « session expirée » à l'événement SIGNED_OUT.
    ui.signingOut = true;
    try {
      await cloud.signOut();
    } finally {
      ui.signingOut = false;
    }
    // Copie de la caisse hors connexion effacée (la file des ventes en attente, elle, est gardée).
    await dropSnapshots([cloudState.meta?.structureId, ...(ui.structures || []).map((s) => s.id)].filter(Boolean));
    Object.assign(cloudState, { session: null, meta: null, outbox: null, synced: null, status: { pending: 0, error: null } });
    setWs(null);
    // Rien de la session précédente ne reste affichable ni réutilisable (brouillons, membres, appareils).
    resetCompanyUi();
    Object.assign(ui, { mfa: null, security: null, structures: null, sessionError: null, sessionExpired: null });
    ui.picking = false;
    ui.ob = freshOnboarding();
    ui.screen = 'login';
    ui.auth = { view: 'login', error: '', info: '', busy: false, email: ui.auth.email };
    $('app-shell').dataset.ready = '';
    location.hash = '';
    return render();
  },
  'sync-retry': async () => {
    // Hors connexion : nouvel essai immédiat (la file réessaie aussi seule, et au retour du réseau).
    return cloudState.outbox?.retryNow();
  },
  'sync-skip': async () => {
    if (!confirm('Écarter cette modification refusée par la base ? Les autres modifications en attente seront enregistrées, puis les données rechargées.'))
      return;
    if (!(await cloudState.outbox.skipRefused())) return;
    await cloudState.outbox.flush();
    if (cloudState.outbox.error) return;
    await openStructure(cloudState.meta.structureId);
    cloudState.status = { pending: 0, error: null };
    render();
    return toast('Modification écartée, données rechargées depuis la base.');
  },
  'sync-reload': async () => {
    if (!confirm('Recharger depuis la base ? Les modifications non enregistrées de ce navigateur seront abandonnées.')) return;
    cloudState.outbox.clear();
    await openStructure(cloudState.meta.structureId);
    cloudState.status = { pending: 0, error: null };
    render();
    return toast('Données rechargées depuis la base.');
  },
};
