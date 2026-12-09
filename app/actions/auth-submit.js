/**
 * Formulaires de connexion : connexion, création de compte, mot de passe oublié, nouvel e-mail de
 * confirmation, nouveau mot de passe, code de double authentification.
 */

import * as cloud from '../cloud.js?v=bf23008';
import { render } from '../render.js?v=bf23008';
import { cloudState, ui } from '../state.js?v=bf23008';
import { toast } from '../store.js?v=bf23008';
import { enterAccount } from '../sync-ui.js?v=bf23008';

const AUTH_FORMS = ['login', 'signup', 'forgot', 'resend', 'new-password'];

/** Après un échec, le mot de passe saisi est remis dans le champ (il n'est gardé nulle part ailleurs). */
function keepPassword(password) {
  const input = document.querySelector('#login-root [name="password"]');
  if (input && password) input.value = password;
}

export async function authSubmit(kind, f) {
  if (kind === 'mfa') {
    // Appareil choisi gardé (plusieurs applications enregistrées) : un code refusé ne le remet pas au premier.
    ui.mfa = { ...ui.mfa, factorId: f.factor || ui.mfa.factorId, busy: true, error: '' };
    render();
    try {
      await cloud.mfaVerify(ui.mfa.factorId, f.code);
    } catch (err) {
      ui.mfa = { ...ui.mfa, busy: false, error: cloud.friendly(err) };
      ui.focusTarget = '#f-mfa';
      return render();
    }
    ui.mfa = null;
    // Code accepté : l'ouverture du compte qui échoue affiche sa propre erreur (pas un « code refusé »).
    return enterAccount();
  }
  if (!AUTH_FORMS.includes(kind)) return;
  const a = ui.auth;
  Object.assign(a, { busy: true, error: '', info: '', email: f.email || a.email });
  render();
  try {
    if (kind === 'login') {
      cloudState.session = (await cloud.signIn(f.email, f.password, f.remember === 'on')).session;
      a.busy = false;
      return await enterAccount();
    }
    if (kind === 'signup') {
      const res = await cloud.signUp(f.email, f.password);
      if (res.session) {
        cloudState.session = res.session;
        a.busy = false;
        return await enterAccount();
      }
      Object.assign(a, {
        view: 'login',
        info: `Compte créé pour ${f.email}. Vérifiez votre boîte mail et cliquez sur le lien de confirmation avant de vous connecter.`,
      });
    }
    if (kind === 'forgot') {
      await cloud.resetPassword(f.email);
      a.info = 'Si un compte existe pour cette adresse, un lien de réinitialisation vient de vous être envoyé.';
    }
    if (kind === 'resend') {
      await cloud.resendConfirmation(f.email);
      Object.assign(a, { view: 'login', info: `Un nouvel email de confirmation a été envoyé à ${f.email}. Le lien est valable une heure.` });
    }
    if (kind === 'new-password') {
      await cloud.updatePassword(f.password);
      a.view = 'login';
      a.busy = false;
      toast('Mot de passe modifié.');
      return await enterAccount();
    }
  } catch (err) {
    a.error = cloud.friendly(err);
    // Échec : focus sur le mot de passe (à corriger le plus souvent), ou sur l'e-mail s'il n'y en a pas.
    ui.focusTarget = f.password !== undefined ? '[name="password"]' : '[name="email"]';
    a.busy = false;
    render();
    return keepPassword(f.password);
  }
  a.busy = false;
  render();
}
