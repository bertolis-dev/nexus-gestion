/** Guide — suite des thèmes « Comment faire ? » (fichier découpé pour rester sous 600 lignes). */

import { etapes, p } from './screens.js?v=8ce4c17';

export const THEMES_SUITE = [
  {
    id: 'faire-declarations',
    titre: 'TVA et URSSAF',
    icone: 'percent',
    intro: p('Déclarer sans erreur et payer à temps.'),
    entrees: [
      {
        id: 't-declarer',
        q: 'Comment déclarer ma TVA ?',
        vue: 'tva',
        pour: 'tva',
        mots: 'declaration ca3 ca12 impots',
        r: etapes(
          'Écran <strong>TVA</strong> : choisissez la période à déclarer (l’Accueil vous prévient avant l’échéance).',
          'Recopiez les montants case par case sur votre espace professionnel impots.gouv.fr.',
          'Revenez dans Nexus et cliquez sur <strong>Valider la déclaration</strong>.',
        ),
      },
      {
        id: 'u-declarer',
        q: 'Comment déclarer mon chiffre d’affaires à l’URSSAF ?',
        vue: 'urssaf',
        pour: 'micro',
        mots: 'urssaf declaration micro chiffre affaires cotisations',
        r: etapes(
          'Écran <strong>URSSAF et seuils</strong> : cliquez sur <strong>Déclarer</strong> sur la période concernée.',
          'Copiez le montant et déclarez-le sur votre espace URSSAF.',
          'Reportez dans Nexus les cotisations calculées par l’URSSAF et enregistrez.',
        ),
      },
    ],
  },
  {
    id: 'faire-cloture',
    titre: 'Fin d’exercice',
    icone: 'lock',
    pour: 'societe',
    intro: p('Préparer la clôture et transmettre le dossier à votre expert-comptable.'),
    entrees: [
      {
        id: 'c-preparer',
        q: 'Comment préparer ma clôture ?',
        vue: 'cloture',
        mots: 'cloture fin exercice bilan check list',
        r: p(
          'Ouvrez <strong>Préparer ma clôture</strong> (<strong>Clôture</strong> en mode avancé) et suivez la check-list point par point : chaque point non fait ouvre l’écran qui permet de le régler (transactions à justifier, TVA à valider, créances anciennes…).',
        ),
      },
      {
        id: 'c-dossier',
        q: 'Comment envoyer mon dossier à l’expert-comptable ?',
        vue: 'cloture',
        mots: 'dossier zip expert comptable fec balance grand livre',
        r: p(
          'Bouton <strong>Dossier pour l’expert-comptable (ZIP)</strong> de l’écran Clôture : FEC, balance, grand livre et check-list en un seul fichier, à lui transmettre. Le FEC n’y figure que si toutes les écritures sont validées.',
        ),
      },
    ],
  },
  {
    id: 'faire-compte',
    titre: 'Compte et sécurité',
    icone: 'shield',
    intro: p('Votre connexion, vos accès et vos e-mails.'),
    entrees: [
      {
        id: 's-double',
        q: 'Pourquoi un code à chaque connexion ?',
        mots: 'double authentification code application connexion securite',
        r: p(
          'Vos comptes sont protégés par la <strong>double authentification</strong> : en plus du mot de passe, un code de votre application d’authentification. Ajoutez un second appareil de secours dans Paramètres → Connexion et sécurité, pour ne jamais être bloqué.',
        ),
      },
      {
        id: 's-emails',
        q: 'Mes factures partent-elles vraiment par e-mail ?',
        mots: 'email mail envoi test brevo domaine spf dkim dmarc',
        r: p(
          'Oui, quand l’envoi est en service : Paramètres → Relances clients indique son état, <strong>M’envoyer un e-mail de test</strong> vérifie qu’un message arrive et <strong>Vérifier mon domaine d’envoi</strong> contrôle les réglages DNS (SPF, DKIM, DMARC). Les réponses de vos clients arrivent dans votre boîte e-mail.',
        ),
      },
      {
        id: 's-conformite',
        q: 'Nexus respecte-t-il les règles des logiciels de comptabilité ?',
        mots: 'conformite inalterabilite securisation conservation archivage controle fiscal loi anti fraude',
        r: p(
          'Oui pour les quatre conditions demandées : <strong>inaltérabilité</strong> (une écriture validée ou une facture émise ne se modifie plus ; on corrige par une nouvelle écriture ou un avoir), <strong>sécurisation</strong> (journal d’audit chaîné, double authentification), <strong>conservation</strong> (données gardées par exercice, exercices clos en lecture seule) et <strong>archivage</strong> (FEC, dossier de clôture, export complet). La page « Conformité » du site les détaille.',
        ),
      },
      {
        id: 's-recharger',
        q: 'Une modification n’apparaît pas, ou l’application semble ancienne',
        mots: 'mise a jour recharger synchronisation version probleme',
        r: p(
          'Cliquez sur le bouton <strong>Mettre à jour</strong> (les deux flèches, en haut à droite) : il recharge vos données et la dernière version de l’application. En bas du menu, « Toutes les modifications sont enregistrées » confirme que tout est bien parti.',
        ),
      },
    ],
  },
];
