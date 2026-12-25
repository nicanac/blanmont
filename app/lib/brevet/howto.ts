/**
 * « Comment faire… »: the answers a member looks for later, without riding the whole mission again. Same rule as the
 * lessons: every `**label**` is one the app shows, checked by tests/brevet/howto.test.ts.
 */
export interface HowTo {
  id: string;
  ask: string;
  answer: string;
  /** The page where it is done. */
  href: string;
  page: string;
  /** Mission that teaches it. */
  mission?: string;
  /** Words people search with, when the question does not hold them. */
  words?: string;
}

export const HOWTOS: readonly HowTo[] = [
  {
    id: 'dire-que-je-viens',
    ask: 'Dire que je roule ce week-end',
    answer:
      'Ouvrez **Sondage du week-end**, cochez la sortie, puis votre groupe. Il n’y a rien à envoyer : chaque case est enregistrée aussitôt.',
    href: '/sondage',
    page: 'Sondage',
    mission: 'sondage',
    words: 'participer inscription présence samedi dimanche répondre voter',
  },
  {
    id: 'changer-davis',
    ask: 'Changer ma réponse, ou me décommander',
    answer:
      'Rouvrez le sondage et cochez autre chose, ou **Absent ce week-end**. La nouvelle réponse remplace l’ancienne, et le capitaine la voit tout de suite.',
    href: '/sondage',
    page: 'Sondage',
    mission: 'sondage',
    words: 'annuler désinscrire absent empêchement',
  },
  {
    id: 'heure-et-lieu',
    ask: 'Savoir quand et où on part',
    answer:
      'Ouvrez le **Calendrier** et touchez la sortie : l’heure, le lieu, le parcours et les inscrits sont sur sa fiche. Soyez sur place un quart d’heure avant.',
    href: '/calendrier',
    page: 'Calendrier',
    mission: 'calendrier',
    words: 'horaire rendez-vous départ place été hiver',
  },
  {
    id: 'mon-agenda',
    ask: 'Recevoir les sorties dans mon agenda',
    answer:
      'Sur le calendrier, touchez **S’abonner au calendrier** et choisissez votre agenda. Les changements d’heure suivent d’eux-mêmes.',
    href: '/calendrier',
    page: 'Calendrier',
    mission: 'calendrier',
    words: 'google apple outlook ical synchroniser',
  },
  {
    id: 'gps',
    ask: 'Mettre le parcours sur mon compteur',
    answer:
      'Ouvrez la fiche du parcours et touchez **Télécharger le GPX**. Connectez-vous d’abord : les fichiers des sorties sont réservés aux membres.',
    href: '/traces',
    page: 'Parcours GPS',
    mission: 'parcours',
    words: 'gpx garmin wahoo bryton trace téléchargement',
  },
  {
    id: 'trouver-un-parcours',
    ask: 'Trouver une boucle à ma distance',
    answer: 'Dans **Parcours GPS**, tapez un village ou choisissez une distance. Chaque fiche montre le profil et les avis du peloton.',
    href: '/traces',
    page: 'Parcours GPS',
    mission: 'parcours',
    words: 'km itinéraire carte chercher filtre',
  },
  {
    id: 'pointage',
    ask: 'Faire enregistrer ma présence',
    answer:
      'Au rendez-vous, ouvrez **Pass sécurité et carte** et montrez le QR code au capitaine. Répondre au sondage ne suffit pas : c’est le pointage qui compte.',
    href: '/profile/pass',
    page: 'Pass',
    mission: 'pass',
    words: 'scanner qr code départ capitaine nfc badge',
  },
  {
    id: 'qr-illisible',
    ask: 'Le capitaine n’arrive pas à lire mon QR code',
    answer: 'Touchez **Plein écran** et montez la luminosité. Sinon, le capitaine vous coche à la main dans sa liste.',
    href: '/profile/pass',
    page: 'Pass',
    mission: 'pass',
    words: 'scan téléphone soleil problème',
  },
  {
    id: 'presence-oubliee',
    ask: 'J’ai roulé, mais ma présence manque',
    answer: 'Le pointage n’a pas été fait au départ. Écrivez au capitaine de votre groupe dans **Messages**, il peut l’ajouter après coup.',
    href: '/messages',
    page: 'Messages',
    mission: 'carre-vert',
    words: 'carré vert oubli correction manquant',
  },
  {
    id: 'urgence',
    ask: 'Enregistrer la personne à prévenir',
    answer:
      'Dans **Mon compte**, touchez **Modifier** et remplissez le contact d’urgence. Le capitaine le retrouve le jour où il en a besoin.',
    href: '/profile',
    page: 'Mon compte',
    mission: 'profil',
    words: 'ice accident contact sécurité',
  },
  {
    id: 'coordonnees',
    ask: 'Changer mon GSM ou mon groupe habituel',
    answer:
      'Dans **Mon compte**, touchez **Modifier**. Le groupe habituel n’engage à rien : vous en changez à chaque sortie, dans le sondage. Pour l’adresse e-mail, écrivez au comité.',
    href: '/profile',
    page: 'Mon compte',
    mission: 'profil',
    words: 'téléphone numéro gr1 gr2 gr3 gr4 vtt email',
  },
  {
    id: 'photo',
    ask: 'Changer ma photo',
    answer: 'Dans **Mon compte**, touchez **Modifier la photo**, choisissez une image et cadrez votre visage.',
    href: '/profile',
    page: 'Mon compte',
    words: 'portrait avatar image',
  },
  {
    id: 'mot-de-passe',
    ask: 'J’ai oublié mon mot de passe',
    answer:
      'Sur la page de connexion, ouvrez **1re connexion** et tapez l’adresse donnée au club. Vous recevez un lien pour choisir un nouveau mot de passe.',
    href: '/login',
    page: 'Connexion',
    words: 'connecter perdu réinitialiser email lien',
  },
  {
    id: 'installer',
    ask: 'Installer l’app sur mon téléphone',
    answer:
      'Touchez **Installer l’app**, en haut ou tout en bas de chaque page. Sur iPhone, ouvrez le site dans Safari : **Partager**, puis « Sur l’écran d’accueil ».',
    href: '/',
    page: 'Accueil',
    words: 'application iphone android icône écran pwa',
  },
  {
    id: 'notifications',
    ask: 'Être prévenu quand le sondage ouvre',
    answer:
      'Dans **Mon compte**, partie Notifications, touchez **Activer sur cet appareil**. Le réglage vaut pour un seul appareil. Sur iPhone, installez d’abord l’app.',
    href: '/profile#notifications',
    page: 'Notifications',
    words: 'alerte rappel push message lundi',
  },
  {
    id: 'annonces',
    ask: 'Comprendre les gestes du peloton',
    answer:
      'La page **Charte et sécurité** montre chaque annonce, le geste et la réaction du groupe, avec un petit test. Relayez toujours ce que vous entendez.',
    href: '/securite',
    page: 'Charte et sécurité',
    mission: 'signes',
    words: 'signaux cris trou voiture file main',
  },
  {
    id: 'chute',
    ask: 'Que faire en cas de chute',
    answer:
      'Protégez la route, ne retirez pas le casque, appelez le 112. Le bouton **Afficher ma position** donne la commune et la route à dicter aux secours.',
    href: '/securite',
    page: 'Charte et sécurité',
    mission: 'signes',
    words: 'accident blessé secours 112 urgence ambulance',
  },
  {
    id: 'coureur-du-jour',
    ask: 'Voter pour le coureur du jour',
    answer:
      'Le lendemain d’une sortie où vous avez été pointé, la question vous attend sur l’accueil. Choisissez un équipier, touchez **Voter**. Le vote est anonyme.',
    href: '/',
    page: 'Accueil',
    mission: 'apres-sortie',
    words: 'élire élection équipier vote',
  },
  {
    id: 'avis',
    ask: 'Donner mon avis sur un parcours',
    answer:
      'En bas de la fiche du parcours, mettez vos étoiles, écrivez quelques mots, puis **Publier mon avis**. Il paraît sous votre nom, et un nouvel avis remplace l’ancien.',
    href: '/traces',
    page: 'Parcours GPS',
    mission: 'apres-sortie',
    words: 'note étoiles commentaire évaluer',
  },
  {
    id: 'carre-vert',
    ask: 'Gagner un carré au Carré Vert',
    answer:
      'Un carré par week-end roulé, le samedi, le dimanche ou les deux, et un par sortie de semaine au calendrier. La vitesse ne compte pas, la présence oui.',
    href: '/leaderboard',
    page: 'Carré Vert',
    mission: 'carre-vert',
    words: 'classement points assiduité challenge',
  },
  {
    id: 'ecrire',
    ask: 'Écrire à un autre membre',
    answer:
      'Ouvrez **Messages**, puis **Nouveau message**, et cherchez son nom. Un message envoyé ne se corrige pas : relisez-vous.',
    href: '/messages',
    page: 'Messages',
    mission: 'messages',
    words: 'contacter discussion privé covoiturage',
  },
  {
    id: 'maillot',
    ask: 'Commander un maillot',
    answer:
      'Dans **Équipement officiel**, choisissez l’article et la taille, puis **Ajouter au bon de commande**. Le **Guide des tailles Gobik** est sur la fiche.',
    href: '/le-club/equipement',
    page: 'Équipement',
    mission: 'equipement',
    words: 'tenue cuissard veste achat boutique taille',
  },
  {
    id: 'suivre-commande',
    ask: 'Savoir où en est ma commande',
    answer:
      'Dans **Mon compte**, touchez **Mes commandes**. Le paiement s’affiche quand le trésorier a lu les extraits de la banque, en général dans la semaine.',
    href: '/profile/commandes',
    page: 'Mes commandes',
    mission: 'equipement',
    words: 'suivi livraison payé virement retrait',
  },
  {
    id: 'photos',
    ask: 'Revoir les photos des sorties',
    answer: 'Elles sont dans **Galerie et souvenirs**, sous Le Club. Les albums avec un cadenas s’ouvrent une fois connecté.',
    href: '/galerie',
    page: 'Galerie',
    words: 'album images souvenirs diaporama',
  },
];

