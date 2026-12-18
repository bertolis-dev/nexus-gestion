/**
 * Identité imprimée de l'émetteur : adresse en trois champs (numéro et rue, code postal, ville),
 * immatriculation (RCS, répertoire des métiers / RNE, ou aucune) et nom d'un entrepreneur individuel.
 *
 * L'adresse complète (« 9 rue Hazard, 77750 Saint-Cyr-sur-Morin ») reste enregistrée dans
 * `address` : tout ce qui la lit (aperçu, PDF, facture électronique qui la redécoupe, page de
 * signature, espace client) continue de fonctionner ; `street`, `postalCode` et `city` servent à la
 * saisie. Une adresse enregistrée d'un seul tenant est découpée au mieux (« 5 chiffres + ville » en fin).
 *
 * Sources : C. com. art. R123-237 (n° SIREN suivi de la mention « RCS » et de la ville du greffe),
 * art. L526-22 et R526-27 (« EI » ou « entrepreneur individuel » accolé au nom), décret n° 98-247
 * (artisans : « RM » et département ; depuis 2023, immatriculation au registre national des entreprises).
 */

import { splitAddress } from './einvoice.js?v=6eebe11';

/** Adresse découpée : champs saisis s'ils existent, sinon `address` redécoupée. */
export function addressParts(entity = {}) {
  if (entity.street || entity.postalCode || entity.city) return { street: entity.street || '', postalCode: entity.postalCode || '', city: entity.city || '' };
  const a = splitAddress(entity.address || '');
  return { street: a.line, postalCode: a.postcode, city: a.city };
}

/** « 9 rue Hazard, 77750 Saint-Cyr-sur-Morin » (parties vides ignorées). */
export function composeAddress({ street = '', postalCode = '', city = '' } = {}) {
  const tail = [String(postalCode).trim(), String(city).trim()].filter(Boolean).join(' ');
  return [String(street).trim(), tail].filter(Boolean).join(', ');
}

/**
 * Contrôle de l'adresse saisie : { field, message } du premier problème, ou null. Code postal à
 * 5 chiffres en France ; ville obligatoire.
 */
export function addressProblem({ street = '', postalCode = '', city = '' } = {}, { country = 'FR', prefix = '' } = {}) {
  if (!String(street).trim())
    return { field: `${prefix}street`, message: 'Indiquez le numéro et la rue : l’adresse est obligatoire sur vos factures et devis.' };
  const cp = String(postalCode).replace(/\s/g, '');
  if ((country || 'FR') === 'FR' && !/^\d{5}$/.test(cp))
    return { field: `${prefix}postalCode`, message: 'Code postal invalide : 5 chiffres pour une adresse en France (exemple : 77750).' };
  if (!cp) return { field: `${prefix}postalCode`, message: 'Indiquez le code postal.' };
  if (!String(city).trim())
    return { field: `${prefix}city`, message: 'Indiquez la ville : elle fait partie de l’adresse obligatoire sur vos factures et devis.' };
  return null;
}

/** Adresse sans code postal ou sans ville (pour la France) : à signaler avant l'émission. */
export function addressIncomplete(entity = {}, country = 'FR') {
  if (!entity.address && !entity.street) return false;
  const p = addressParts(entity);
  if (!p.city) return true;
  return (country || 'FR') === 'FR' && !/^\d{5}$/.test(p.postalCode);
}

// ------------------------------------------------------------------ immatriculation

/** Choix proposés dans Paramètres › Mon entreprise. */
export const REGISTRATION_KINDS = {
  rcs: { label: 'RCS — commerçant ou société (ville du greffe)', place: 'Ville du greffe', placeholder: 'Ex. : Paris' },
  rne: { label: 'Registre national des entreprises (artisan, ex-répertoire des métiers)', place: '', placeholder: '' },
  rm: { label: 'Répertoire des métiers « RM » + département (artisan)', place: 'Département', placeholder: 'Ex. : 77' },
  none: { label: 'Aucune (profession libérale, activité non commerciale) : SIREN seul', place: '', placeholder: '' },
};

/** Texte d'immatriculation enregistré (`registration`, repris sur les pièces émises) d'après le choix. */
export function registrationFromKind(kind, place = '') {
  const p = String(place || '').trim();
  if (kind === 'rcs') return p ? `RCS ${p}` : 'RCS';
  if (kind === 'rm') return p ? `RM ${p}` : 'RM';
  if (kind === 'rne') return 'RNE';
  return '';
}

/** Choix correspondant à une immatriculation enregistrée ({ kind, place }) ; kind null si inconnu. */
export function registrationKindOf(company = {}) {
  if (company.registrationKind && REGISTRATION_KINDS[company.registrationKind])
    return { kind: company.registrationKind, place: company.registrationPlace || '' };
  const r = String(company.registration || '').trim();
  const m = /^(RCS|RM)\b\s*(.*)$/i.exec(r);
  if (m) return { kind: m[1].toLowerCase(), place: m[2].trim() };
  if (/^RNE\b|registre national/i.test(r)) return { kind: 'rne', place: '' };
  return { kind: null, place: '' };
}

