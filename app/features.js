/**
 * Pages « Fonctionnalités » du site public (une page par carte de la page d'accueil).
 * Les captures (app/features/*.webp) sont prises sur la démonstration par scripts/screenshots.mjs :
 * relancer ce script après toute évolution visible d'un écran.
 * Règle de rédaction : ne décrire que ce que l'application fait réellement aujourd'hui ; ce qui
 * dépend d'un partenaire pas encore branché est annoncé comme tel.
 */
import factures from './site/pages/factures.js?v=8e8392e';
import devis from './site/pages/devis.js?v=8e8392e';
import banque from './site/pages/banque.js?v=8e8392e';
import depenses from './site/pages/depenses.js?v=8e8392e';
import tva from './site/pages/tva.js?v=8e8392e';
import micro from './site/pages/micro.js?v=8e8392e';
import relances from './site/pages/relances.js?v=8e8392e';
import compta from './site/pages/compta.js?v=8e8392e';
import cloture from './site/pages/cloture.js?v=8e8392e';
import securite from './site/pages/securite.js?v=8e8392e';
import conformite from './site/pages/conformite.js?v=8e8392e';
import pilotage from './site/pages/pilotage.js?v=8e8392e';

/** Ordre d'affichage sur la page d'accueil. */
export const FEATURE_PAGES = [factures, devis, banque, depenses, tva, micro, relances, compta, cloture, pilotage, securite, conformite];

export const featureBySlug = (slug) => FEATURE_PAGES.find((f) => f.slug === slug);
