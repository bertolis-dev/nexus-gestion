/**
 * Pages « Fonctionnalités » du site public (une page par carte de la page d'accueil).
 * Les captures (app/features/*.webp) sont prises sur la démonstration par scripts/screenshots.mjs :
 * relancer ce script après toute évolution visible d'un écran.
 * Règle de rédaction : ne décrire que ce que l'application fait réellement aujourd'hui ; ce qui
 * dépend d'un partenaire pas encore branché est annoncé comme tel.
 */
import factures from './site/pages/factures.js?v=db4e67d';
import devis from './site/pages/devis.js?v=db4e67d';
import banque from './site/pages/banque.js?v=db4e67d';
import depenses from './site/pages/depenses.js?v=db4e67d';
import tva from './site/pages/tva.js?v=db4e67d';
import micro from './site/pages/micro.js?v=db4e67d';
import relances from './site/pages/relances.js?v=db4e67d';
import compta from './site/pages/compta.js?v=db4e67d';
import cloture from './site/pages/cloture.js?v=db4e67d';
import securite from './site/pages/securite.js?v=db4e67d';
import conformite from './site/pages/conformite.js?v=db4e67d';
import pilotage from './site/pages/pilotage.js?v=db4e67d';

/** Ordre d'affichage sur la page d'accueil. */
export const FEATURE_PAGES = [factures, devis, banque, depenses, tva, micro, relances, compta, cloture, pilotage, securite, conformite];

export const featureBySlug = (slug) => FEATURE_PAGES.find((f) => f.slug === slug);
