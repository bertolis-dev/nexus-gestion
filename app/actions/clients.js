/**
 * Actions de l'écran « Clients ».
 */

import { COUNTRY_ERROR, countryCode, importClientsCsv } from '../../core/clients.js?v=db4e67d';
import { decodeStatement } from '../../core/bank-import.js?v=db4e67d';
import { isValidSiren } from '../../core/invoices.js?v=db4e67d';
import { addressParts, addressProblem, composeAddress } from '../../core/company-identity.js?v=db4e67d';
import { lookupSiren } from '../company-lookup.js?v=db4e67d';
import { render } from '../render.js?v=db4e67d';
import { ui, ws } from '../state.js?v=db4e67d';
import { save, toast } from '../store.js?v=db4e67d';

/** Enregistrement de la fiche (création ou modification). */
export function clientSubmit(f) {
  const name = (f.name || '').trim();
  const siren = (f.siren || '').replace(/\s/g, '');
  const email = (f.email || '').trim();
  // Code ISO 3166-1 alpha-2 vérifié : « ZZ » ou « F » seraient classés hors UE (TVA supprimée sans prévenir).
  const country = countryCode(f.country);
  if (!name) return toast('Indiquez le nom du client.', true);
  if (!country) return toast(COUNTRY_ERROR(f.country), true);
  if (siren && !isValidSiren(siren)) return toast('Ce SIREN ne semble pas valide : vérifiez les 9 chiffres.', true);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Cette adresse e-mail ne semble pas valide.', true);
  // Adresse en trois champs : contrôlée dès qu'elle est commencée (code postal à 5 chiffres en France, ville).
  const parts = { street: (f.street || '').trim(), postalCode: (f.postalCode || '').replace(/\s/g, ''), city: (f.city || '').trim() };
  const problem = parts.street || parts.postalCode || parts.city ? addressProblem(parts, { country }) : null;
  if (problem) return toast(problem.message.replace('vos factures et devis', 'les factures et devis de ce client'), true);
  const data = {
    name,
    type: f.type === 'B2C' ? 'B2C' : 'B2B',
    siren,
    email,
    ...parts,
    address: composeAddress(parts),
    country,
    vatNumber: (f.vatNumber || '').replace(/\s/g, '').toUpperCase(),
    // Langue des documents : seulement l'anglais est enregistré (le français est la valeur par défaut).
    lang: f.lang === 'en' ? 'en' : undefined,
  };
  const existing = f.id && ws.clients.find((c) => c.id === f.id);
  const duplicate = ws.clients.find((c) => c.id !== f.id && ((siren && c.siren === siren) || c.name.trim().toLowerCase() === name.toLowerCase()));
  if (duplicate) return toast(`Un client « ${duplicate.name} » existe déjà${siren && duplicate.siren === siren ? ' avec ce SIREN' : ''}.`, true);
  const client = ws.saveClient(existing ? { ...data, id: existing.id } : data);
  ui.clientDraft = null;
  save();
  if (existing) {
    render();
    return toast('Fiche du client enregistrée.');
  }
  location.hash = `#/clients/${client.id}`;
  toast(`Client « ${client.name} » créé.`);
}

/** Fichier de clients choisi : aperçu avant import. */
export async function readClientsFile(file) {
  try {
    const text = decodeStatement(new Uint8Array(await file.arrayBuffer()));
    ui.clientImport = { fileName: file.name, ...importClientsCsv(text, ws.clients) };
  } catch (err) {
    toast(`Fichier illisible : ${err.message}`, true);
  }
  render();
}

export const actionsTable = {
  'clients-import-confirm': async () => {
    const list = ui.clientImport?.clients || [];
    for (const c of list) ws.saveClient(c);
    ui.clientImport = null;
    save();
    render();
    toast(`${list.length} client${list.length > 1 ? 's' : ''} ajouté${list.length > 1 ? 's' : ''}.`);
  },
  'clients-file-pick': async () => {
    document.querySelector('[data-action="clients-file"]')?.click();
  },
  'clients-import-cancel': async () => {
    ui.clientImport = null;
    render();
  },
  /** Facture ou devis pour ce client : le formulaire s'ouvre avec le client déjà choisi. */
  'client-new-doc': async ({ id, index }) => {
    if (ui.draft?.lines?.some((l) => l.label || l.unitPrice) && !confirm('Une facture est en cours de saisie. L’abandonner pour en créer une pour ce client ?'))
      return;
    ui.draft = null;
    ui.presetClientId = id;
    location.hash = index === 'quote' ? '#/ventes/nouveau-devis' : '#/ventes/nouvelle';
  },
  /** « Remplir » : nom et adresse repris de l'annuaire des entreprises à partir du SIREN saisi. */
  'client-form-lookup': async ({ el }) => {
    const form = el.closest('form');
    const siren = form.siren.value.replace(/\s/g, '');
    if (!isValidSiren(siren)) return toast('Ce SIREN ne semble pas valide.', true);
    try {
      const { warning: _warning, ...found } = await lookupSiren(siren);
      if (found.name) form.name.value = found.name;
      if (found.address) {
        const a = addressParts({ address: found.address });
        form.street.value = a.street;
        form.postalCode.value = a.postalCode;
        form.city.value = a.city;
      }
      form.type.value = 'B2B';
      toast('Nom et adresse repris de l’annuaire des entreprises.');
    } catch (err) {
      toast(err.message, true);
    }
  },
};
