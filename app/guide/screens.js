/**
 * Guide — un chapitre par écran du menu : à quoi il sert, une capture réelle (données de démonstration,
 * jamais de données réelles), comment l'utiliser et les questions fréquentes. La clé est celle de la route.
 */

export const p = (t) => `<p>${t}</p>`;
export const etapes = (...e) => `<ol class="guide-steps">${e.map((x) => `<li>${x}</li>`).join('')}</ol>`;
export const liste = (...e) => `<ul class="guide-tips-list">${e.map((x) => `<li>${x}</li>`).join('')}</ul>`;
/** Capture réelle de l'écran (app/features), agrandie au clic. */
export const capture = (fichier, alt, legende = '') =>
  `<figure class="guide-figure guide-shot"><img class="guide-shot-img" src="features/${fichier}.webp" alt="${alt}" width="800" height="500" loading="lazy" tabindex="0" role="button"><figcaption>${legende || alt}</figcaption></figure>`;

export const ECRANS = {
  accueil: {
    resume: 'Votre tableau de bord : où en est votre trésorerie, ce que vos clients vous doivent, et la liste de ce qu’il reste à faire.',
    intro:
      capture('accueil', 'Accueil : indicateurs, liste « À faire » et trésorerie prévisionnelle') +
      p(
        'Les quatre chiffres du haut résument votre activité : trésorerie, ce que vos clients vous doivent, chiffre d’affaires de l’exercice et résultat estimé. Un clic ouvre l’écran correspondant.',
      ) +
      p(
        'La liste <strong>À faire</strong> est classée par urgence : factures à relancer, TVA à déclarer, transactions à justifier, brouillons à émettre… Un clic sur une ligne ouvre directement l’écran qui permet de la traiter.',
      ) +
      p(
        'En bas, la <strong>trésorerie prévisionnelle</strong> estime votre solde à 30, 60 et 90 jours à partir de vos factures, dépenses, factures récurrentes, TVA, cotisations et impôt.',
      ),
    faq: [
      {
        q: 'Pourquoi une alerte « Trésorerie prévue sous zéro » ?',
        r: p(
          'La prévision montre que votre solde bancaire pourrait passer sous zéro à la date indiquée, avec le montant à couvrir. Cliquez dessus pour voir le détail des mouvements prévus : relancez une facture en retard ou décalez une dépense.',
        ),
        mots: 'negatif decouvert alerte prevision',
      },
      {
        q: 'D’où vient le chiffre « Trésorerie » ?',
        r: p(
          'C’est le solde de vos comptes bancaires dans Nexus, d’après les relevés importés dans l’écran Banque. Importez votre dernier relevé pour qu’il soit à jour.',
        ),
        mots: 'solde banque',
      },
      {
        q: 'Le résultat estimé est-il définitif ?',
        r: p(
          'Non : c’est une estimation à partir de ce qui est saisi. Le résultat définitif est arrêté à la clôture de l’exercice, après les écritures d’inventaire (amortissements, charges à payer…).',
        ),
        mots: 'benefice perte',
      },
    ],
  },
  ventes: {
    resume:
      'Vos devis, factures, factures d’acompte, avoirs, bons de commande et de livraison : création, émission, envoi au client, suivi des paiements et relances.',
    intro:
      capture('factures', 'Écran Factures : liste des factures avec leur statut, le reste dû et l’âge des impayés') +
      p(
        'La liste montre chaque facture avec son statut (brouillon, émise, payée, en retard) et ce qu’il reste à encaisser. Les onglets séparent les factures, les devis, les commandes et livraisons, et les factures récurrentes.',
      ) +
      capture('facture-edition', 'Formulaire de facture : client, lignes, remise, TVA et totaux calculés') +
      p(
        'Une facture <strong>brouillon</strong> se modifie librement. Une fois <strong>émise</strong>, elle reçoit son numéro définitif et ne se modifie plus (obligation légale) : une erreur se corrige par un avoir.',
      ),
    faq: [
      {
        q: 'Comment enregistrer un paiement reçu en espèces, par chèque ou par carte ?',
        r: p(
          'Sur la fiche de la facture, <strong>Enregistrer un règlement</strong> : date, montant (le reste dû, ou moins pour un paiement partiel), mode et référence. La facture passe à « Payée » et le livre des recettes se met à jour. Quand la remise de chèque ou le virement apparaît sur le relevé, associez-le à ce règlement dans Banque : rien n’est compté deux fois. Une erreur ? <strong>Annuler ce règlement</strong>. Même bouton sur un avoir pour un remboursement.',
        ),
        mots: 'reglement paiement especes cheque carte virement payee partiel annuler remboursement',
      },
      {
        q: 'Comment facturer mes heures ?',
        r: p(
          'Onglet <strong>Temps passé</strong> : notez la date, le client, ce qui a été fait, la durée (1h30, 45 min…) et votre taux horaire. Dans « À facturer », <strong>Préparer la facture</strong> crée le brouillon avec une ligne par prestation : vérifiez-le, puis émettez-le.',
        ),
        mots: 'heures temps passe taux horaire regie',
      },
      {
        q: 'Comment savoir si un client a accepté mon devis en ligne ?',
        r: p(
          'Dans l’onglet Devis, le statut devient <strong>Accepté en ligne le …</strong> dès que votre client l’a accepté, par le lien de signature du devis ou depuis son espace client. La fiche du devis indique son nom, la date, l’heure et l’empreinte du devis accepté, et propose d’établir la facture ou un acompte.',
        ),
        mots: 'devis accepte signe bon pour accord en ligne signature',
      },
      {
        q: 'Comment marquer un devis accepté ou refusé, et l’envoyer au client ?',
        r: p(
          'Sur la fiche d’un devis émis : <strong>Envoyer au client</strong> part par e-mail avec le PDF (conditions générales comprises) et le lien pour l’accepter en ligne ; sans envoi par Nexus, votre messagerie s’ouvre, PDF à joindre. Le client a répondu par téléphone ou sur papier ? <strong>Marquer comme accepté</strong> ou <strong>Marquer comme refusé</strong>, avec la date et un motif facultatif ; <strong>Annuler le marquage</strong> le remet en attente. La liste des devis affiche le statut (en attente, accepté, refusé, expiré, facturé) et se filtre par statut ; l’historique des envois et marquages reste sur le devis.',
        ),
        mots: 'devis accepte refuse marquer statut envoyer email client expire facture filtre historique',
      },
      {
        q: 'Où voir les e-mails envoyés pour une facture ?',
        r: p(
          'Sur sa fiche, bloc <strong>E-mails envoyés</strong> : date, destinataire et statut de chaque envoi (facture et relances). Après un envoi, un message rappelle quoi faire si le client ne reçoit rien : indésirables, puis Paramètres › Relances clients › <strong>Vérifier mon domaine d’envoi</strong>.',
        ),
        mots: 'email envoye historique statut recu indesirable delivre rejete',
      },
      {
        q: 'Comment décrire la prestation sur un devis ou une facture ?',
        r: p(
          'Dans le formulaire, rubrique Document : <strong>Description de la prestation / objet du devis</strong>, sur plusieurs lignes. Sous chaque désignation, une <strong>description détaillée</strong> facultative. Elles s’impriment sur l’aperçu et le PDF (sur plusieurs pages si besoin), sur la page de signature en ligne, et sont reprises quand le devis devient une facture.',
        ),
        mots: 'description detail prestation objet ligne texte devis facture',
      },
      {
        q: 'Comment changer la couleur d’un devis ou d’une facture ?',
        r: p(
          'Sur la fiche d’un devis ou d’une facture (brouillon ou émise), cliquez sur une pastille de <strong>Couleur du devis</strong> : l’aperçu change aussitôt, puis le PDF téléchargé, « Imprimer / PDF », la page de signature en ligne et le PDF envoyé au client. Neuf couleurs lisibles sont proposées (bleu marine, bleu roi, turquoise, vert sapin, anthracite, violet, framboise, bordeaux, terracotta). La couleur se choisit aussi dans le formulaire (rubrique Document) ; la couleur par défaut des nouvelles pièces se règle dans Paramètres › <strong>Conditions de vente</strong>. C’est une présentation : changer la couleur d’une pièce émise ne modifie ni son contenu ni son empreinte.',
        ),
        mots: 'couleur couleurs personnaliser devis facture pdf bleu vert rouge bordeaux violet theme charte graphique apparence',
      },
      {
        q: 'Comment joindre mes conditions générales de vente ?',
        r: p(
          'Paramètres › <strong>Conditions de vente</strong> : rédigez vos CGV (ou partez du modèle, à adapter et à faire relire), puis cochez « Les joindre à mes devis » et, si vous le souhaitez, « à mes factures ». Elles s’impriment sur une page à part à la fin du PDF, avec la mention « Conditions générales de vente jointes » en page 1 ; en ligne, le client les accepte avec le devis. Au même endroit : conditions de paiement, acompte, devis gratuit ou payant, frais de déplacement et assurance des artisans du bâtiment.',
        ),
        mots: 'cgv conditions generales vente joindre devis facture acompte assurance decennale deplacement gratuit',
      },
      {
        q: 'Comment faire une facture ou un devis en anglais ?',
        r: p(
          'Sur la fiche du client, choisissez <strong>Langue des factures et devis : Anglais</strong> ; chaque pièce peut aussi changer de langue dans le formulaire (rubrique Document). Libellés, montants et mentions légales sont traduits (autoliquidation, franchise de TVA, pénalités de retard). La pièce reste une facture française : les mentions en français sont conservées dans la facture électronique.',
        ),
        mots: 'anglais english langue etranger traduction invoice quote',
      },
      {
        q: 'Comment gérer un bon de commande et ses livraisons ?',
        r: p(
          'Onglet <strong>Commandes et livraisons</strong> : créez le bon de commande (reçu du client ou émis), puis <strong>Créer le bon de livraison</strong> à chaque livraison, en ajustant les quantités. Le bon de commande passe « Livré partiellement » puis « Livré totalement ». <strong>Transformer en facture</strong> reprend les lignes. Les bons sont numérotés (BC-, BL-) sans écriture comptable.',
        ),
        mots: 'bon de commande livraison bl bc commande client livre partiellement',
      },
      {
        q: 'Pourquoi Nexus refuse d’émettre ma facture ?',
        r: p(
          'Une mention obligatoire manque : le cadre rouge en haut du formulaire dit laquelle (SIREN du client, adresse, numéro de TVA…) et un clic sur le message place le curseur dans le champ à compléter.',
        ),
        mots: 'erreur mention obligatoire siren bloque',
      },
      {
        q: 'Puis-je modifier une facture déjà émise ?',
        r: p(
          'Non, c’est interdit par la loi pour garantir la numérotation. Faites un <strong>avoir</strong> (bouton sur la fiche de la facture) puis une nouvelle facture si besoin.',
        ),
        mots: 'corriger erreur changer',
      },
      {
        q: 'Que veut dire « numéro en attente de confirmation » ?',
        r: p(
          'Le numéro est attribué par le serveur pour qu’il n’y ait jamais de trou ni de doublon. Il s’affiche dès que la connexion le confirme, en général en une seconde. Hors connexion, il arrive au retour du réseau.',
        ),
        mots: 'numero hors ligne',
      },
    ],
  },
  clients: {
    resume: 'Le fichier de vos clients : coordonnées, SIREN, conditions, et pour chacun son chiffre d’affaires et ce qu’il vous doit.',
    intro:
      p(
        'La liste montre chaque client avec son chiffre d’affaires sur 12 mois et le montant dû. Un clic ouvre sa fiche : ses factures, ses paiements, et un bouton pour lui faire une nouvelle facture ou un devis.',
      ) +
      p(
        'Pour créer un client, cliquez sur <strong>Nouveau client</strong> : avec son SIREN, le bouton <strong>Remplir</strong> complète le nom et l’adresse depuis l’annuaire officiel des entreprises.',
      ),
    faq: [
      {
        q: 'Comment donner à un client l’accès à ses factures ?',
        r: p(
          'Sur la fiche du client, carte <strong>Espace client</strong> : créez le lien, puis copiez-le dans un e-mail. Votre client y voit ses factures et devis, les télécharge en PDF, paie par virement avec le QR code et accepte un devis en ligne. Le lien est valable un an ; <strong>Désactiver</strong> le coupe aussitôt.',
        ),
        mots: 'espace client portail lien acces factures devis en ligne',
      },
      {
        q: 'Comment importer mes clients depuis un fichier ?',
        r: p(
          'Bouton <strong>Importer une liste</strong> de l’écran Clients : un fichier CSV (export Excel) avec au moins une colonne « Nom ». Nexus reconnaît aussi SIREN, adresse, e-mail, pays et type de client, et vous montre les lignes ignorées.',
        ),
        mots: 'csv excel import fichier',
      },
      {
        q: 'Le SIREN est-il obligatoire ?',
        r: p('Pour un client entreprise en France, oui : il doit figurer sur la facture. Pour un particulier, non.'),
        mots: 'particulier entreprise',
      },
    ],
  },
  depenses: {
    resume:
      'Vos factures d’achat : saisie en quelques secondes ou remplie depuis la photo de la facture, justificatif joint, factures électroniques reçues et import des notes de frais de Nexus RH.',
    intro:
      capture('depenses', 'Écran Dépenses : formulaire d’ajout et liste des dépenses avec leur justificatif') +
      p(
        'Indiquez le fournisseur, le montant TTC et la <strong>catégorie</strong> en langage courant (Loyer, Téléphone, Carburant…) : Nexus en déduit le compte comptable et la TVA récupérable, y compris les règles particulières (voiture de tourisme, cadeaux, hôtel…).',
      ) +
      p(
        'Un équipement de plus de 500 € HT est automatiquement enregistré comme <strong>immobilisation</strong> et amorti : retrouvez-le dans l’onglet Équipements.',
      ),
    faq: [
      {
        q: 'Nexus peut-il lire la facture à ma place ?',
        r: p(
          'Oui : <strong>Remplir depuis une photo ou un PDF</strong> lit la facture ou le ticket (fournisseur, date, numéro, montants et TVA) et pré-remplit le formulaire. Les champs dont la lecture est douteuse sont marqués « À vérifier » ; contrôlez-les avant d’enregistrer. La lecture se fait dans votre navigateur, gratuitement : la photo ne part nulle part pour être lue, elle est seulement jointe comme justificatif à l’enregistrement.',
        ),
        mots: 'ocr lecture automatique photo scanner reconnaissance texte',
      },
      {
        q: 'Comment enregistrer mes trajets en voiture personnelle ?',
        r: p(
          'Onglet <strong>Trajets en voiture</strong> (sociétés et entreprises au réel) : date, départ, arrivée, motif, distance et puissance fiscale. Nexus calcule l’indemnité au barème kilométrique de l’administration, compte tenu des kilomètres déjà parcourus dans l’année, et l’inscrit comme somme due au dirigeant.',
        ),
        mots: 'kilometrique indemnite voiture trajet bareme deplacement',
      },
      {
        q: 'Comment exporter mes dépenses dans Excel ?',
        r: p(
          'Bouton <strong>Exporter (Excel)</strong> en haut de l’écran : un fichier avec date, fournisseur, catégorie, HT, TVA, TTC et reste à payer. Même bouton dans Factures pour vos ventes.',
        ),
        mots: 'export excel csv tableur liste',
      },
      {
        q: 'Pourquoi la TVA d’une prestation n’est pas récupérée tout de suite ?',
        r: p(
          'La loi la rend récupérable au moment où vous payez le prestataire (sauf s’il a opté pour la TVA « d’après les débits », case à cocher sur la dépense). Nexus la met en attente et la récupère automatiquement quand vous rapprochez le paiement dans l’écran Banque.',
        ),
        mots: 'tva deductible service paiement debits',
      },
      {
        q: 'Nexus m’indique un doublon, que faire ?',
        r: p(
          'Une dépense du même fournisseur avec le même montant et la même date (ou le même numéro) existe déjà. Vérifiez la liste ; si ce n’est pas un doublon, cliquez sur <strong>L’enregistrer quand même</strong>.',
        ),
        mots: 'double deux fois',
      },
      {
        q: 'Comment enregistrer un remboursement de fournisseur ?',
        r: p(
          'Choisissez le type de pièce <strong>Avoir</strong> dans le formulaire : la charge et la TVA diminuent, et le remboursement se rapproche ensuite dans l’écran Banque.',
        ),
        mots: 'avoir fournisseur remboursement',
      },
    ],
  },
  banque: {
    resume: 'Vos relevés bancaires : chaque mouvement est associé à une facture, une dépense ou une catégorie, pour une comptabilité à jour.',
    intro:
      capture('banque', 'Écran Banque : mouvements à justifier avec les propositions de rapprochement') +
      p(
        'Importez le relevé téléchargé depuis l’espace client de votre banque (CSV, OFX, CAMT.053 ou QIF). Pour chaque mouvement, Nexus propose la facture ou la dépense correspondante : un clic sur <strong>Associer</strong> suffit.',
      ) +
      p(
        'Un mouvement sans facture (frais bancaires, abonnement prélevé, apport…) se range avec une <strong>catégorie</strong>. Nexus retient votre choix et le proposera pour les mouvements semblables.',
      ),
    faq: [
      {
        q: 'Puis-je rapprocher plusieurs paiements d’un coup ?',
        r: p(
          'Oui : quand au moins deux paiements correspondent exactement à une facture ou une dépense (même montant, même tiers, sans autre choix possible), un bandeau propose <strong>Tout rapprocher</strong>. Les autres restent à valider un par un.',
        ),
        mots: 'tout rapprocher masse plusieurs automatique',
      },
      {
        q: 'Un relevé déjà importé crée-t-il des doublons ?',
        r: p('Non : chaque mouvement est reconnu, un relevé importé deux fois n’ajoute que les mouvements nouveaux.'),
        mots: 'doublon deux fois import',
      },
      {
        q: 'Un client a payé quelques centimes de moins, que faire ?',
        r: p('Associez le paiement à la facture : jusqu’à 1 €, l’écart est absorbé automatiquement (frais, arrondi) et la facture est soldée.'),
        mots: 'ecart centimes difference',
      },
      {
        q: 'Un client a payé plusieurs factures en un virement ?',
        r: p('Nexus le détecte et propose un <strong>paiement groupé</strong> des factures de ce client dont la somme correspond.'),
        mots: 'groupe plusieurs virement',
      },
      {
        q: 'Comment ajouter un justificatif à un mouvement déjà classé ?',
        r: p(
          'Dans « Déjà justifiées », bouton <strong>Ajouter le justificatif</strong> : sur téléphone, l’appareil photo s’ouvre directement. La photo est allégée avant l’envoi.',
        ),
        mots: 'photo justificatif ticket',
      },
    ],
  },
  tva: {
    resume: 'Vos déclarations de TVA préparées case par case (CA3 mensuelle ou trimestrielle, CA12 annuelle), à recopier sur impots.gouv.fr.',
    intro:
      capture('tva', 'Écran TVA : déclaration préparée avec les montants par case et le détail par facture') +
      p(
        'Choisissez la période : Nexus calcule la TVA collectée sur vos ventes (à la facturation ou à l’encaissement selon la nature, tickets de caisse compris) et la TVA récupérable sur vos achats, et affiche le montant de chaque case du formulaire officiel.',
      ) +
      p(
        'Recopiez les montants sur votre espace professionnel impots.gouv.fr, puis cliquez sur <strong>Valider la déclaration</strong> : la période est enregistrée comme déclarée et la TVA à payer apparaît dans la trésorerie prévisionnelle.',
      ),
    faq: [
      {
        q: 'Dois-je valider dans Nexus une déclaration déjà déposée sur impots.gouv.fr ?',
        r: p(
          'Oui : la validation enregistre la déclaration dans votre comptabilité (écriture de TVA) et l’exercice ne peut pas être clôturé tant que toutes les périodes ne sont pas validées.',
        ),
        mots: 'valider deposer impots',
      },
      {
        q: 'Un paiement est arrivé après la déclaration de son mois : est-il perdu ?',
        r: p('Non : sa TVA est automatiquement reportée dans la première période qui n’est pas encore déclarée.'),
        mots: 'retard paiement apres declaration',
      },
      {
        q: 'Que veut dire « crédit de TVA » ?',
        r: p(
          'Vous avez récupéré plus de TVA sur vos achats que vous n’en avez collecté : rien à payer, le crédit se reporte sur la déclaration suivante (ou se rembourse sur demande).',
        ),
        mots: 'credit remboursement',
      },
    ],
  },
  urssaf: {
    resume: 'Pour les micro-entrepreneurs : le chiffre d’affaires à déclarer chaque mois ou trimestre, les cotisations estimées et le suivi des seuils.',
    intro:
      capture('micro', 'Écran URSSAF et seuils : déclarations de l’année, montant à mettre de côté et livre des recettes') +
      p(
        'Pour chaque période, Nexus calcule le chiffre d’affaires <strong>encaissé</strong> à déclarer. Le bouton <strong>Déclarer</strong> ouvre un pas-à-pas : <strong>Copier le montant</strong>, <strong>Ouvrir mon espace URSSAF</strong> pour y déclarer, puis <strong>Enregistrer la déclaration</strong> avec les cotisations calculées par l’URSSAF.',
      ) +
      p(
        'L’encadré <strong>À mettre de côté</strong> estime ce qu’il faut prévoir pour les cotisations. Plus bas, le suivi du seuil de franchise de TVA, le livre des recettes (factures réglées et ventes de caisse, avec le mode de règlement) et, pour une activité de vente, le registre des achats : exportables par année et imprimables.',
      ),
    faq: [
      {
        q: 'Pourquoi l’estimation des cotisations diffère de l’URSSAF ?',
        r: p(
          'Certains taux (formation professionnelle, chambre consulaire, versement libératoire) attendent la validation de notre expert-comptable et ne sont pas encore inclus : l’encadré en haut de l’écran le précise. Le montant qui fait foi est celui de l’URSSAF.',
        ),
        mots: 'estimation difference taux',
      },
      {
        q: 'Comment marquer les cotisations comme payées ?',
        r: p(
          'Quand le prélèvement apparaît sur votre relevé, classez-le dans l’écran Banque avec la catégorie <strong>Cotisations URSSAF</strong> : la période passe à « Payée ».',
        ),
        mots: 'paye prelevement',
      },
      {
        q: 'Une période déclarée avant Nexus apparaît « En retard » : que faire ?',
        r: p(
          'Cliquez sur <strong>Déjà déclarée ailleurs</strong> sur la période, indiquez si vous le souhaitez le chiffre d’affaires déclaré, puis <strong>Marquer comme déclarée</strong> : l’alerte disparaît.',
        ),
        mots: 'retard ancienne periode declaree ailleurs avant nexus',
      },
    ],
  },
  compta: {
    resume: 'Mode avancé : journaux, balance, grand livre, validation des écritures et export du FEC pour votre expert-comptable.',
    intro:
      capture('compta', 'Écran Comptabilité : onglets journaux, balance, grand livre et exercices clos') +
      p(
        'Toutes les écritures sont générées automatiquement par vos factures, dépenses et rapprochements. Cet écran les montre au format comptable et permet de les exporter (Excel ou FEC).',
      ) +
      p('<strong>Valider</strong> une période fige ses écritures (obligation légale avant la clôture) : elles ne pourront plus être modifiées.'),
    faq: [
      {
        q: 'Qu’est-ce que le FEC ?',
        r: p(
          'Le fichier des écritures comptables exigé par l’administration fiscale en cas de contrôle. Nexus le produit au format officiel ; il ne contient que les écritures validées.',
        ),
        mots: 'fichier ecritures controle fiscal',
      },
      { q: 'Comment afficher cet écran ?', r: p('Paramètres → Affichage → cochez <strong>Mode avancé</strong>.'), mots: 'mode avance afficher' },
    ],
  },
  cloture: {
    resume:
      'La fin de l’exercice : check-list de ce qu’il reste à faire, écritures d’inventaire, impôt, comptes annuels et dossier pour votre expert-comptable.',
    intro:
      capture('cloture', 'Écran Clôture : check-list, inventaire, impôt et comptes annuels') +
      p(
        'La <strong>check-list</strong> indique ce qui manque : transactions à justifier, déclarations de TVA à valider, factures anciennes impayées… Un clic sur un point ouvre l’écran qui permet de le traiter.',
      ) +
      p('Le bouton <strong>Dossier pour l’expert-comptable (ZIP)</strong> rassemble en un fichier le FEC, la balance, le grand livre et la check-list.'),
    faq: [
      {
        q: 'Pourquoi la clôture est-elle refusée ?',
        r: p(
          'Le message dit pourquoi : le plus souvent, des déclarations de TVA de l’exercice ne sont pas validées dans l’écran TVA. Validez-les (même celles déjà déposées sur impots.gouv.fr) puis recommencez.',
        ),
        mots: 'refuse bloque impossible',
      },
      {
        q: 'Qui clôture l’exercice d’une société ?',
        r: p('Votre expert-comptable, invité depuis Paramètres → Utilisateurs : il valide la clôture depuis son propre accès.'),
        mots: 'expert comptable societe',
      },
    ],
  },
  parametres: {
    resume: 'Votre entreprise, vos réglages de facturation, la sécurité de votre compte et vos données.',
    intro:
      capture('parametres', 'Écran Paramètres : rubriques de l’entreprise, de la facturation et de la sécurité') +
      p(
        'Les rubriques sont rangées à gauche : <strong>Mon entreprise</strong> (coordonnées, TVA, logo, qui saisit les salaires), <strong>Relances clients</strong>, <strong>Alertes par e-mail</strong> (un récapitulatif chaque matin), <strong>Prestations et articles</strong> (votre catalogue), <strong>Catégories bancaires</strong>, <strong>Connexion et sécurité</strong>, <strong>Mes données</strong> et <strong>Affichage</strong>.',
      ),
    faq: [
      {
        q: 'Comment suivre mon stock ?',
        r: p(
          'Paramètres → <strong>Prestations et articles</strong> : en ajoutant un article, dépliez « Suivre le stock » et indiquez le stock de départ et le seuil d’alerte. Les ventes sont déduites à l’émission des factures (les avoirs les remettent) ; notez les livraisons dans « Entrée ou correction de stock ». Un stock bas apparaît dans « À faire ».',
        ),
        mots: 'stock inventaire article quantite alerte',
      },
      {
        q: 'Comment recevoir des alertes par e-mail ?',
        r: p(
          'Paramètres → <strong>Alertes par e-mail</strong> : un seul récapitulatif chaque matin, seulement s’il y a du nouveau — solde bancaire sous votre seuil, échéance fiscale dans les 7 jours, facture en retard au-dessus d’un montant, stock bas. L’aperçu montre l’e-mail tel qu’il partirait ; un lien de désinscription figure dans chaque e-mail.',
        ),
        mots: 'alerte email recapitulatif solde echeance retard stock',
      },
      {
        q: 'Que contrôle « Vérifier mon domaine d’envoi » ?',
        r: p(
          'Paramètres → <strong>Relances clients</strong> : Nexus lit le DNS public de votre domaine et indique ✅, ⚠️ ou ❌ pour le SPF (Brevo autorisé ?), la signature DKIM de Brevo et le DMARC. Si le SPF est à corriger, copiez la ligne proposée et remplacez l’ancienne chez votre hébergeur (OVH : Noms de domaine › Zone DNS).',
        ),
        mots: 'domaine dns spf dkim dmarc brevo ovh indesirable delivrabilite',
      },
      {
        q: 'Comment inviter mon expert-comptable ?',
        r: p(
          'Paramètres → <strong>Utilisateurs</strong> : saisissez son adresse e-mail et choisissez le rôle « Expert-comptable ». Il accède à vos comptes depuis son propre compte, avec la double authentification.',
        ),
        mots: 'inviter collaborateur acces',
      },
      {
        q: 'Comment récupérer toutes mes données ?',
        r: p(
          'Paramètres → Mes données → <strong>Exporter tout en ZIP</strong> : un seul fichier avec la sauvegarde, le FEC de chaque exercice, les PDF de vos factures et avoirs, vos justificatifs et un LISEZMOI. Vous pouvez continuer à travailler pendant la préparation.',
        ),
        mots: 'export rgpd sauvegarde zip archive portabilite fec pdf justificatifs',
      },
      {
        q: 'Comment restaurer une sauvegarde ?',
        r: p(
          'Paramètres → Mes données → <strong>Restaurer une sauvegarde</strong> : choisissez le fichier .json. Un aperçu s’affiche (entreprise, factures, période ; un SIREN différent est signalé). En démonstration, la sauvegarde remplace les données. En ligne, rien n’est remplacé : elle s’ouvre en lecture seule, à part.',
        ),
        mots: 'restaurer restauration importer sauvegarde json lecture seule',
      },
    ],
  },
  pilotage: {
    resume: 'Le budget de l’année comparé au réalisé, en société le simulateur salaire ou dividendes, et un renvoi vers l’échéancier.',
    intro:
      capture('pilotage', 'Écran Pilotage : budget de l’année comparé au réalisé') +
      p('<strong>Échéances</strong> : les trois prochaines et le montant à provisionner ; le détail est dans l’écran <strong>Échéancier</strong>.') +
      p(
        '<strong>Budget</strong> : fixez vos montants de l’année par rubrique (chiffre d’affaires, achats, charges externes, salaires…). Nexus compare au réalisé et à ce qui était prévu à la date du jour.',
      ) +
      p(
        '<strong>Salaire ou dividendes</strong> (sociétés à l’impôt sur les sociétés) : pour un bénéfice donné, ce qui vous reste selon la part versée en salaire. Estimation simplifiée, à valider avec votre expert-comptable.',
      ),
    faq: [
      {
        q: 'Que signifie « Prévu à date » dans le budget ?',
        r: p(
          'La part du budget annuel correspondant aux jours déjà écoulés de l’exercice : si votre chiffre d’affaires réalisé est en dessous, vous êtes en retard sur votre objectif.',
        ),
        mots: 'budget previsionnel objectif realise',
      },
    ],
  },
  echeancier: {
    resume: 'Vos déclarations et paiements fiscaux et sociaux des 12 prochains mois : date limite, montant estimé, statut, calendrier et rappels.',
    intro:
      p(
        'La <strong>liste</strong> classe les échéances par date (TVA, URSSAF, impôts, CFE, DSN, comptes annuels…), selon votre profil fiscal. Le statut est écrit en toutes lettres : à venir, dans N jours (orange sous 15 jours), en retard (rouge), déclarée, payée (vert).',
      ) +
      p(
        'Sur chaque ligne : <strong>Marquer comme déclarée</strong>, <strong>Marquer comme payée</strong> (montant et date), une note et le site officiel. Le <strong>calendrier</strong> montre un mois à la fois (boutons ou flèches du clavier).',
      ) +
      p(
        'Micro-entreprise : montant estimé = recettes encaissées de la période (caisse comprise) × votre taux de cotisation. Sans recette, la déclaration à 0 reste obligatoire.',
      ),
    faq: [
      {
        q: 'Les dates sont-elles exactes ?',
        r: p(
          'Elles suivent les règles de l’onglet <strong>Règles</strong>, toutes « à vérifier », reportées au jour ouvré suivant si elles tombent un samedi, un dimanche ou un jour férié. Votre expert-comptable ou le site officiel confirme.',
        ),
        mots: 'calendrier fiscal date limite report jour ferie regles verifier',
      },
      {
        q: 'Comment adapter les échéances à ma situation ?',
        r: p(
          'Paramètres → <strong>Profil fiscal</strong> : forme, régime de TVA, périodicité URSSAF, employeur et date de la DSN, taux de cotisation, date de votre déclaration de revenus. L’échéancier se met à jour sans perdre vos statuts.',
        ),
        mots: 'profil fiscal regime urssaf mensuelle trimestrielle dsn employeur taux',
      },
      {
        q: 'Comment être prévenu ?',
        r: p(
          'Un bandeau s’affiche à l’ouverture 15, 7 et 1 jour avant, puis le jour même, tant que l’échéance n’est pas payée (délais réglables dans le profil fiscal). <strong>Exporter vers mon agenda (.ics)</strong> ajoute chaque échéance avec un rappel 7 jours avant et la veille ; réimporté, le fichier met à jour les mêmes événements. Par e-mail : Paramètres → Alertes par e-mail.',
        ),
        mots: 'rappel bandeau agenda calendrier ics google outlook alerte email',
      },
    ],
  },
  caisse: {
    resume:
      'La vente au comptoir : scan des articles, panier, encaissement en espèces, par carte sur le terminal Stripe, par chèque ou titre-restaurant (ou plusieurs moyens), carte de fidélité, écran client, ticket, retours et clôture ; statistiques, inventaire et étiquettes.',
    intro:
      p(
        'Le menu <strong>Caisse</strong> ouvre d’abord l’<strong>accueil de la caisse</strong>, en plein écran : la caisse de ce poste, ouverte ou fermée (depuis quand, par qui, fonds de caisse), et le grand bouton <strong>Ouvrir la caisse</strong> (avec le fonds de caisse compté) ou <strong>Reprendre la vente</strong>. En dessous : ce qui est <strong>à traiter</strong> (ventes hors connexion en attente ou refusées, paiement carte à finaliser, stock bas, clôture oubliée), les chiffres d’<strong>aujourd’hui</strong> (chiffre d’affaires, tickets, panier moyen, espèces attendues dans le tiroir, retours), les écrans de la caisse et les derniers tickets.',
      ) +
      p(
        'Sur l’écran de vente, à gauche, le champ de scan reçoit la douchette (elle tape le code puis Entrée) ou le nom d’un article ; en dessous, des onglets (Favoris, vos catégories d’articles, Tous) et vos articles en tuiles de couleur. À droite, le ticket en cours, la TVA par taux, le <strong>total TTC</strong> et les boutons <strong>Carte</strong> et <strong>Espèces</strong>.',
      ) +
      p(
        'Par carte, Nexus envoie le montant exact au terminal ; le client présente ou insère sa carte, et la vente n’est enregistrée que lorsque Stripe confirme le paiement. Pendant ce temps, le panier est bloqué.',
      ) +
      p(
        '<strong>Autre paiement</strong> règle un ticket par chèque, titre-restaurant ou plusieurs moyens (une carte pour une partie, le reste en espèces…) : Nexus affiche le reste dû et ne rend la monnaie que sur les espèces. La <strong>carte de fidélité</strong> (client choisi ou carte scannée) cumule des points, échangés contre une remise sur le ticket.',
      ) +
      p(
        'L’accueil de la caisse donne accès à l’<strong>historique</strong> des tickets, à la <strong>clôture</strong>, à l’<strong>écran client</strong> (une seconde fenêtre à placer sur l’écran tourné vers le client : articles, total, monnaie rendue), aux <strong>statistiques</strong>, à l’<strong>inventaire</strong> à la douchette, aux <strong>étiquettes</strong> code-barres, à <strong>Vérifier un produit</strong> (fiche d’un article scanné) et, pour le responsable, aux paramètres de la caisse. Pendant la vente, le bandeau garde l’historique, l’écran client et la clôture.',
      ) +
      p(
        'Chaque vente reçoit un numéro de ticket, figé : une correction passe par un <strong>retour</strong> depuis le ticket. En fin de journée, le responsable compte les espèces et <strong>clôture la caisse</strong>.',
      ),
    faq: [
      {
        q: 'Que montre l’accueil de la caisse ?',
        r: p(
          'L’état de la caisse de ce poste et le bouton pour l’ouvrir ou reprendre la vente, puis les alertes à traiter, les chiffres du jour (ventes réelles ; ventes de test pour une caisse en mode test), les écrans de la caisse et les cinq derniers tickets. « Quitter la caisse » ramène à l’accueil de Nexus Gestion.',
        ),
        mots: 'accueil caisse ouvrir reprendre vente alertes chiffres du jour tuiles derniers tickets',
      },
      {
        q: 'Comment brancher ma douchette ?',
        r: p(
          'Une douchette USB ou Bluetooth en mode « clavier » fonctionne sans réglage : branchez-la, scannez. Si un code n’est pas reconnu, Nexus l’affiche et propose de l’associer à l’article (responsable).',
        ),
        mots: 'douchette scanner code barres lecteur usb',
      },
      {
        q: 'Que se passe-t-il quand je scanne hors de la vente ?',
        r: p(
          'Sur l’accueil de la caisse, le catalogue et le stock, un scan ouvre la <strong>fiche du produit</strong> : prix TTC et HT, TVA, code-barres, stock et seuil, dernières ventes. <strong>Vérifier un produit</strong> attend un scan, un code ou un nom. Code inconnu : <strong>Créer ce produit</strong> (responsable), code déjà rempli. En vente, le scan ajoute au ticket ; dans l’inventaire, il compte ; dans un champ, rien n’est capturé.',
        ),
        mots: 'fiche produit article scanner verifier prix stock code inconnu creer',
      },
      {
        q: 'Que faire si la connexion coupe pendant un paiement par carte ?',
        r: p(
          'Rien n’est perdu : au retour de la connexion, Nexus vérifie le résultat auprès de Stripe. Si la carte a été débitée mais la vente pas encore enregistrée, un bandeau propose <strong>Finaliser la vente</strong>, sans débiter le client une seconde fois. Ne relancez jamais un paiement tant que le résultat est « à vérifier ».',
        ),
        mots: 'coupure reseau paiement double debit verifier',
      },
      {
        q: 'Et si internet coupe pendant la journée ?',
        r: p(
          'La caisse continue : espèces, chèque et titre-restaurant sont encaissés et gardés sur l’appareil (« Hors connexion : N ventes en attente d’envoi » dans le bandeau), avec un ticket provisoire imprimable. La carte est indisponible. Au retour du réseau, les ventes partent toutes seules et reçoivent leur numéro définitif ; la clôture attend qu’elles soient toutes envoyées. Un prix modifié dans le catalogue entre-temps ne bloque pas l’envoi : la vente garde le prix du ticket remis au client, et l’écart est indiqué sur le ticket. L’écran Caisse s’ouvre même si la page est rechargée pendant la coupure.',
        ),
        mots: 'hors connexion hors ligne coupure internet reseau ticket provisoire attente',
      },
      {
        q: 'Comment rembourser un client ?',
        r: p(
          'Historique → ouvrez le ticket → <strong>Retour d’articles</strong> (responsable) : quantités rendues, motif, et remboursement sur la carte (via le terminal) ou en espèces. Cochez « revendable » pour remettre l’article en stock.',
        ),
        mots: 'retour remboursement avoir echange',
      },
      {
        q: 'Comment encaisser par chèque, titre-restaurant ou plusieurs moyens ?',
        r: p(
          'Cliquez sur <strong>Autre paiement</strong>, choisissez le moyen et le montant, puis <strong>Ajouter ce règlement</strong> ; recommencez jusqu’à ce que le reste dû soit nul. Une carte peut payer une partie du ticket (une seule carte par ticket). Pas de monnaie rendue sur un chèque ni un titre-restaurant : saisissez au plus le reste dû.',
        ),
        mots: 'cheque titre restaurant ticket resto plusieurs moyens paiement fractionne reste du',
      },
      {
        q: 'Comment fonctionne la carte de fidélité ?',
        r: p(
          'Activez-la dans Paramètres › Caisse (points par euro, remise de tant d’euros pour tant de points). En caisse, scannez la carte du client ou touchez <strong>Carte de fidélité</strong> pour choisir le client : sa carte est créée au besoin. Les points se calculent d’après les tickets ; « + » applique une remise sur le ticket.',
        ),
        mots: 'fidelite points carte client remise',
      },
      {
        q: 'Mon client veut une facture',
        r: p('Ouvrez le ticket et choisissez le client : la facture reprend le ticket déjà réglé, sans nouvelle recette ni nouvelle sortie de stock.'),
        mots: 'facture ticket client professionnel',
      },
    ],
  },
};
