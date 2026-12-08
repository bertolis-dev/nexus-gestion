/**
 * Désinscription des alertes quotidiennes par e-mail (page publique, sans compte) : le lien de l'e-mail
 * porte un jeton dans le fragment (#), jamais envoyé dans une adresse ni un journal. La désinscription
 * demande un clic (un logiciel qui ouvre les liens des e-mails pour les analyser ne désinscrit pas) ;
 * elle coupe les alertes de l'entreprise (alerts_unsubscribe, migration 0040). Le dirigeant peut les
 * réactiver dans Paramètres › Alertes par e-mail.
 */

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js?v=f4cf54a';
import { html } from './html.js?v=f4cf54a';

const root = document.getElementById('portal-root');
const token = location.hash.slice(1);
const SERVICE = 'Service momentanément indisponible : réessayez dans quelques minutes.';

async function rpc(fn, args) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || SERVICE);
  return body;
}

function show(content) {
  root.innerHTML = html`<header class="portal-header"><h1>Alertes par e-mail · Nexus Gestion</h1></header>
    ${content}`.s;
}

function ask(error = '') {
  if (!/^[0-9a-f]{64}$/.test(token))
    return show(
      html`<div class="card" role="alert">
        <p style="margin:0">Ce lien est incomplet : ouvrez-le directement depuis l’e-mail d’alerte reçu.</p>
      </div>`,
    );
  show(
    html`<form class="card" data-unsubscribe style="display:flex;flex-direction:column;gap:12px">
      <p style="margin:0">
        Vous recevez chaque matin un récapitulatif des alertes d’une entreprise suivie dans Nexus Gestion (solde bancaire, échéances, factures en retard,
        stock).
      </p>
      ${error ? html`<div class="issues-box" role="alert">${error}</div>` : ''}
      <div><button class="btn btn-primary" type="submit">Ne plus recevoir ces alertes</button></div>
    </form>`,
  );
}

root.addEventListener('submit', async (e) => {
  if (!e.target.matches('[data-unsubscribe]')) return;
  e.preventDefault();
  e.target.querySelector('[type="submit"]').disabled = true;
  try {
    const r = await rpc('alerts_unsubscribe', { p_token: token });
    show(
      html`<div class="card unsubscribe-done" role="status">
        <p style="margin:0">
          C’est fait : les alertes de <strong>${r.company || 'cette entreprise'}</strong> ne vous seront plus envoyées. Le dirigeant peut les réactiver dans
          Paramètres › Alertes par e-mail.
        </p>
      </div>`,
    );
  } catch (err) {
    ask(err.message);
  }
});

ask();
