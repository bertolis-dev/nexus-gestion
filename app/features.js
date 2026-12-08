/**
 * Pages « Fonctionnalités » du site public (une page par carte de la page d'accueil).
 * Les captures (app/features/*.webp) sont prises sur la démonstration par scripts/screenshots.mjs :
 * relancer ce script après toute évolution visible d'un écran.
 * Règle de rédaction : ne décrire que ce que l'application fait réellement aujourd'hui ; ce qui
 * dépend d'un partenaire pas encore branché est annoncé comme tel.
 */
import factures from './site/pages/factures.js?v=f4cf54a';
import devis from './site/pages/devis.js?v=f4cf54a';
import banque from './site/pages/banque.js?v=f4cf54a';
import depenses from './site/pages/depenses.js?v=f4cf54a';
import tva from './site/pages/tva.js?v=f4cf54a';
import micro from './site/pages/micro.js?v=f4cf54a';
import relances from './site/pages/relances.js?v=f4cf54a';
import compta from './site/pages/compta.js?v=f4cf54a';
import cloture from './site/pages/cloture.js?v=f4cf54a';
import securite from './site/pages/securite.js?v=f4cf54a';
import conformite from './site/pages/conformite.js?v=f4cf54a';
import pilotage from './site/pages/pilotage.js?v=f4cf54a';

/** Ordre d'affichage sur la page d'accueil. */
export const FEATURE_PAGES = [factures, devis, banque, depenses, tva, micro, relances, compta, cloture, pilotage, securite, conformite];

export const featureBySlug = (slug) => FEATURE_PAGES.find((f) => f.slug === slug);
