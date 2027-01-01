/** « Les membres »: the desk of the secretary, from the first question of a visitor to the record of a member. */
import { click, look, pick, type } from '@/app/lib/brevet/steps';
import { added, field, type C, type Club, type Lesson } from '../club';
import { at, inDialog, onPage, openSection } from '../targets';

/** His transfer arrived, and nobody has asked him yet who to call. */
const LATE = 'brevet-arnaud';
const TRIAL = 'essai-1';
const LETTER = 'contact-1';
const BULLETIN = 'bulletin-1';
const FAMILY = 'bulletin-2';

const chip = (name: string): RegExp => new RegExp(`^${name}`);
const chosen = (name: string) => (c: C): boolean => c.sees(at('.admin-page button[aria-pressed="true"]', chip(name)));
const value = (path: string) => (c: C): unknown => field(c.world, path);
const labelOf = (club: Club, code: string): unknown => ((field(club, 'group-settings/groups') ?? []) as { code: string; label: string }[]).find((g) => g.code === code)?.label;

export const MEMBRES: Record<string, Lesson> = {
  membres: {
    start: '/admin/members',
    intro: 'Le fichier des membres sert à tout : la connexion au site, la cotisation, et le numéro à appeler si quelqu’un tombe. Une fiche juste, c’est un membre en règle et une famille joignable.',
    steps: [
      {
        id: 'qui-doit',
        title: 'Qui n’a pas encore payé ?',
        text: 'Au-dessus de la liste, touchez le filtre **En attente**. Il ne reste que les cotisations à encaisser.',
        why: '**Sans contact d’urgence** est l’autre filtre à garder en tête : la liste des gens à appeler avant le printemps.',
        actions: [click<Club>(at('.admin-page button[aria-pressed]', chip('En attente')), chosen('En attente'))],
        done: chosen('En attente'),
      },
      {
        id: 'encaisser',
        title: 'La cotisation d’Arnaud est arrivée',
        text: 'Ouvrez **Modifier** sur sa ligne. Mettez **Statut Cotisation Annuelle** sur « À jour (payée) » : la date du jour se remplit seule. Ajoutez son contact d’urgence, puis **Enregistrer les modifications**.',
        why: 'La date compte. Une cotisation payée en 2025 ne vaut pas pour 2026 : la fiche repasse seule en « Expirée » au changement de saison.',
        at: '/admin/members',
        actions: [
          click<Club>(at(`.admin-page a[href="/admin/members/${LATE}/edit"]`), (c) => c.path.endsWith('/edit')),
          pick<Club>(at('#member-edit-cotisation'), 'Statut', 'À jour (payée)'),
          type<Club>(at('#member-edit-ice-name'), 'Nom du proche', 'Julie Piette'),
          type<Club>(at('#member-edit-ice-phone'), 'Téléphone d’urgence', '+32 495 12 00 34'),
          click<Club>(onPage('Enregistrer les modifications')),
        ],
        done: (c) => value(`members/${LATE}/cotisation2026Status`)(c) === 'paid' && Boolean(value(`members/${LATE}/iceContactPhone`)(c)),
      },
      {
        id: 'creer',
        title: 'Une nouvelle au club',
        text: 'Cliquez sur **Nouveau Membre**. Le nom, le prénom et l’adresse e-mail suffisent pour commencer, puis **Créer le membre**.',
        why: 'L’adresse e-mail est son identifiant de connexion. Dites-lui de choisir « 1re connexion » sur le site : elle crée elle-même son mot de passe.',
        at: '/admin/members',
        actions: [
          click<Club>(at('.admin-page a[href="/admin/members/new"]'), (c) => c.path === '/admin/members/new'),
          type<Club>(at('#lastName'), 'Nom', 'Delvaux'),
          type<Club>(at('#firstName'), 'Prénom', 'Pauline'),
          type<Club>(at('#email'), 'Email', 'pauline.delvaux@exemple.be'),
          click<Club>(onPage('Créer le membre')),
        ],
        done: (c) => added(c, 'members').length > 0,
      },
      {
        id: 'urgence',
        title: 'Chute à Corbais : qui appeler ?',
        text: 'Sophie est tombée. Tapez son prénom dans la recherche, puis touchez le contact d’urgence sur sa ligne.',
        why: 'La fiche s’ouvre avec un bouton d’appel. Sur le téléphone d’un capitaine, au bord de la route, c’est la page la plus utile de tout le site.',
        at: '/admin/members',
        actions: [
          type<Club>(at('#admin-members-search-input'), 'Rechercher', 'sophie'),
          click<Club>(at('.admin-page button[title^="Afficher la fiche d"]')),
        ],
        done: (c) => c.sees(at('dialog[open] a[href^="tel:"]')),
      },
      {
        id: 'cle',
        title: 'Karim a perdu son mot de passe',
        text: 'Cliquez sur la clé de sa ligne, tapez un mot de passe provisoire d’au moins six caractères, puis **Réinitialiser**.',
        why: 'D’abord, qu’il essaie « Oublié ? » sur la page de connexion. Aucun e-mail ne part d’ici : donnez-lui le mot de passe par téléphone, jamais dans un groupe.',
        at: '/admin/members',
        actions: [
          click<Club>(at('.admin-page a[href="/admin/members/brevet-karim/reset-password"]'), (c) => c.path.endsWith('/reset-password')),
          type<Club>(at('#password'), 'Nouveau mot de passe', 'velo-provisoire'),
          click<Club>(onPage('Réinitialiser')),
        ],
        done: (c) => c.path.endsWith('/reset-password') && c.sees(at('.admin-page h1', 'Mot de passe réinitialisé')),
      },
    ],
    questions: [
      {
        id: 'comite-membres-pause',
        ask: 'Un membre fait une pause d’un an. Que faites-vous de sa fiche ?',
        options: ['Vous la gardez, en « Non affilié »', 'Vous la supprimez', 'Vous la laissez en « En attente »'],
        answer: 0,
        because: 'Supprimer efface tout : la cotisation, le contact d’urgence et l’accès au site. « Non affilié » garde la fiche sans la relancer.',
      },
      {
        id: 'comite-membres-csv',
        ask: 'Vous corrigez la liste dans Excel et vous videz une cellule. À l’import, que se passe-t-il ?',
        options: ['L’information est effacée de la fiche', 'Rien, la fiche garde l’ancienne', 'La ligne est rejetée'],
        answer: 0,
        because: 'Une cellule vide efface. Pour ne pas toucher à une information, retirez la colonne entière.',
      },
      {
        id: 'comite-membres-capitaine',
        ask: 'Un nouveau capitaine n’apparaît pas sur la page « Le club ». Que manque-t-il ?',
        options: ['Le rôle « Capitaine de Route » et son groupe habituel', 'Une photo de profil', 'Une cotisation à jour'],
        answer: 0,
        because: 'La page affiche les membres qui ont ce rôle, dans le groupe noté sur leur fiche. Il faut les deux.',
      },
    ],
    keep: ['Une cotisation, c’est un statut et une date.', 'L’adresse e-mail est l’identifiant de connexion.', 'Le contact d’urgence passe avant tout le reste.'],
  },

  essais: {
    start: '/admin/prospects',
    intro: 'Quelqu’un a rempli « Rejoindre » hier soir. Le site ne lui a rien envoyé : c’est vous, sa première impression du club. Un appel dans les deux jours, et il revient.',
    steps: [
      {
        id: 'fiche',
        title: 'Ouvrez sa demande',
        text: 'Antoine attend, marqué « Nouveau ». Cliquez sur **Fiche** : son message, son vélo, son niveau, le jour qu’il a choisi.',
        at: '/admin/prospects',
        actions: [click<Club>(at('.admin-page tbody tr button', 'Fiche'))],
        done: (c) => c.sees(at('#mentor-captain')),
      },
      {
        id: 'parrain',
        title: 'Donnez-lui un visage',
        text: 'Choisissez Hugo Delcourt comme **Capitaine Mentor Attitré**, puis **Enregistrer Capitaine & Notes**.',
        why: 'Arriver seul place de la Féchère, c’est le moment où l’on fait demi-tour. Avec un prénom à chercher, on reste.',
        actions: [
          click<Club>(at('.admin-page tbody tr button', 'Fiche'), (c) => c.sees(at('#mentor-captain'))),
          pick<Club>(at('#mentor-captain'), 'Capitaine', 'Hugo Delcourt'),
          click<Club>(inDialog('Enregistrer Capitaine & Notes')),
        ],
        done: (c) => Boolean(value(`trial-requests/${TRIAL}/mentorCaptainId`)(c)),
      },
      {
        id: 'ecrire',
        title: 'Écrivez-lui',
        text: 'Cliquez sur **Message WhatsApp Pré-rempli** : le texte nomme déjà Hugo et l’heure du départ. Puis touchez **Contacté**.',
        why: 'Sans ce statut, un collègue l’appellera une deuxième fois demain. Ou pire, chacun croira que l’autre l’a fait.',
        actions: [
          click<Club>(at('.admin-page tbody tr button', 'Fiche'), (c) => c.sees(at('#mentor-captain'))),
          click<Club>(inDialog('Message WhatsApp Pré-rempli'), (c) => c.left.some((o) => o.kind === 'site')),
          click<Club>(inDialog(chip('Contacté'))),
        ],
        done: (c) => value(`trial-requests/${TRIAL}/status`)(c) !== 'pending',
      },
      {
        id: 'suivre',
        title: 'Trois sorties pour se décider',
        text: 'Après chaque essai, avancez d’une case. Il a roulé samedi : touchez **Sortie 1**. À la troisième, proposez-lui l’affiliation.',
        actions: [
          click<Club>(at('.admin-page tbody tr button', 'Fiche'), (c) => c.sees(at('#mentor-captain'))),
          click<Club>(inDialog(chip('Sortie 1'))),
        ],
        done: (c) => value(`trial-requests/${TRIAL}/status`)(c) === 'ride_1',
      },
      {
        id: 'convertir',
        title: 'Et pour l’inscrire ?',
        text: '**Convertir en Membre Club** crée sa fiche tout de suite, sans adresse ni contact d’urgence. Le bulletin d’affiliation donne une fiche complète : c’est le chemin conseillé.',
        why: 'La case « Adhésion » du suivi ne crée aucune fiche. Choisissez un seul des deux chemins pour une même personne.',
        actions: [look<Club>(inDialog('Convertir en Membre Club'))],
      },
    ],
    questions: [
      {
        id: 'comite-essais-mail',
        ask: 'Quelqu’un demande une sortie d’essai. Quel message reçoit-il du site ?',
        options: ['Aucun : c’est à vous de le contacter', 'Un e-mail de bienvenue', 'Une notification'],
        answer: 0,
        because: 'Sa demande arrive dans cette page et au tableau de bord. La suite dépend de vous : visez deux jours.',
      },
      {
        id: 'comite-essais-double',
        ask: 'Antoine a renvoyé son bulletin d’affiliation. Faut-il aussi le convertir ici ?',
        options: ['Non, sa fiche sera créée depuis le bulletin', 'Oui, les deux sont nécessaires', 'Oui, pour garder son capitaine'],
        answer: 0,
        because: 'Un seul chemin par personne. Le bulletin apporte l’adresse, la date de naissance et le contact d’urgence.',
      },
    ],
    keep: ['Un appel dans les deux jours.', 'Un capitaine, un prénom, un rendez-vous.', 'Le statut évite le double appel.'],
  },

  affiliations: {
    start: '/admin/affiliations',
    intro: 'Un bulletin arrive, avec un total que le site a estimé. L’affilié sait qu’il ne doit rien payer avant votre confirmation. Quatre gestes, dans l’ordre, et il est membre.',
    steps: [
      {
        id: 'ouvrir',
        title: 'Ouvrez le bulletin d’Antoine',
        text: 'Cliquez sur son nom. Relisez l’âge, la formule et les remarques : c’est là que se cachent les erreurs de tarif.',
        at: '/admin/affiliations',
        actions: [click<Club>(at(`.admin-page a[href="/admin/affiliations/${BULLETIN}"]`), (c) => c.path.endsWith(BULLETIN))],
        done: (c) => c.path.endsWith(BULLETIN),
      },
      {
        id: 'total',
        title: 'Confirmez le montant',
        text: 'L’estimation est juste : tapez **50** dans **Total confirmé (€)**, puis **Enregistrer le suivi**. La demande passe seule en « Total confirmé ».',
        why: 'Tant que vous n’avez rien confirmé, personne ne doit payer. C’est écrit sur la page que l’affilié a vue.',
        at: `/admin/affiliations/${BULLETIN}`,
        actions: [type<Club>(at('#aff-confirmed'), 'Total', '50'), click<Club>(onPage('Enregistrer le suivi'))],
        done: (c) => value(`affiliation-requests/${BULLETIN}/status`)(c) !== 'new',
      },
      {
        id: 'prevenir',
        title: 'Dites-le-lui',
        text: 'Cliquez sur **Écrire à l’affilié**. Votre messagerie s’ouvre avec le montant, le compte et la communication déjà écrits.',
        at: `/admin/affiliations/${BULLETIN}`,
        actions: [click<Club>(onPage('Écrire à l’affilié'))],
        done: (c) => c.left.some((o) => o.kind === 'message'),
      },
      {
        id: 'payer',
        title: 'Le virement est là',
        text: 'Dans **Statut**, choisissez « Payée ». C’est enregistré aussitôt.',
        why: 'Faites-le avant de créer la fiche : la cotisation y sera notée « À jour ». Dans l’autre ordre, elle resterait « En attente ».',
        at: `/admin/affiliations/${BULLETIN}`,
        actions: [pick<Club>(at('#aff-status'), 'Statut', 'Payée')],
        done: (c) => value(`affiliation-requests/${BULLETIN}/status`)(c) === 'paid',
      },
      {
        id: 'membre',
        title: 'Créez le membre',
        text: 'Plus bas, cliquez sur **Créer le membre**. Son adresse, son téléphone et son contact d’urgence passent dans sa fiche, sans rien recopier.',
        why: 'Le site n’écrit pas au nouveau membre. Après la création, **Inviter à se connecter** ouvre un e-mail déjà rédigé, avec le lien et la marche à suivre.',
        at: `/admin/affiliations/${BULLETIN}`,
        actions: [click<Club>(onPage('Créer le membre'))],
        done: (c) => added(c, 'members').length > 0,
      },
      {
        id: 'famille',
        title: 'Une famille, un seul bulletin',
        text: 'Camille Noël inscrit aussi Lou. Ouvrez son bulletin : le bouton propose les deux fiches d’un coup.',
        why: 'Lou n’a pas d’adresse e-mail : l’enfant est inscrit et assuré, mais ne peut pas se connecter. Une personne déjà dans l’annuaire est laissée de côté : mettez sa cotisation à jour à la main.',
        at: '/admin/affiliations',
        actions: [click<Club>(at(`.admin-page a[href="/admin/affiliations/${FAMILY}"]`), (c) => c.path.endsWith(FAMILY))],
        done: (c) => c.path.endsWith(FAMILY),
      },
    ],
    questions: [
      {
        id: 'comite-affiliations-ordre',
        ask: 'Pourquoi noter « Payée » avant de créer le membre ?',
        options: ['Sa cotisation sera « À jour » sur la fiche créée', 'Sinon la fiche ne peut pas être créée', 'Pour lui envoyer un reçu'],
        answer: 0,
        because: 'La fiche reprend l’état du bulletin au moment du clic. Trop tôt, elle dit « En attente ».',
      },
      {
        id: 'comite-affiliations-renouveler',
        ask: 'Nadia est déjà membre et renvoie un bulletin. Que faites-vous après son paiement ?',
        options: ['Vous mettez la cotisation à jour sur sa fiche', 'Vous créez une deuxième fiche', 'Rien, sa fiche suit toute seule'],
        answer: 0,
        because: 'Une adresse e-mail déjà connue est laissée de côté : la fiche n’est ni doublée, ni mise à jour.',
      },
      {
        id: 'comite-affiliations-fermer',
        ask: 'Comment fermer les inscriptions en fin de saison ?',
        options: ['Dans « Régler le formulaire », décochez « Accepter les bulletins »', 'En supprimant les bulletins reçus', 'En effaçant les tarifs'],
        answer: 0,
        because: 'Les réglages restent en place pour l’an prochain, et la page publique annonce que c’est fermé.',
      },
    ],
    keep: ['Confirmer, prévenir, encaisser, créer.', 'Un membre déjà inscrit se met à jour sur sa fiche.', 'Une fois par an : la saison et les tarifs du formulaire.'],
  },

  contacts: {
    start: '/admin/contacts',
    intro: 'Les questions du formulaire de contact arrivent ici, dans une boîte partagée par tout le comité. Le risque n’est pas d’en rater une : c’est que deux personnes répondent, ou aucune.',
    steps: [
      {
        id: 'lire',
        title: 'Un point rouge attend',
        text: 'Cliquez sur **Ouvrir**, sur la ligne de Claire Vermeulen. Le message passe en « Lu » pour tout le comité.',
        why: 'Vous l’ouvrez sans avoir le temps d’y répondre ? Remettez-le en **Nouveau** : sinon chacun croira que c’est réglé.',
        at: '/admin/contacts',
        actions: [click<Club>(at('.admin-page tbody tr button', 'Ouvrir'))],
        done: (c) => value(`contact-requests/${LETTER}/status`)(c) !== 'new',
      },
      {
        id: 'repondre',
        title: 'Répondez, puis dites-le',
        text: 'Cliquez sur **Répondre par e-mail** : votre messagerie s’ouvre, l’adresse est prête. Une fois le message parti, touchez **Répondu**.',
        why: 'Le site ne voit pas votre messagerie. Ce bouton est la seule trace que vous laissez aux autres : votre nom et l’heure.',
        at: '/admin/contacts',
        actions: [
          click<Club>(at('.admin-page tbody tr button', 'Ouvrir'), (c) => c.sees(inDialog('Répondre par e-mail'))),
          click<Club>(inDialog('Répondre par e-mail'), (c) => c.left.some((o) => o.kind === 'message')),
          click<Club>(inDialog('Répondu')),
        ],
        done: (c) => value(`contact-requests/${LETTER}/status`)(c) === 'replied',
      },
      {
        id: 'noter',
        title: 'Laissez un mot aux autres',
        text: 'Dans **Notes internes du comité**, écrivez ce qui est convenu, puis **Enregistrer les notes**. Claire ne les verra jamais.',
        at: '/admin/contacts',
        actions: [
          click<Club>(at('.admin-page tbody tr button', 'Ouvrir'), (c) => c.sees(inDialog('Répondre par e-mail'))),
          type<Club>(at('dialog[open] textarea'), 'Notes', 'Invitée à la sortie de samedi. Anne lui envoie le bulletin.'),
          click<Club>(inDialog('Enregistrer les notes')),
        ],
        done: (c) => Boolean(value(`contact-requests/${LETTER}/adminNotes`)(c)),
      },
    ],
    questions: [
      {
        id: 'comite-contacts-repondu',
        ask: 'Vous avez répondu depuis votre messagerie. Le site le sait-il ?',
        options: ['Non, il faut toucher « Répondu »', 'Oui, dès l’envoi', 'Oui, quand la personne répond'],
        answer: 0,
        because: 'La réponse part de votre propre adresse. Sans ce statut, un collègue répondra une deuxième fois.',
      },
      {
        id: 'comite-contacts-ranger',
        ask: 'Comment sortir un vieux message de la boîte sans le perdre ?',
        options: ['Le passer en « Archivé »', 'Le supprimer', 'Le remettre en « Nouveau »'],
        answer: 0,
        because: '« Archivé » se retrouve toujours avec le filtre du même nom. « Supprimer » efface pour de bon.',
      },
    ],
    keep: ['Répondre, puis toucher « Répondu ».', 'Pas le temps ? Remettre en « Nouveau ».', 'Les notes restent au comité.'],
  },

  groupes: {
    start: '/admin/groupes',
    intro: 'GR1, GR2, Gravel : ces noms s’affichent dans le sondage, sur l’accueil, dans les fiches et les statistiques. Ils se changent ici, une seule fois, et tout suit.',
    stage: (club) => ({
      ...club,
      'group-settings': {
        groups: [
          { code: 'A', label: 'GR1' },
          { code: 'B', label: 'GR2' },
          { code: 'BC', label: 'GR3' },
          { code: 'C', label: 'GR4' },
          { code: 'VTT', label: 'VTT' },
          { code: 'Gravel', label: 'Gravel' },
        ],
      },
    }),
    steps: [
      {
        id: 'code-nom',
        title: 'Un code, un nom',
        text: 'À gauche, le code rangé dans les fiches : il ne change jamais. À droite, le nom que tout le monde lit : vous le choisissez.',
        why: 'C’est pour cela que renommer un groupe ne casse pas l’historique : les fiches gardent leur code.',
        at: '/admin/groupes',
        actions: [look<Club>(at('#groupes-list'))],
      },
      {
        id: 'renommer',
        title: 'Renommez Gravel',
        text: 'Sur la dernière ligne, remplacez le **Nom affiché** par « Chemins ». L’aperçu change tout de suite. Puis **Enregistrer les groupes**.',
        why: 'Rien n’est en ligne avant ce dernier clic.',
        at: '/admin/groupes',
        actions: [type<Club>(at('#groupes-list ol > li:last-child input[id^="label-"]'), 'Nom affiché', 'Chemins', true), click<Club>(onPage('Enregistrer les groupes'))],
        done: (c) => labelOf(c.world, 'Gravel') !== labelOf(c.before, 'Gravel'),
      },
      {
        id: 'partout',
        title: 'Vérifiez ailleurs',
        text: 'Ouvrez **Membres du Club** dans le menu : le nouveau nom y est déjà. Les membres le liront aussi dans le sondage.',
        actions: [openSection('Membres du Club', '/admin/members')],
        done: (c) => c.path === '/admin/members',
      },
    ],
    questions: [
      {
        id: 'comite-groupes-historique',
        ask: 'Vous renommez GR3 en « Tranquille ». Que deviennent les sorties de l’an dernier ?',
        options: ['Elles affichent le nouveau nom, rien n’est perdu', 'Elles gardent l’ancien nom', 'Elles sortent des statistiques'],
        answer: 0,
        because: 'Tout est rangé sous le code du groupe. Le nom n’est qu’une étiquette posée dessus.',
      },
      {
        id: 'comite-groupes-gr2',
        ask: 'Dans le sondage, GR2+ et GR2− sont-ils deux groupes ?',
        options: ['Non, deux parcours d’un même groupe', 'Oui, avec deux lignes ici', 'Oui, mais seulement en été'],
        answer: 0,
        because: 'GR2+ suit le parcours du GR1, GR2− en prend un plus court. Dans vos totaux, les deux comptent pour GR2.',
      },
    ],
    keep: ['Le code ne bouge pas, le nom si.', 'Un nom changé ici change partout.', 'À toucher une fois par an, pas plus.'],
  },
};