/** SIREN lisible : « 732 829 320 ». */
export const formatSiren = (siren) => String(siren || '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');

/**
 * Ligne d'identification imprimée sous l'adresse : « RCS Paris 732 829 320 » (le SIREN y figure),
 * sinon « SIREN 732 829 320 », suivi de « RM 77 » ou « Immatriculé au RNE » pour un artisan.
 * Jamais « RCS » si l'entreprise n'y est pas inscrite.
 */
export function identificationLine(company = {}, lang = 'fr') {
  const siren = formatSiren(company.siren);
  // « Aucune » immatriculation choisie : SIREN seul, même si un ancien texte d'immatriculation traîne.
  const reg = company.registrationKind === 'none' ? '' : String(company.registration || '').trim();
  if (!siren) return reg;
  const rcs = /^RCS\b\s*(.*)$/i.exec(reg);
  if (rcs) return `RCS ${rcs[1].trim()} ${siren}`.replace(/\s+/g, ' ');
  const base = `SIREN ${siren}`;
  if (/^RNE\b/i.test(reg)) return `${base} · ${lang === 'en' ? 'Registered with the RNE' : 'Immatriculé au RNE'}`;
  return reg ? `${base} · ${reg}` : base;
}

/**
 * Nom de l'émetteur en deux parties pour l'en-tête : le nom, et le suffixe « EI » imprimé juste après,
 * plus petit (C. com. art. L526-22 : la mention reste accolée au nom). Le nom déjà suivi de « EI » est
 * séparé de son suffixe ; « … entrepreneur individuel » est gardé tel quel.
 */
export function issuerNameParts(company = {}) {
  const name = String(company.name || '').trim();
  if (company.legalForm !== 'EI' || /entrepreneur individuel/i.test(name)) return { name, suffix: '' };
  const m = /^(.*?)[\s,]*\(?\bEI\)?$/.exec(name);
  return { name: m && m[1] ? m[1] : name, suffix: 'EI' };
}

/**
 * Formulaire « Mon entreprise » → champs enregistrés : adresse découpée et adresse complète composée,
 * immatriculation choisie (choix, lieu) et texte imprimé (`registration`).
 */
export function identityFromForm(f) {
  const street = String(f.street || '').trim();
  const postalCode = String(f.postalCode || '').replace(/\s/g, '');
  const city = String(f.city || '').trim();
  const kind = REGISTRATION_KINDS[f.registrationKind] ? f.registrationKind : null;
  const place = kind === 'rcs' || kind === 'rm' ? String(f.registrationPlace || '').trim() : '';
  return {
    street,
    postalCode,
    city,
    address: composeAddress({ street, postalCode, city }),
    ...(kind ? { registrationKind: kind, registrationPlace: place, registration: registrationFromKind(kind, place) } : {}),
  };
}

// ------------------------------------------------------------------ activité de l'entrepreneur individuel

/** Activité d'un entrepreneur individuel : elle décide du registre où il est immatriculé. */
export const PROFESSIONS = {
  artisan: 'Artisan (registre national des entreprises, ex-répertoire des métiers)',
  commercant: 'Commerçant (registre du commerce et des sociétés)',
  liberal: 'Profession libérale (aucune immatriculation)',
};

/** Immatriculation déduite de l'activité choisie à la création : RNE pour un artisan, aucune pour un libéral. */
export function registrationFromProfession(profession, greffe = '') {
  if (profession === 'artisan') return { registrationKind: 'rne', registrationPlace: '', registration: 'RNE' };
  if (profession === 'liberal') return { registrationKind: 'none', registrationPlace: '', registration: '' };
  const place = String(greffe || '').trim();
  if (profession === 'commercant' && place) return { registrationKind: 'rcs', registrationPlace: place, registration: `RCS ${place}` };
  return {};
}

/**
 * Immatriculation d'un entrepreneur individuel avant d'émettre une facture : { field, message } ou
 * null. Le choix doit être explicite (RCS, RNE / RM, ou « aucune ») ; « aucune » est réservé aux
 * professions libérales ; le RCS s'accompagne de la ville du greffe (C. com. art. R123-237).
 */
export function eiRegistrationProblem(company = {}) {
  if (company.legalForm !== 'EI') return null;
  const { kind, place } = registrationKindOf(company);
  const field = 'company.registration';
  const where = 'Paramètres › Mon entreprise';
  if (!kind)
    return {
      field,
      message: `Précisez votre immatriculation (${where}) : RCS pour un commerçant, registre national des entreprises pour un artisan, ou « aucune » pour une profession libérale.`,
    };
  if (kind === 'none' && (company.profession === 'artisan' || company.profession === 'commercant'))
    return {
      field,
      message: `Vous êtes ${company.profession === 'artisan' ? 'artisan' : 'commerçant'} : votre immatriculation (${company.profession === 'artisan' ? 'registre national des entreprises ou RM' : 'RCS et ville du greffe'}) doit figurer sur vos factures (${where}). « Aucune » est réservé aux professions libérales.`,
    };
  if (kind === 'rcs' && !place) return { field, message: `Indiquez la ville du greffe de votre immatriculation au RCS (${where}).` };
  return null;
}
