/**
 * Paramètres › Relances clients : « Vérifier mon domaine d'envoi ». Le DNS public est lu en HTTPS
 * (Google Public DNS, réponse JSON ; seul le nom de domaine est transmis, jamais l'adresse complète) et
 * analysé par core/email-dns.js : SPF, signature DKIM de Brevo, DMARC, avec la ligne à recopier chez
 * l'hébergeur du domaine. Aucune modification n'est faite : c'est un contrôle en lecture seule.
 */

import { html, raw } from '../html.js?v=8ce4c17';
import { render } from '../render.js?v=8ce4c17';
import { toast } from '../store.js?v=8ce4c17';
import { cloudState, ui } from '../state.js?v=8ce4c17';
import { LEVEL_ICONS, diagnoseDomain, dnsNames, isDomain, parseDohAnswer, senderDomain } from '../../core/email-dns.js?v=8ce4c17';

// Origine ajoutée au connect-src de la politique de sécurité (app/index.html).
const DOH = 'https://dns.google/resolve';

/** Réponse lue pour un nom (enregistrements TXT, CNAME suivis), ou null si le service n'a pas répondu. */
async function lookup(name) {
  try {
    const r = await fetch(`${DOH}?name=${encodeURIComponent(name)}&type=TXT`, { cache: 'no-store' });
    return r.ok ? parseDohAnswer(await r.json()) : null;
  } catch {
    return null;
  }
}

/** Diagnostic du domaine : les cinq noms interrogés en parallèle. */
export async function checkDomain(domain) {
  const entries = await Promise.all(Object.entries(dnsNames(domain)).map(async ([key, name]) => [key, await lookup(name)]));
  return diagnoseDomain(domain, Object.fromEntries(entries));
}

const LEVEL_WORDS = { ok: 'bon', warn: 'à surveiller', error: 'à corriger' };

function fixBlock(fix) {
  return html`<div class="dns-fix" style="display:flex;flex-direction:column;gap:4px;margin-top:6px">
    <span class="text-muted" style="font-size:13px"
      >Chez votre hébergeur (OVH : Noms de domaine › votre domaine › Zone DNS),
      ${
        fix.host
          ? html`ajoutez un enregistrement TXT de sous-domaine « ${fix.host} »`
          : html`modifiez l’enregistrement TXT (ou SPF) existant, sous-domaine vide,`
      }
      avec la valeur :</span
    >
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      <code
        class="dns-fix-value"
        style="padding:4px 8px;border-radius:6px;background:var(--color-chip-bg);color:var(--color-text-strong);overflow-wrap:anywhere"
        >${fix.value}</code
      >
      <button class="btn btn-secondary btn-sm" type="button" data-action="dns-fix-copy" data-value="${fix.value}">Copier</button>
    </div>
  </div>`;
}

function results(c) {
  if (c.busy) return html`<p class="text-muted" style="margin:0" role="status">Lecture du DNS de ${c.domain}…</p>`;
  if (!c.result) return '';
  const { domain, checks, level } = c.result;
  return html`<div class="dns-results" role="status" style="display:flex;flex-direction:column;gap:8px">
    <strong
      >${
        level === 'ok'
          ? `${domain} : tout est en place pour l’envoi par Nexus.`
          : level === 'error'
            ? `${domain} : à corriger pour que vos factures arrivent.`
            : `${domain} : quelques points à surveiller.`
      }</strong
    >
    <ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px">
      ${checks.map(
        (k) =>
          html`<li class="dns-check-${k.key}" data-level="${k.level}">
            <span aria-hidden="true">${LEVEL_ICONS[k.level]}</span> <strong>${k.label}</strong> <span class="visually-hidden">(${LEVEL_WORDS[k.level]})</span> :
            ${k.text} ${k.fix ? fixBlock(k.fix) : ''}
          </li>`,
      )}
    </ul>
    ${
      level === 'ok'
        ? ''
        : html`<p class="text-muted" style="margin:0;font-size:13px">Une modification du DNS met de quelques minutes à quelques heures à s’appliquer.</p>`
    }
  </div>`;
}

/** Bloc « Vérifier mon domaine d'envoi » (domaine de l'adresse d'expédition, modifiable). */
export function domainCheckBlock() {
  const c = ui.dnsCheck || {};
  const domain = c.domain ?? senderDomain(cloudState.emailStatus?.sender);
  return html`<form data-form="email-dns-check" style="display:flex;flex-direction:column;gap:10px">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
      <label style="display:flex;flex-direction:column;gap:4px;font-size:13px"
        >Domaine d’envoi
        <input class="input" name="domain" value="${domain}" placeholder="mondomaine.fr" autocomplete="off" spellcheck="false" style="min-width:200px"
      /></label>
      <button class="btn btn-secondary btn-sm" type="submit" ${c.busy ? raw('disabled aria-busy="true"') : ''}>Vérifier mon domaine d’envoi</button>
    </div>
    ${results(c)}
  </form>`;
}

/** Actions : data-action → fonction. */
export const actionsTable = {
  'dns-fix-copy': async ({ el }) => {
    try {
      await navigator.clipboard.writeText(el.dataset.value);
      toast('Copié : collez la valeur chez votre hébergeur.');
    } catch {
      toast('Copie impossible : sélectionnez la valeur et copiez-la (Ctrl+C).', true);
    }
  },
};

if (typeof document !== 'undefined')
  document.addEventListener('submit', async (e) => {
    const form = e.target;
    if (form.dataset?.form !== 'email-dns-check') return;
    e.preventDefault();
    const domain = String(new FormData(form).get('domain') || '')
      .trim()
      .toLowerCase()
      .replace(/^.*@/, '');
    if (!isDomain(domain)) return toast('Indiquez un nom de domaine, par exemple mondomaine.fr.', true);
    if (ui.dnsCheck?.busy) return;
    ui.dnsCheck = { domain, busy: true };
    render();
    const result = await checkDomain(domain);
    if (ui.dnsCheck?.domain === domain) ui.dnsCheck = { domain, result };
    render();
  });
