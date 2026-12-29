/**
 * « Comment faire… » for the back office: the short answer, the day an officer needs it. Same rule as the lessons: every
 * `**label**` is one the back office shows (tests/comite/lessons.test.ts). An officer sees the pages their rights open.
 */
import { canOpenAdminPath, type MyAdminAccess } from '@/app/constants/admin-sections';
import type { HowTo } from '@/app/lib/brevet/howto';
import { COMMITTEE_HOME } from '@/app/lib/brevet/paths';

const entry = (id: string, mission: string, href: string, page: string, ask: string, answer: string, words: string): HowTo => ({ id, mission, href, page, ask, answer, words });

export const COMMITTEE_HOWTOS: readonly HowTo[] = [
  entry('trouver-une-page', 'tableau-de-bord', '/admin', 'Tableau de bord', 'Ouvrir une page sans chercher dans le menu', 'Appuyez sur Ctrl + K, ou touchez la loupe en haut. Tapez trois lettres d’une page, d’une action ou d’un membre, puis Entrée.', 'raccourci clavier recherche commande palette'),

  entry('ouvrir-sondage', 'sondages', '/admin/sondages', 'Sondages', 'Ouvrir le sondage du week-end à la main', 'Il s’ouvre seul le lundi. S’il manque, **Générer pour ce week-end** le crée d’un coup, avec les sorties du calendrier.', 'lancer créer nouveau samedi dimanche'),
  entry('liste-whatsapp', 'sondages', '/admin/sondages', 'Sondages', 'Envoyer la liste des inscrits sur WhatsApp', 'Ouvrez les **Réponses** du sondage, puis **Copier le texte WhatsApp**. Les noms sont rangés par créneau et par groupe : il ne reste qu’à coller.', 'présents participants conversation groupe copier'),
  entry('fermer-sondage', 'sondages', '/admin/sondages', 'Sondages', 'Arrêter les réponses d’un sondage', 'Dans la liste, choisissez **Clôturé** dans la case du sondage. Les réponses sont gardées, et vous pouvez le rouvrir.', 'clôturer fermer terminer'),

  entry('changer-heure', 'calendrier', '/admin/events', 'Événements', 'Changer l’heure ou le lieu d’une sortie', 'Ouvrez **Modifier** sur sa ligne, corrigez, puis **Enregistrer**. Le calendrier, l’accueil et les agendas abonnés suivent. Pour le jour même, envoyez aussi une notification.', 'déplacer départ horaire report modifier'),
  entry('preparer-saison', 'calendrier', '/admin/events', 'Événements', 'Remplir le calendrier de l’année', '**Préremplir** propose un samedi et un dimanche par week-end, **Importer PDF** lit le calendrier officiel. Rien n’est enregistré avant votre accord.', 'saison janvier annuel pdf planning'),
  entry('annuler-sortie', 'calendrier', '/admin/events', 'Événements', 'Annuler une sortie', 'Ouvrez **Modifier** sur sa ligne et commencez son titre par « ANNULÉ », plutôt que de l’effacer : ceux qui la cherchent sauront. Prévenez ensuite par notification et sur WhatsApp.', 'supprimer pluie neige météo annulation'),
  entry('donner-parcours', 'traces', '/admin/traces', 'Traces', 'Donner un parcours à une sortie', 'Sous la bibliothèque, chaque sortie à venir attend sa trace. Choisissez une **Trace du catalogue**, puis **Lier**.', 'gpx associer relier samedi carte'),
  entry('ajouter-parcours', 'traces', '/admin/traces', 'Traces', 'Ajouter un parcours au catalogue', 'Cliquez sur **Ajouter une trace**, collez le lien du parcours, puis **Lire le lien**. Relisez, puis **Ajouter le parcours**.', 'gpx garmin strava komoot importer nouveau'),
  entry('prevenir', 'notifications', '/admin/notifications', 'Notifications', 'Prévenir tout le peloton d’un coup', 'Un **Titre** qui dit tout, un **Message** court, puis **M’envoyer un test**. S’il est bon, **Envoyer aux membres**. Un message parti ne se rattrape pas.', 'alerte push urgence message téléphone'),
  entry('pointer', 'pointage', '/admin/pointage-express', 'Pointage Express', 'Pointer quelqu’un sans téléphone', 'Au départ, ouvrez le Pointage Express et touchez son nom dans la liste. Le QR code va plus vite, il n’est jamais obligatoire.', 'présence départ scanner qr code liste'),
  entry('presence-oubliee', 'carre-vert', '/admin/carre-vert', 'Carré Vert', 'Ajouter une présence oubliée', 'Ouvrez la sortie passée dans le Carré Vert et cochez le membre. Son carré apparaît aussitôt, et le classement se recalcule seul.', 'corriger carré manquant pointage erreur'),

  entry('cotisation', 'membres', '/admin/members', 'Membres', 'Noter une cotisation payée', 'Filtrez avec **En attente**, ouvrez **Modifier** sur la ligne, mettez **Statut Cotisation Annuelle** sur « À jour (payée) », puis **Enregistrer les modifications**.', 'payer paiement virement encaisser annuelle'),
  entry('nouveau-membre', 'membres', '/admin/members', 'Membres', 'Ajouter un membre', 'S’il a rempli le bulletin, créez-le depuis **Affiliations** : rien à recopier. Sinon, **Nouveau Membre** : le nom, le prénom et l’e-mail suffisent.', 'inscrire créer fiche nouveau'),
  entry('mot-de-passe', 'membres', '/admin/members', 'Membres', 'Un membre n’arrive plus à se connecter', 'Cliquez sur la clé de sa ligne, tapez un mot de passe provisoire, puis **Réinitialiser**. Il le changera depuis son compte.', 'mot de passe oublié connexion bloqué clé'),
  entry('sans-urgence', 'membres', '/admin/members', 'Membres', 'Savoir qui n’a pas de contact d’urgence', 'Au-dessus de la liste, touchez **Sans contact d’urgence**. C’est la liste des gens à appeler avant la prochaine sortie.', 'ice accident prévenir famille sécurité'),
  entry('suivre-essai', 'essais', '/admin/prospects', 'Candidatures', 'Accueillir quelqu’un qui veut essayer', 'Ouvrez sa **Fiche**, donnez-lui un **Capitaine Mentor Attitré**, puis **Message WhatsApp Pré-rempli**. Après chaque sortie, avancez son dossier d’une case.', 'essai candidat mentor sortie découverte'),
  entry('bulletin', 'affiliations', '/admin/affiliations', 'Affiliations', 'Traiter un bulletin d’affiliation', 'Dans l’ordre : confirmez le montant, notez le paiement, puis **Créer le membre**. Son adresse et son contact d’urgence passent tout seuls dans sa fiche.', 'inscription ffbc saison demande cotisation'),
  entry('repondre-message', 'contacts', '/admin/contacts', 'Messages', 'Répondre à un message du site', '**Ouvrir** le message, puis **Répondre par e-mail**. Une fois l’e-mail parti, touchez **Répondu** : personne ne répondra deux fois.', 'contact email question visiteur'),
  entry('renommer-groupe', 'groupes', '/admin/groupes', 'Groupes', 'Renommer un groupe', 'Changez son **Nom affiché**, puis **Enregistrer les groupes**. Le sondage, les profils et l’annuaire suivent, et aucune inscription ne se perd.', 'gr1 gr2 niveau peloton nom'),

  entry('stock', 'boutique', '/admin/equipements', 'Équipements', 'Corriger le stock d’un article', 'Ouvrez l’article avec le crayon, changez le **Stock par taille**, puis **Enregistrer**. Une commande payée le diminue déjà toute seule.', 'taille maillot quantité inventaire boutique'),
  entry('retirer-article', 'boutique', '/admin/equipements', 'Équipements', 'Retirer un article de la vente', 'Coupez **Visible à la commande** sur sa fiche. Il disparaît de la boutique, et les anciennes commandes restent lisibles.', 'masquer supprimer cacher épuisé'),
  entry('prevoir-stock', 'boutique', '/admin/equipements/previsions', 'Prévisions de stock', 'Savoir combien commander chez Gobik', 'Ouvrez **Prévisions de stock** : une quantité est proposée par taille. Corrigez-la, puis **Exporter CSV** pour Gobik et **Noter comme commandée**. À l’arrivée, **Reçue** ajoute les pièces au stock.', 'réassort rupture quantité fournisseur prévision achat maillots'),
  entry('payer-especes', 'commandes', '/admin/commandes', 'Commandes', 'Encaisser une commande en espèces', 'Sur la ligne de la commande, cliquez sur **Marquer payé**. Quand l’article est donné, touchez **Remis**.', 'billets liquide payé remettre maillot'),
  entry('commande-groupee', 'commande-groupee', '/admin/commandes/campagnes', 'Commandes groupées', 'Lancer une commande groupée', 'Un **Titre**, une **Date de clôture**, les articles cochés, puis **Créer la commande groupée**. À la date dite, **Clôturer la commande** et **Exporter CSV** pour le fournisseur.', 'gobik campagne fournisseur maillots tailles'),
  entry('virement-orphelin', 'banque', '/admin/commandes/banque', 'Banque', 'Un virement n’a pas trouvé sa commande', 'Choisissez la commande dans la liste sous le virement, puis **Associer à une commande**. Ce n’est pas une commande ? **Ignorer**.', 'coda rapprocher communication référence extrait'),
  entry('compte-club', 'banque', '/admin/commandes/paiements', 'Paiements', 'Changer le compte qui reçoit les paiements', 'Tout est dans **Paiements** : le bénéficiaire, l’IBAN, le délai. Le QR code des membres en est fabriqué. Relisez l’IBAN à deux.', 'iban bic compte banque qr'),

  entry('publier-article', 'articles', '/admin/blog', 'Articles', 'Écrire un article sans le montrer tout de suite', 'Décochez **Publié** avant d’enregistrer : il reste en brouillon dans la liste. Le jour venu, rouvrez-le avec le crayon et cochez **Publié**.', 'brouillon rédiger actualité news blog'),
  entry('publier-photos', 'galeries', '/admin/galerie', 'Galeries', 'Mettre les photos d’une sortie en ligne', 'Dans Google Photos, partagez l’album par lien. Ici, **Nouvel album**, collez le lien, puis **Créer l’album**. **Album public** le montre aussi aux visiteurs.', 'google photos partager album images'),
  entry('photo-accueil', 'accueil', '/admin/hero', 'Bannière', 'Changer la photo de l’accueil', 'La première de la liste s’affiche en premier : montez la vôtre avec **Monter**. **Haut · visages** ou **Bas · vélos** choisit ce qui reste visible sur un téléphone.', 'bannière slider image page'),

  entry('repondre-remarque', 'retours', '/admin/retours', 'Retours visuels', 'Répondre à une remarque sur le site', 'Ouvrez-la, écrivez une phrase, puis **Marquer résolu**. **Répondre seulement** la laisse ouverte, **Écarter** dit que ce ne sera pas fait.', 'bug problème suggestion feedback signalement'),
  entry('rapport-ag', 'statistiques', '/admin/statistics', 'Statistiques', 'Préparer les chiffres de l’assemblée générale', 'Ouvrez **Bilan AG & Synthèse**. **Imprimer** donne un PDF à envoyer, **Présenter** l’affiche en grand pour le projecteur.', 'ag bilan rapport assemblée pdf'),
  entry('qui-a-fait', 'journal', '/admin/logs', 'Journal', 'Savoir qui a changé quelque chose', 'Tapez un nom dans la recherche du journal, ou choisissez une catégorie. Chaque ligne dit qui, quoi et quand.', 'historique audit trace connexion erreur'),
  entry('donner-droits', 'acces', '/admin/acces', 'Accès & Rôles', 'Donner accès à une page de l’administration', 'Les droits vont à un rôle, pas à une personne. Cochez la page dans la colonne du rôle, puis **Enregistrer**. Pour un cas à part, **Créer le rôle**.', 'rôle permission officier trésorier secrétaire'),
  entry('voir-comme', 'acces', '/admin/acces', 'Accès & Rôles', 'Voir le site comme un autre membre', '**Voir en tant que…** montre exactement ce que la personne voit. Rien de ce que vous faites alors n’est enregistré.', 'simuler tester vérifier droits'),
  entry('reglages', 'parametres', '/admin/settings', 'Paramètres', 'Allumer ou couper un outil du site', 'Les **Paramètres** tiennent les interrupteurs : le vote du parcours, les avis, les retours visuels. Ils s’appliquent à tout le monde, tout de suite.', 'activer désactiver option configuration vote'),
];

export const howTosFor = (access: MyAdminAccess): HowTo[] => COMMITTEE_HOWTOS.filter((h) => canOpenAdminPath(access, h.href));
/** The answer itself, open on the hub: what the search of the back office (Ctrl + K) leads to. */
export const howToHref = (id: string): string => `${COMMITTEE_HOME}#comment-${id}`;
