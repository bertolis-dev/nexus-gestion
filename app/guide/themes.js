/**
 * Guide — « Comment faire ? » : les démarches courantes, pas à pas. Chaque question est retrouvable par
 * la recherche ; `vue` ajoute un bouton qui ouvre l'écran concerné ; `pour` limite au profil
 * (« micro » ou « societe ») et `avance` au mode avancé.
 */

import { capture, etapes, p } from './screens.js?v=8e8392e';

export const THEMES = [
  {
    id: 'faire-facturer',
    titre: 'Facturer',
    icone: 'receipt',
    intro: p('Créer une facture conforme, l’envoyer, suivre son paiement et relancer.'),
    entrees: [
      {
        id: 'f-creer',
        q: 'Comment créer et envoyer une facture ?',
        vue: 'ventes',
        mots: 'nouvelle facture emettre envoyer client',
        r:
          etapes(
            'Ouvrez <strong>Factures</strong> et cliquez sur <strong>Créer une facture</strong>.',
            'Choisissez le client (ou créez-le), puis ajoutez les lignes : désignation, quantité, prix HT, TVA et nature (service ou bien).',
            'Cliquez sur <strong>Émettre et envoyer au client</strong> : la facture reçoit son numéro et part par e-mail avec le PDF joint.',
          ) + p('Pour la garder en brouillon, utilisez <strong>Enregistrer le brouillon</strong> : vous l’émettrez plus tard depuis sa fiche.'),
      },
      {
        id: 'f-remise',
        q: 'Comment faire une remise sur une ligne ?',
        mots: 'reduction rabais pourcentage',
        r: p(
          'Dans le formulaire de facture, remplissez la case <strong>Remise</strong> de la ligne en pourcentage (par exemple 10). Le total se recalcule aussitôt et la remise est imprimée sous la désignation, sur le PDF.',
        ),
      },
      {
        id: 'f-catalogue',
        q: 'Comment retrouver mes prestations habituelles avec leur prix ?',
        mots: 'catalogue article prestation prix',
        r: p(
          'Enregistrez-les dans <strong>Paramètres → Prestations et articles</strong>. Dans une facture, commencez à taper la désignation : Nexus la propose et remplit le prix et la TVA.',
        ),
      },
      {
        id: 'f-acompte',
        q: 'Comment facturer un acompte puis le solde ?',
        mots: 'acompte avance solde finale',
        r: etapes(
          'Écran Factures : bouton <strong>Facture d’acompte</strong>, puis émettez-la.',
          'À la fin, créez la facture finale du montant total : cochez l’acompte proposé, il est déduit automatiquement du net à payer.',
        ),
      },
      {
        id: 'f-avoir',
        q: 'Comment annuler ou corriger une facture émise ?',
        mots: 'annuler corriger erreur avoir rembourser',
        r: p(
          'Une facture émise ne se modifie pas. Ouvrez sa fiche et créez un <strong>avoir</strong> (total ou partiel), puis refaites une facture juste si besoin. Un avoir ne peut pas dépasser ce qui reste à créditer.',
        ),
      },
      {
        id: 'f-devis',
        q: 'Comment faire un devis et le transformer en facture ?',
        vue: 'ventes',
        mots: 'devis proposition accepte transformer',
        r:
          capture('devis-detail', 'Fiche d’un devis avec le bouton Transformer en facture') +
          p(
            'Créez un devis avec le bouton <strong>Créer un devis</strong> de l’écran Factures. Quand le client l’accepte, ouvrez-le et cliquez sur <strong>Transformer en facture</strong> : un brouillon de facture reprend les mêmes lignes.',
          ),
      },
      {
        id: 'f-devis-mentions',
        q: 'Quelles mentions mettre sur un devis ?',
        vue: 'ventes',
        mots: 'mentions obligatoires devis legal validite paiement assurance retractation gratuit ei rcs rm siren',
        r:
          p(
            'Nexus imprime automatiquement votre identité (nom, « EI » accolé au nom d’un entrepreneur individuel, adresse, SIREN et immatriculation RCS ou RM / RNE), le client, la date, la durée de validité, le détail chiffré (quantités, prix unitaires, total HT, TVA ou mention de franchise, TTC) et la zone « Bon pour accord ».',
          ) +
          etapes(
            'Paramètres › Mon entreprise : adresse en trois champs (rue, code postal, ville) et immatriculation.',
            'Paramètres › Conditions de vente : conditions de paiement, acompte, devis gratuit ou payant, frais de déplacement, assurance professionnelle si vous êtes artisan du bâtiment, CGV.',
            'Sur le devis : date de début ou délai d’exécution ; pour un particulier démarché chez lui, « Vente hors établissement » ajoute l’information sur le droit de rétractation de 14 jours et le formulaire.',
          ) +
          p(
            'Avant l’émission, un encadré signale ce qui manque pour votre profil, sans bloquer. Ces repères ne prétendent pas à l’exhaustivité : faites relire vos documents par un professionnel en cas de doute.',
          ),
      },
      {
        id: 'f-couleur',
        q: 'Comment mettre mes devis et factures à ma couleur ?',
        vue: 'ventes',
        mots: 'couleur couleurs personnaliser devis facture pdf charte graphique apparence bleu vert bordeaux violet',
        r: etapes(
          'Paramètres › <strong>Conditions de vente</strong> → <strong>Couleur par défaut des devis et factures</strong> : choisissez une pastille et enregistrez ; elle s’applique aux nouvelles pièces.',
          'Pour une pièce en particulier : pastilles dans le formulaire (rubrique Document) ou sur sa fiche, même après l’émission. L’aperçu change aussitôt ; PDF, impression, page de signature et e-mail au client suivent.',
          'Les couleurs proposées restent toujours lisibles (bandeau du tableau, titre, nom et total), à l’écran comme imprimées. La couleur ne change ni le contenu de la pièce émise, ni la facture électronique jointe, ni l’empreinte d’un devis signé.',
        ),
      },
      {
        id: 'f-anglais',
        q: 'Comment facturer un client étranger en anglais ?',
        vue: 'clients',
        mots: 'anglais english langue etranger invoice quote reverse charge autoliquidation',
        r: etapes(
          'Fiche du client : <strong>Langue des factures et devis</strong> → Anglais (et son pays, son numéro de TVA s’il est dans l’UE).',
          'Ses devis et factures s’impriment en anglais : « Invoice », « Due date », « VAT », et les mentions traduites (« Reverse charge – Article 196 of Directive 2006/112/EC », pénalités et indemnité de 40 €).',
          'La langue se change aussi pièce par pièce dans le formulaire. La facture électronique jointe garde les mentions françaises.',
        ),
      },
      {
        id: 'f-bons',
        q: 'Comment faire un bon de commande, un bon de livraison, puis la facture ?',
        vue: 'ventes',
        mots: 'bon de commande bon de livraison bc bl commande livraison partielle',
        r: etapes(
          'Factures → onglet <strong>Commandes et livraisons</strong> → <strong>Créer un bon de commande</strong> (reçu du client ou émis, avec sa référence de commande).',
          'À chaque livraison, <strong>Créer le bon de livraison</strong> : les quantités restant à livrer sont proposées ; il s’imprime sans les prix.',
          '<strong>Transformer en facture</strong> depuis le bon de commande ou un bon de livraison : les lignes et les références sont reprises.',
        ),
      },
      {
        id: 'f-recurrente',
        q: 'Comment facturer automatiquement chaque mois ?',
        mots: 'recurrente abonnement mensuel automatique',
        r:
          capture('recurrentes', 'Onglet Récurrentes : modèles de factures avec leur fréquence') +
          p(
            'Onglet <strong>Récurrentes</strong> de l’écran Factures : bouton <strong>Nouvelle facture récurrente</strong> (client, prestation, fréquence). Les factures sont préparées en brouillon à chaque échéance, ou émises automatiquement si vous cochez l’option.',
          ),
      },
      {
        id: 'f-relance',
        q: 'Comment relancer un client qui n’a pas payé ?',
        vue: 'ventes',
        mots: 'relance impaye retard rappel',
        r:
          capture('relance', 'Fiche d’une facture en retard avec le bouton de relance') +
          p(
            'L’Accueil propose la relance au bon moment (3, 15 et 30 jours de retard). Ouvrez la facture et cliquez sur <strong>Relancer le client</strong>. Les textes se modifient dans Paramètres → Relances clients, où vous pouvez aussi activer les relances automatiques.',
          ),
      },
      {
        id: 'f-reception',
        q: 'Dois-je recevoir mes factures fournisseurs par une plateforme agréée ?',
        mots: 'plateforme agreee reception obligation septembre 2026 facture electronique pa',
        r: p(
          'Oui : depuis le 1er septembre 2026, toute entreprise doit pouvoir <strong>recevoir</strong> ses factures électroniques par une plateforme agréée (l’émission devient obligatoire pour les TPE en septembre 2027). Choisissez-en une : plusieurs proposent une offre gratuite, souvent votre banque. Téléchargez ensuite les factures reçues (XML ou PDF Factur-X) et importez-les dans <strong>Dépenses</strong> → « Importer des factures reçues » : Nexus les enregistre toutes seules.',
        ),
      },
      {
        id: 'f-electronique',
        q: 'Mes factures sont-elles prêtes pour la facturation électronique ?',
        mots: 'facture electronique factur x plateforme agreee depot 2027',
        r: p(
          'Oui : chaque facture contient les nouvelles mentions obligatoires et se télécharge en PDF Factur-X (la facture électronique est jointe au PDF). Le mode <strong>dépôt</strong> prépare vos factures pour la plateforme agréée que vous utilisez (souvent gratuite avec votre banque ou votre logiciel), et vous importez dans Dépenses celles que vous y recevez.',
        ),
      },
    ],
  },
  {
    id: 'faire-pilotage',
    titre: 'Piloter son activité',
    icone: 'trendingUp',
    intro: p('Anticiper vos échéances, suivre votre budget, facturer votre temps et partager vos documents avec vos clients.'),
    entrees: [
      {
        id: 'p-echeances',
        q: 'Quelles sont mes prochaines échéances fiscales ?',
        vue: 'pilotage',
        mots: 'echeance calendrier fiscal impot cfe liasse das2 date limite agenda ics',
        r: p(
          'Écran <strong>Pilotage</strong>, onglet Échéances : les 12 prochains mois, avec le montant estimé quand Nexus peut le calculer (impôt sur les sociétés). Celles des 15 prochains jours sont aussi dans « À faire ». <strong>Télécharger pour mon agenda (.ics)</strong> les ajoute à Google Agenda ou Outlook, TVA et URSSAF comprises, avec un rappel 7 jours avant et la veille.',
        ),
      },
      {
        id: 'p-alertes',
        q: 'Comment être prévenu par e-mail (trésorerie, échéances, impayés, stock) ?',
        vue: 'parametres',
        mots: 'alerte email mail recapitulatif solde seuil tresorerie echeance impaye retard stock desinscription',
        r: p(
          'Paramètres → <strong>Alertes par e-mail</strong> : cochez « Recevoir le récapitulatif quotidien » et choisissez ce qui vous intéresse — solde bancaire sous un seuil, échéance fiscale ou sociale dans les 7 jours, facture client en retard de plus de N jours au-dessus d’un montant, article sous son seuil de stock. Chaque matin, un seul e-mail part s’il y a du nouveau (un point déjà signalé n’est pas répété), à l’adresse de votre compte ou celle que vous indiquez. <strong>Aperçu du récapitulatif</strong> montre l’e-mail tel qu’il partirait ; chaque e-mail contient un lien de désinscription.',
        ),
      },
      {
        id: 'p-budget',
        q: 'Comment fixer et suivre mon budget ?',
        vue: 'pilotage',
        mots: 'budget objectif previsionnel realise',
        r: etapes(
          'Ouvrez <strong>Pilotage</strong>, onglet <strong>Budget</strong>.',
          'Saisissez les montants HT de l’année par rubrique, puis <strong>Enregistrer le budget</strong>.',
          'Le tableau compare ensuite le réalisé au budget et à ce qui était prévu à la date du jour.',
        ),
      },
      {
        id: 'p-remuneration',
        q: 'Vaut-il mieux me verser un salaire ou des dividendes ?',
        vue: 'pilotage',
        pour: 'societe',
        mots: 'salaire dividendes remuneration dirigeant simulateur',
        r: p(
          'Onglet <strong>Salaire ou dividendes</strong> de l’écran Pilotage : indiquez le bénéfice avant rémunération, Nexus compare cinq répartitions et indique la plus favorable. C’est une estimation par taux moyens : décidez avec votre expert-comptable (le salaire ouvre aussi des droits à la retraite).',
        ),
      },
      {
        id: 'p-temps',
        q: 'Comment noter mon temps et le facturer ?',
        vue: 'ventes',
        mots: 'temps passe heures taux horaire facturer regie',
        r: p(
          'Factures → onglet <strong>Temps passé</strong> : notez chaque intervention, puis <strong>Préparer la facture</strong> pour le client. Les temps facturés sont rattachés à la facture ; si vous supprimez le brouillon, ils redeviennent à facturer.',
        ),
      },
      {
        id: 'p-espace-client',
        q: 'Comment mes clients acceptent-ils un devis en ligne ?',
        vue: 'clients',
        mots: 'espace client devis accepter en ligne signature bon pour accord portail',
        r:
          etapes(
            'Émettez le devis (Factures → Devis), ouvrez-le et cliquez sur <strong>Envoyer au client</strong> (e-mail avec le PDF et le lien) ou <strong>Envoyer pour signature</strong> : copiez le lien ou préparez l’e-mail (le lien ne montre que ce devis).',
            'Le client ouvre le lien, lit le devis, tape son nom et clique sur <strong>Bon pour accord</strong> : son nom, la date, l’heure et l’empreinte du devis accepté sont enregistrés.',
            'Autre possibilité : sur la fiche du client, carte <strong>Espace client</strong>, un lien vers tous ses documents, où il accepte aussi ses devis.',
          ) +
          p(
            'Le devis apparaît alors « Accepté en ligne » : établissez la facture ou un acompte en un clic. Ce n’est pas une signature électronique certifiée, mais une acceptation datée, nominative et liée au contenu exact du devis.',
          ),
      },
    ],
  },
  {
    id: 'faire-caisse',
    titre: 'Vendre au comptoir (caisse)',
    icone: 'coin',
    intro: p('Mettre en service la caisse et le terminal de paiement, encaisser, rembourser, clôturer.'),
    entrees: [
      {
        id: 'c-activer',
        q: 'Comment mettre en service la caisse et le terminal Stripe ?',
        vue: 'parametres',
        mots: 'caisse terminal stripe activer installer lecteur carte tpe',
        r: etapes(
          'Paramètres → <strong>Caisse</strong> : cochez « Afficher Caisse dans le menu ».',
          'Créez votre compte Stripe, puis dans Stripe : Terminal → Emplacements, ajoutez votre magasin, et Lecteurs → appairez votre terminal (en test : code « simulated-wpe »).',
          'Dans Stripe → Développeurs → Clés API, créez une clé restreinte (Terminal, PaymentIntents, Refunds) et collez-la dans <strong>Clé Stripe</strong> (dirigeant).',
          'Ajoutez une caisse avec l’identifiant du lecteur (tmr_…), en mode Test d’abord ; <strong>Tester la connexion</strong>, puis faites une vente de test.',
          'Quand tout fonctionne, enregistrez la clé de production et passez la caisse en mode Production.',
        ),
      },
      {
        id: 'c-vendre',
        q: 'Comment faire une vente ?',
        vue: 'caisse',
        mots: 'vendre encaisser panier scanner especes carte ticket',
        r: etapes(
          'Menu <strong>Caisse</strong> : sur l’accueil de la caisse, saisissez le fonds de caisse puis <strong>Ouvrir la caisse</strong> (une fois par jour) ; l’écran de vente s’affiche. Les fois suivantes, <strong>Reprendre la vente</strong>.',
          'Scannez les articles (un deuxième scan augmente la quantité) ou touchez un favori.',
          'Cliquez sur <strong>Carte</strong> : le client paie sur le terminal ; ou <strong>Espèces</strong> : saisissez la somme remise (au clavier ou sur le pavé numérique), Nexus calcule la monnaie ; ou <strong>Autre paiement</strong> pour un chèque, un titre-restaurant ou plusieurs moyens.',
          'Le ticket s’imprime depuis l’historique, sur demande du client.',
        ),
      },
      {
        id: 'c-plusieurs',
        q: 'Comment régler un ticket par chèque, titre-restaurant ou plusieurs moyens ?',
        vue: 'caisse',
        mots: 'cheque titre restaurant ticket resto paiement plusieurs fois fractionne carte especes reste du',
        r: etapes(
          'Cliquez sur <strong>Autre paiement</strong> sous le total.',
          'Choisissez le moyen (espèces, carte, chèque, titre-restaurant) et le montant, puis <strong>Ajouter ce règlement</strong> : le reste dû s’affiche.',
          'Recommencez jusqu’à zéro : la vente s’enregistre seule. La monnaie n’est rendue que sur les espèces ; une seule carte par ticket.',
          'En comptabilité, les chèques vont en 5112 (à remettre en banque) et les titres-restaurant en 5118 (à se faire rembourser) ; la clôture les totalise à part.',
        ),
      },
      {
        id: 'c-fidelite',
        q: 'Comment mettre en place la carte de fidélité ?',
        vue: 'parametres',
        mots: 'fidelite carte points remise client caisse',
        r: etapes(
          'Paramètres › <strong>Caisse</strong> › Carte de fidélité : cochez la case et réglez les points par euro et la remise (par exemple 5 € pour 100 points).',
          'En caisse, touchez <strong>Carte de fidélité</strong> et choisissez le client (sa carte est créée, numéro en 29…) ou scannez sa carte.',
          'Le bouton « + » applique une remise sur le ticket : c’est une réduction du prix (comptée en 709), pas un moyen de paiement.',
        ),
      },
      {
        id: 'c-outils',
        q: 'Écran client, statistiques, inventaire et étiquettes : où les trouver ?',
        vue: 'caisse',
        mots: 'accueil caisse tuiles ecran client afficheur statistiques meilleures ventes panier moyen inventaire douchette etiquettes code barres ean',
        r: etapes(
          'Tous sont des tuiles de l’<strong>accueil de la caisse</strong> (menu Caisse). <strong>Écran client</strong> (aussi dans le bandeau pendant la vente) ouvre une seconde fenêtre à placer sur l’écran tourné vers le client : articles, total en grand, puis « Merci » et la monnaie rendue.',
          '<strong>Statistiques</strong> : tickets, chiffre d’affaires, panier moyen, meilleures ventes et ventes par heure, par jour, semaine ou mois.',
          '<strong>Inventaire</strong> : scannez chaque article compté ; Nexus compare au stock théorique et enregistre les écarts en corrections de stock.',
          '<strong>Étiquettes</strong> : choisissez les articles et le nombre d’étiquettes (nom, prix, code-barres), « Créer un code » pour un article qui n’en a pas, puis imprimez.',
        ),
      },
      {
        id: 'c-fiche',
        q: 'Comment voir la fiche d’un produit en le scannant ?',
        vue: 'caisse',
        mots: 'fiche produit article scanner douchette verifier prix stock code inconnu creer',
        r: etapes(
          'Sur l’accueil de la caisse, dans le catalogue ou le stock, scannez l’article : sa fiche s’ouvre (prix, TVA, code-barres, stock, dernières ventes).',
          'Ou touchez <strong>Vérifier un produit</strong> sur l’accueil de la caisse, puis scannez ou tapez le code ou le nom.',
          'Depuis la fiche : <strong>Ajouter au ticket</strong> (caisse ouverte), <strong>Modifier</strong>, <strong>Imprimer l’étiquette</strong>.',
          'Code inconnu : le responsable touche <strong>Créer ce produit</strong>, le code-barres est déjà rempli.',
        ),
      },
      {
        id: 'c-test',
        q: 'À quoi sert le mode test ?',
        mots: 'mode test essai simulation sans valeur',
        r: p(
          'Une caisse en mode test utilise l’environnement de test de Stripe : aucun vrai débit, et les ventes (numérotées TEST-…) ne touchent ni le stock, ni les recettes, ni la comptabilité. Le ticket porte « TICKET DE TEST — SANS VALEUR ».',
        ),
      },
      {
        id: 'c-hors-ligne',
        q: 'Puis-je encaisser si internet coupe ?',
        vue: 'caisse',
        mots: 'hors connexion hors ligne coupure internet reseau wifi panne ticket provisoire attente envoi',
        r:
          p(
            'Oui, en <strong>espèces, chèque ou titre-restaurant</strong> : le bandeau de la caisse affiche « Hors connexion : N ventes en attente d’envoi » et le bouton Carte se désactive (le terminal exige internet). Chaque vente est gardée sur l’appareil avec sa référence ; imprimez le <strong>ticket provisoire</strong> si le client le demande : le numéro de ticket définitif est attribué à l’envoi, automatique au retour du réseau, dans l’ordre et sans doublon.',
          ) +
          p(
            'Une vente en attente ne se modifie ni ne se supprime. Si le serveur en refuse une (prix changé entre-temps, caisse clôturée sur un autre poste), elle est signalée dans <strong>Ventes en attente</strong> avec son motif : corrigez la cause puis <strong>Renvoyer</strong>, ou <strong>Rattacher à la caisse ouverte</strong>. La clôture attend que toutes les ventes soient envoyées. Ne videz pas les données du navigateur pendant une coupure.',
          ),
      },
      {
        id: 'c-cloture',
        q: 'Comment clôturer la caisse ?',
        vue: 'caisse',
        mots: 'cloture z fin de journee especes ecart fond de caisse',
        r: p(
          'Accueil de la caisse → <strong>Clôture de caisse</strong> (responsable) : comptez les espèces du tiroir et saisissez le montant. Nexus affiche les ventes et remboursements par mode de paiement, l’attendu et l’écart, enregistré en comptabilité. La clôture est définitive.',
        ),
      },
      {
        id: 'c-versement',
        q: 'Comment rapprocher les versements de Stripe ?',
        vue: 'banque',
        mots: 'versement stripe payout commission rapprochement carte banque',
        r: p(
          'Quand le virement de Stripe arrive sur votre relevé, l’écran Banque propose <strong>Versements des paiements par carte</strong> : choisissez le virement, indiquez l’identifiant du versement (po_…) pour lire le brut et les commissions chez Stripe, puis rapprochez. Les commissions passent en frais bancaires.',
        ),
      },
      {
        id: 'c-conformite',
        q: 'Ma caisse doit-elle être certifiée ?',
        mots: 'nf525 certification logiciel caisse conformite 286 attestation',
        r: p(
          'Si vous êtes redevable de la TVA et vendez à des particuliers, le logiciel qui enregistre vos encaissements doit être justifié sécurisé (CGI art. 286, I, 3° bis) par un certificat d’un organisme accrédité ou une attestation de l’éditeur. Vérifiez ce point avec votre expert-comptable avant les ventes réelles (voir la page Conformité).',
        ),
      },
    ],
  },
  {
    id: 'faire-depenses',
    titre: 'Dépenses et justificatifs',
    icone: 'paperclip',
    intro: p('Enregistrer vos achats et garder leurs justificatifs.'),
    entrees: [
      {
        id: 'd-refacturer',
        q: 'Comment refacturer une dépense à un client ?',
        vue: 'depenses',
        mots: 'refacturer refacturation debours prix coutant marge client depense frais',
        r:
          etapes(
            'Dans <strong>Dépenses</strong>, cochez « À refacturer à un client » en enregistrant la dépense (le filtre <strong>À refacturer</strong> la retrouve), ou utilisez directement le bouton de la dépense.',
            'Cliquez sur <strong>Refacturer à un client</strong> : choisissez le client et, si besoin, une marge en % ou en euros.',
            'Cochez « Joindre le justificatif » pour l’ajouter au PDF de la facture, puis <strong>Préparer la facture</strong> : vérifiez le brouillon et émettez-le.',
          ) +
          p(
            'La facture reprend le libellé et le montant hors taxe de la dépense (sa date figure dans le libellé ; la facture est datée du jour), avec la TVA de votre entreprise : c’est une vente ordinaire (pas des débours). La dépense affiche ensuite « Refacturée sur F-… ».',
          ),
      },
      {
        id: 'd-photo',
        q: 'Comment enregistrer une dépense avec la photo du ticket ?',
        vue: 'depenses',
        mots: 'photo ticket justificatif telephone',
        r:
          etapes(
            'Ouvrez <strong>Dépenses</strong>, saisissez le fournisseur, la date, le montant TTC et la catégorie.',
            'Dans <strong>Justificatif</strong>, prenez la photo (sur téléphone, l’appareil photo s’ouvre) ou choisissez un PDF.',
            'Cliquez sur <strong>Enregistrer la dépense</strong>.',
          ) + p('Une grande photo est allégée avant l’envoi ; un PDF est conservé tel quel.'),
      },
      {
        id: 'd-lecture',
        q: 'Comment remplir une dépense à partir de la photo de la facture ?',
        vue: 'depenses',
        mots: 'photo lecture automatique ocr scanner scan remplir ticket facture pdf reconnaissance',
        r:
          etapes(
            'Dans <strong>Dépenses</strong>, cliquez sur <strong>Remplir depuis une photo ou un PDF</strong> et prenez la facture ou le ticket en photo (bien à plat, net, éclairé), ou choisissez un PDF scanné.',
            'Nexus lit la pièce sur votre appareil (une barre montre l’avancement) et remplit fournisseur, date, numéro, montant TTC et taux de TVA ; la catégorie est proposée d’après vos dépenses précédentes chez ce fournisseur.',
            'Vérifiez les champs marqués <strong>À vérifier</strong>, corrigez si besoin, puis cliquez sur <strong>Enregistrer la dépense</strong> : rien n’est enregistré avant. La photo est jointe comme justificatif.',
          ) +
          p(
            'Un ticket à plusieurs taux de TVA (alimentation à 5,5 %, restaurant à 10 %…) peut être ventilé taux par taux, comme sur la pièce. Un PDF qui contient une facture électronique (Factur-X) est lu directement, sans photo. La première lecture télécharge le moteur (environ 4 Mo, une seule fois) ; la photo n’est envoyée nulle part pour être lue.',
          ),
      },
      {
        id: 'd-electronique',
        q: 'Comment importer une facture électronique reçue ?',
        vue: 'depenses',
        mots: 'xml factur x zip import facture recue',
        r: p(
          'Bouton <strong>Importer des factures reçues</strong> de l’écran Dépenses : fichier XML, PDF Factur-X ou ZIP. Nexus lit le fournisseur, les montants et la TVA ; vérifiez la catégorie et enregistrez.',
        ),
      },
      {
        id: 'd-nexusrh',
        q: 'Comment importer les notes de frais et salaires de Nexus RH ?',
        vue: 'depenses',
        mots: 'nexus rh note frais ticket restaurant salaire paie import',
        r:
          etapes(
            'Dans Nexus RH, exportez le fichier du mois vers Nexus Gestion.',
            'Dans Nexus Gestion, écran <strong>Dépenses</strong>, cliquez sur <strong>Importer depuis Nexus RH</strong> et choisissez ce fichier.',
            'Vérifiez l’aperçu (rien n’est enregistré avant votre confirmation), puis cliquez sur <strong>Importer</strong>.',
          ) +
          p(
            'Une note déjà importée est ignorée. Les salaires servent à la trésorerie prévisionnelle, ou sont aussi comptabilisés selon le réglage « Qui saisit les salaires ? » (Paramètres → Mon entreprise).',
          ),
      },
      {
        id: 'd-equipement',
        q: 'Comment enregistrer un ordinateur ou un meuble ?',
        mots: 'immobilisation equipement amortissement materiel',
        r:
          capture('immobilisations', 'Onglet Équipements : biens amortis avec leur dotation de l’année') +
          p(
            'Saisissez-le comme une dépense, avec la catégorie correspondante. Au-delà de 500 € HT, il devient un <strong>équipement</strong> amorti sur plusieurs années : suivez-le dans l’onglet Équipements de l’écran Dépenses.',
          ),
      },
    ],
  },
  {
    id: 'faire-banque',
    titre: 'Banque',
    icone: 'card',
    intro: p('Importer vos relevés et justifier chaque mouvement.'),
    entrees: [
      {
        id: 'b-releve',
        q: 'Comment importer mon relevé bancaire ?',
        vue: 'banque',
        mots: 'releve import csv ofx camt qif banque',
        r: etapes(
          'Dans l’espace client de votre banque, téléchargez le relevé au format CSV, OFX, CAMT.053 ou QIF.',
          'Écran <strong>Banque</strong> : cliquez sur <strong>Importer un relevé</strong> et choisissez le fichier.',
          'Associez ensuite chaque mouvement à la facture ou dépense proposée, ou choisissez une catégorie.',
        ),
      },
      {
        id: 'b-categorie',
        q: 'Que faire d’un mouvement sans facture ?',
        mots: 'categorie frais bancaires apport sans facture',
        r: p(
          'Choisissez une <strong>catégorie</strong> (frais bancaires, apport, paiement de la TVA, cotisations…). S’il s’agit d’une dépense dont vous retrouverez la facture, ajoutez le justificatif plus tard avec <strong>Ajouter le justificatif</strong>.',
        ),
      },
      {
        id: 'b-comptes',
        q: 'Comment gérer plusieurs comptes bancaires ?',
        mots: 'plusieurs comptes livret second compte',
        r: p('Écran Banque : <strong>Ajouter un compte bancaire</strong>, puis importez le relevé de chaque compte en le sélectionnant en haut de l’écran.'),
      },
    ],
  },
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
        mots: 'email mail envoi test brevo',
        r: p(
          'Oui, quand l’envoi est en service : Paramètres → Relances clients indique son état, et le bouton <strong>M’envoyer un e-mail de test</strong> vérifie qu’un message arrive. Les réponses de vos clients arrivent dans votre boîte e-mail.',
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
