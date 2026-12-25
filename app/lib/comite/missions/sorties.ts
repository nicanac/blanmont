/** « Les sorties »: the week of a road captain, from Monday's poll to the green square. */
import { goTo, look, pick, type, click } from '@/app/lib/brevet/steps';
import { pollSaturday } from '@/app/lib/brevet/world';
import { addDaysIso, brusselsTodayIso } from '@/app/lib/poll-selection';
import { formatRideDay } from '@/app/utils/format';
import { added, field, row, rows, type C, type Club, type Lesson, type Row } from '../club';
import { at, onPage, openSection, section } from '../targets';

const today = (): string => brusselsTodayIso(new Date());
/** Saturday of the open poll, and the ride of that day. */
const saturday = (): string => pollSaturday(today());
const RIDE = (): string => `brevet-sortie-${saturday()}`;
const POLL = (): string => `brevet-sondage-${saturday()}`;
const without = (club: Club, node: string, id: string): Club => ({
  ...club,
  [node]: Object.fromEntries(Object.entries((club[node] ?? {}) as Club).filter(([key]) => key !== id)),
});
const patch = (club: Club, node: string, id: string, fields: Club): Club => ({
  ...club,
  [node]: { ...(club[node] as Club), [id]: { ...((club[node] as Club)[id] as Club), ...fields } },
});

/* Sondages */

const openPoll = (c: C): Row | undefined => rows(c.world, 'weekend-polls').find((p) => p.status === 'active');
const pollPage = (c: C): boolean => /^\/admin\/sondages\/[^/]+$/.test(c.path) && !c.path.endsWith('/new');

/* Calendrier */

/** A Wednesday in two weeks, when nothing is planned. */
const freeDay = (): string => addDaysIso(saturday(), 11);

/* Pointage */

export const present = (club: Club, ride: string): Record<string, unknown> => (field(club, `attendance/${ride}/members`) ?? {}) as Record<string, unknown>;
const nameIn = (club: Club, id: string): string => String(row(club, `members/${id}`)?.name ?? '');
const riders = (club: Club): Row[] => rows(club, 'members').filter((m) => m.id.startsWith('brevet-'));
/** Announced in the poll but not at the departure, and there without having answered. */
const NO_SHOW = 'brevet-camille';
const SURPRISE = 'brevet-karim';

/* Carré Vert */

/** Last Saturday's, a week older on a Saturday (as in the members' practice). */
export const lastRide = (club: Club): Row => row(club, `calendar-events/brevet-sortie-${addDaysIso(saturday(), saturday() === addDaysIso(today(), 7) ? -14 : -7)}`) as Row;
const forgotten = (club: Club): Row => riders(club).find((m) => !present(club, lastRide(club).id)[m.id]) as Row;
/** Always there that day (world.ts). */
export const MISTAKEN = 'brevet-olivier';
const listDay = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const SORTIES: Record<string, Lesson> = {
  sondages: {
    start: '/admin/sondages',
    intro:
      'Lundi matin. Le site crée d’habitude le sondage tout seul, à partir de la sortie du samedi. Aujourd’hui il ne l’a pas fait : à vous de l’ouvrir, puis de lire ce que le peloton répond.',
    stage: (club) => without(without(club, 'weekend-polls', POLL()), 'weekend-poll-responses', POLL()),
    steps: [
      {
        id: 'nouveau',
        title: 'Commencez un sondage',
        text: 'Cliquez sur **Nouveau Sondage**. Le bouton **Générer pour ce week-end**, à côté, ferait la même chose d’un coup : ici, vous passez par le formulaire pour voir ce qu’il contient.',
        at: '/admin/sondages',
        actions: [goTo<Club>('/admin/sondages/new', onPage('Nouveau Sondage'))],
        done: (c) => c.path === '/admin/sondages/new',
      },
      {
        id: 'publier',
        title: 'Reprenez la sortie du samedi',
        text: 'Le site a trouvé la sortie au calendrier. Cliquez sur **Utiliser les infos de la sortie du samedi**, relisez, puis sur **Créer et publier le sondage**.',
        why: 'Le statut « Actif » ouvre le sondage aussitôt et prévient les téléphones des membres. « Brouillon » le garde pour vous. Un nouveau sondage actif ferme l’ancien : les membres devraient alors répondre à nouveau.',
        at: '/admin/sondages/new',
        actions: [
          click<Club>(onPage('Utiliser les infos de la sortie du samedi'), (c) => c.sees(onPage('Infos appliquées', 'span'))),
          click<Club>(onPage('Créer et publier le sondage')),
        ],
        done: (c) => Boolean(openPoll(c)),
        scene: {
          when: (c) => Boolean(openPoll(c)),
          after: 0,
          play: (club) => {
            const poll = rows(club, 'weekend-polls').find((p) => p.status === 'active');
            const answers = (field(club, `weekend-poll-responses/brevet-sondage-${addDaysIso(saturday(), -7)}`) ?? {}) as Record<string, Club>;
            if (!poll) return club;
            const late = Object.fromEntries(Object.entries(answers).map(([id, r]) => [id, { ...r, pollId: poll.id, updatedAt: new Date().toISOString() }]));
            return { ...club, 'weekend-poll-responses': { ...(club['weekend-poll-responses'] as Club), [poll.id]: late } };
          },
          notice: { who: 'Le peloton', text: 'Les téléphones ont sonné : six membres ont déjà répondu.' },
        },
      },
      {
        id: 'reponses',
        title: 'Lisez les réponses',
        text: 'Le sondage est en tête de liste. Ouvrez ses **Réponses**.',
        at: '/admin/sondages',
        actions: [click<Club>(onPage(/^Réponses de/), pollPage)],
        done: pollPage,
      },
      {
        id: 'groupes',
        title: 'Combien de groupes samedi ?',
        text: 'Le tableau croise les créneaux et les groupes. **Total présents** compte chaque membre une fois, même s’il roule samedi et dimanche.',
        why: 'Un groupe de deux n’est pas un groupe. Si un niveau est presque vide, proposez-lui le vendredi de rejoindre le groupe voisin.',
        actions: [look<Club>([at('#admin-sondage-heatgrid'), at('.admin-page h2', 'Présences du week-end')])],
      },
      {
        id: 'whatsapp',
        title: 'Annoncez-le au peloton',
        text: 'Cliquez sur **Copier le texte WhatsApp**. Les noms sont rangés par créneau et par groupe : il ne reste qu’à coller le texte dans la conversation du club.',
        actions: [click<Club>(onPage('Copier le texte WhatsApp'))],
        done: (c) => c.sees(onPage('Copié dans le presse-papier !')),
      },
      {
        id: 'cloturer',
        title: 'Vendredi soir : clôturez',
        text: 'Revenez à la liste des sondages, puis choisissez **Clôturé** dans la case du sondage ouvert.',
        why: 'Le site le fait seul quand le sondage suivant s’ouvre. Clôturer plus tôt sert à arrêter les groupes. Les réponses restent lisibles ici.',
        actions: [
          click<Club>([onPage('Retour à la liste des sondages'), ...section('Sondages week-end')], (c) => c.path === '/admin/sondages'),
          pick<Club>(at('.admin-page [role="combobox"]'), 'Statut', 'Clôturé'),
        ],
        done: (c) => rows(c.world, 'weekend-polls').length > 0 && !openPoll(c),
      },
    ],
    questions: [
      {
        id: 'comite-sondage-second',
        ask: 'Un sondage est ouvert et vous voulez changer un mot du texte. Que faire ?',
        options: ['Modifier le sondage ouvert', 'En créer un second, plus propre', 'Le supprimer et recommencer'],
        answer: 0,
        because: 'Un second sondage ferme le premier, et chacun doit répondre à nouveau. Modifier garde les réponses.',
      },
      {
        id: 'comite-sondage-lundi',
        ask: 'Qui ouvre le sondage, une semaine normale ?',
        options: ['Le site, le lundi matin', 'Le capitaine, le vendredi', 'Le premier membre qui répond'],
        answer: 0,
        because: 'Il reprend le lieu, l’heure et les remarques de la sortie du samedi. Le calendrier doit donc être juste avant le lundi.',
      },
      {
        id: 'comite-sondage-presents',
        ask: 'Que compte « Total présents » ?',
        options: ['Les membres qui roulent au moins une fois', 'Toutes les réponses, absents compris', 'Les kilomètres du week-end'],
        answer: 0,
        because: 'Celui qui roule samedi et dimanche compte une fois. Les absents ont leur propre ligne.',
      },
    ],
    keep: ['Le lundi, le site s’en charge. Vous lisez le vendredi.', 'Un sondage ouvert se modifie, il ne se refait pas.', 'Le texte WhatsApp est prêt à coller.'],
  },

  calendrier: {
    start: '/admin/events',
    intro:
      'Le sondage, l’accueil, l’agenda des membres et la feuille de départ lisent tous la même source : ce calendrier. Une heure fausse ici est fausse partout.',
    steps: [
      {
        id: 'saison',
        title: 'La saison en une bande',
        text: 'Une marque par sortie. En vert, le parcours est lié. En orange, une sortie attend encore son fichier GPS. Un clic sur une marque ouvre la sortie.',
        at: '/admin/events',
        actions: [look<Club>(at('#events-season'))],
      },
      {
        id: 'nouvelle',
        title: 'Une sortie en semaine',
        text: 'Le GR3 veut rouler un mercredi matin. Cliquez sur **Nouvelle Sortie**.',
        at: '/admin/events',
        actions: [goTo<Club>('/admin/events/new', onPage('Nouvelle Sortie'))],
        done: (c) => c.path === '/admin/events/new',
      },
      {
        id: 'remplir',
        title: 'Le strict nécessaire',
        text: 'La date et le lieu suffisent. Ajoutez l’heure et un parcours du catalogue, puis cliquez sur **Créer l’événement**.',
        why: 'S’il y a déjà une sortie ce jour-là, le site vous la montre avant d’en créer une deuxième.',
        at: '/admin/events/new',
        actions: [
          { do: 'type', on: at('#isoDate'), label: 'Date', value: freeDay, says: () => formatRideDay(freeDay()) },
          type<Club>(at('#location'), 'Lieu', 'Gentinnes'),
          type<Club>(at('#departure'), 'Heure de départ', '9h30'),
          pick<Club>(at('#traceId'), 'Trace du catalogue', 'Walhain et le Nil'),
          click<Club>(onPage('Créer l’événement')),
        ],
        done: (c) => added(c, 'calendar-events').length > 0,
      },
      {
        id: 'avancer',
        title: 'Pluie samedi : avancez le départ',
        text: 'Ouvrez **Modifier** sur la sortie de samedi, mettez **12h30** comme heure de départ, puis **Enregistrer**.',
        why: 'L’accueil et la feuille de départ suivent aussitôt. Les agendas des téléphones peuvent prendre une heure : pour un changement de dernière minute, envoyez aussi une notification.',
        actions: [
          click<Club>(at('.admin-page [aria-label^="Modifier la sortie"]', () => `Modifier la sortie du ${formatRideDay(saturday())}`), (c) => c.path.includes('/edit')),
          type<Club>(at('#departure'), 'Heure de départ', '12h30', true),
          click<Club>(onPage('Enregistrer')),
        ],
        at: '/admin/events',
        done: (c) => /^12\s*h\s*30$/i.test(String(row(c.world, `calendar-events/${RIDE()}`)?.departure)),
      },
      {
        id: 'annee',
        title: 'L’année d’un coup d’œil',
        text: 'Ouvrez **Planning annuel**. Un clic sur un jour libre y pose une sortie, et une sortie se copie d’un jour à l’autre.',
        at: '/admin/events',
        actions: [goTo<Club>('/admin/events/planning', onPage('Planning annuel'))],
        done: (c) => c.path === '/admin/events/planning',
      },
      {
        id: 'saison-entiere',
        title: 'Bâtir une saison sans la recopier',
        text: 'Deux autres boutons de la page précédente vous attendent en janvier. **Préremplir** propose un samedi et un dimanche par week-end. **Importer PDF** lit le calendrier officiel du club. Rien n’est enregistré avant votre accord.',
        actions: [look<Club>(at('.admin-page h1'))],
      },
    ],
    questions: [
      {
        id: 'comite-calendrier-source',
        ask: 'Vous corrigez l’heure d’une sortie au calendrier. Que faut-il corriger d’autre ?',
        options: ['Rien : l’accueil et la feuille de départ suivent', 'L’accueil, puis la feuille de départ', 'Chaque agenda de membre'],
        answer: 0,
        because: 'Tout lit le même calendrier. Seul le texte d’un sondage déjà ouvert ne change pas : modifiez-le aussi.',
      },
      {
        id: 'comite-calendrier-orange',
        ask: 'Une marque orange dans la bande de la saison ?',
        options: ['Une sortie à venir sans fichier GPS', 'Une sortie annulée', 'Un jour férié'],
        answer: 0,
        because: 'Liez-lui un parcours du catalogue : la marque passe au vert, et les membres peuvent le télécharger.',
      },
      {
        id: 'comite-calendrier-double',
        ask: 'Vous importez le PDF du club alors que trois dates sont déjà au calendrier. Que deviennent-elles ?',
        options: ['Elles restent telles quelles', 'Elles sont remplacées', 'Elles sont en double'],
        answer: 0,
        because: 'Une date qui a déjà une sortie n’est jamais touchée, ni par l’import, ni par Préremplir.',
      },
    ],
    keep: ['Le calendrier est la seule source : juste ici, juste partout.', 'Complet avant le lundi matin, le sondage le reprend.', 'Annulée ? Prévenez aussi par notification.'],
  },

  traces: {
    start: '/admin/traces',
    intro: 'Jeudi soir. La sortie de samedi n’a pas encore son parcours, et les membres attendent le fichier pour leur compteur. Le catalogue du club est là pour ça.',
    stage: (club) => patch(club, 'calendar-events', RIDE(), { traceId: null, gpxUrl: null, traces: null }),
    steps: [
      {
        id: 'chercher',
        title: 'Retrouvez un parcours',
        text: 'Écrivez « Dyle » dans la recherche de la bibliothèque. Un nom, un départ ou une arrivée suffisent.',
        at: '/admin/traces',
        actions: [type<Club>(at('#traces-library input[type="search"]'), 'Recherche', 'Dyle')],
        done: (c) => c.sees({ among: '#traces-library p, #traces-library span', name: /^\d+ sur \d+ parcours$/ }),
      },
      {
        id: 'corriger',
        title: 'Corrigez sa fiche',
        text: 'La route vient d’être refaite. Ouvrez la fiche avec le crayon, passez l’**État revêtement (1–7)** à 7, puis cliquez sur **Enregistrer les modifications**.',
        why: 'De 1, impraticable, à 7, un billard. C’est ce que regarde un membre avant de choisir ses pneus.',
        actions: [
          click<Club>(at('.admin-page a[href="/admin/traces/brevet-dyle/edit"]'), (c) => c.path.endsWith('/edit')),
          pick<Club>(at('#edit-road-condition'), 'État revêtement', '7 / 7'),
          click<Club>(onPage('Enregistrer les modifications')),
        ],
        done: (c) => JSON.stringify(row(c.world, 'traces/brevet-dyle')) !== JSON.stringify(row(c.before, 'traces/brevet-dyle')),
      },
      {
        id: 'lier',
        title: 'Donnez-le à la sortie de samedi',
        text: 'Sous la bibliothèque, chaque sortie à venir attend sa trace. À la première, choisissez « Les côtes de la Dyle » comme **Trace du catalogue**, puis cliquez sur **Lier**.',
        why: 'Quand la météo est connue, le site propose les parcours qui partent face au vent et reviennent dans le dos.',
        at: '/admin/traces',
        actions: [
          pick<Club>(at('#traces-event-links-section [role="combobox"][id$="-trace-0"]'), 'Trace du catalogue', 'Les côtes de la Dyle'),
          click<Club>(at('#traces-event-links-section button[type="submit"]')),
        ],
        done: (c) => row(c.world, `calendar-events/${RIDE()}`)?.traceId === 'brevet-dyle',
      },
      {
        id: 'ajouter',
        title: 'Ajoutez un parcours depuis un lien',
        text: 'Cliquez sur **Ajouter une trace**, collez le lien du parcours, puis **Lire le lien**. Le nom, la distance, le dénivelé et la carte se remplissent.',
        why: 'Garmin Connect, Komoot et Strava fonctionnent, si le parcours est visible par tous. Un fichier .gpx passe par « Saisir à la main ».',
        at: '/admin/traces',
        actions: [
          click<Club>(onPage('Ajouter une trace', 'a[href="/admin/add-trace"]'), (c) => c.path === '/admin/add-trace'),
          type<Club>(at('#add-trace-link'), 'Lien', 'https://connect.garmin.com/app/course/123456789'),
          click<Club>(onPage('Lire le lien')),
        ],
        done: (c) => c.sees(at('#trace-name')),
      },
      {
        id: 'enregistrer',
        title: 'Relisez, puis enregistrez',
        text: 'Tout vient du lien, rien n’est encore au catalogue. Relisez le nom, puis cliquez sur **Ajouter le parcours**.',
        why: 'Les membres qui ont demandé les nouvelles traces reçoivent une notification. Un nom clair vaut mieux que « Course 4 ».',
        actions: [click<Club>(onPage('Ajouter le parcours'))],
        done: (c) => added(c, 'traces').length > 0,
      },
    ],
    questions: [
      {
        id: 'comite-trace-lier',
        ask: 'Comment donner un parcours aux membres pour samedi ?',
        options: ['Lier une trace du catalogue à la sortie', 'L’envoyer par e-mail à chacun', 'L’ajouter à la galerie'],
        answer: 0,
        because: 'Une fois liée, la trace se télécharge depuis l’accueil, le calendrier et le sondage.',
      },
      {
        id: 'comite-trace-ranger',
        ask: 'Un parcours n’est plus praticable, mais le chantier finira un jour. Que faire ?',
        options: ['Lui donner le statut « Archivé »', 'Le supprimer', 'Effacer son nom'],
        answer: 0,
        because: 'Supprimer est définitif. « Archivé » le met de côté sans le perdre.',
      },
      {
        id: 'comite-trace-planif',
        ask: 'À quoi sert le planificateur ?',
        options: ['À dessiner une boucle et à lire le vent au départ', 'À compter les kilomètres des membres', 'À réserver la salle'],
        answer: 0,
        because: 'Il suit les routes entre vos points, colore le tracé selon le vent et enregistre le parcours au catalogue.',
      },
    ],
    keep: ['Jeudi ou vendredi : liez la trace du week-end.', 'Un lien collé remplit la fiche tout seul.', '« Archivé » plutôt que supprimé.'],
  },

  notifications: {
    start: '/admin/notifications',
    intro: 'Verglas annoncé samedi matin. Il est vendredi soir, et une page que personne ne lit ne sert à rien. Un message court, sur les téléphones, oui.',
    steps: [
      {
        id: 'ecrire',
        title: 'Dites tout dans le titre',
        text: 'Le titre se lit sur l’écran verrouillé. Remplissez **Titre**, **Message** et **Lien (facultatif)**.',
        why: '« Info importante » oblige à ouvrir le téléphone. « Sortie de samedi annulée » a tout dit.',
        at: '/admin/notifications',
        actions: [
          type<Club>(at('#push-title'), 'Titre', 'Sortie de samedi annulée'),
          type<Club>(at('#push-body'), 'Message', 'Verglas annoncé. Rendez-vous dimanche à 9h, place de la Féchère.'),
          type<Club>(at('#push-url'), 'Lien', '/calendrier'),
        ],
        done: (c) => c.sees(at('.admin-page button:not([disabled])', 'M’envoyer un test')) && c.sees({ css: '#push-url:not(:placeholder-shown)' }),
      },
      {
        id: 'test',
        title: 'Essayez-le sur vous',
        text: 'Cliquez sur **M’envoyer un test**. Sur le vrai site, votre téléphone sonne : relisez l’heure et le lieu comme un membre les lira.',
        at: '/admin/notifications',
        actions: [click<Club>(onPage('M’envoyer un test'))],
        done: (c) => added(c, 'push-notifications').some((n) => n.kind === 'test'),
      },
      {
        id: 'envoyer',
        title: 'Envoyez',
        text: 'Cliquez sur **Envoyer aux membres**, puis confirmez. Le bouton annonce le nombre de téléphones qui vont sonner.',
        why: 'Un message parti ne se rattrape pas. Et il n’atteint que les membres qui ont activé les notifications : pour une annulation, doublez toujours avec WhatsApp.',
        at: '/admin/notifications',
        actions: [click<Club>(onPage('Envoyer aux membres'), (c) => c.sees(onPage(/^Confirmer/))), click<Club>(onPage(/^Confirmer/))],
        done: (c) => added(c, 'push-notifications').some((n) => n.kind !== 'test'),
      },
      {
        id: 'historique',
        title: 'Vérifiez l’arrivée',
        text: 'L’historique garde chaque envoi, avec le nombre d’appareils atteints. Le site y ajoute les siens : l’ouverture du sondage et les nouvelles traces.',
        actions: [look<Club>(at('#notifications-history'))],
      },
    ],
    questions: [
      {
        id: 'comite-notif-tous',
        ask: 'Une notification atteint-elle tout le club ?',
        options: ['Non, seulement ceux qui les ont activées', 'Oui, tous les membres', 'Oui, sauf les absents'],
        answer: 0,
        because: 'Chaque membre choisit ce qu’il reçoit. Pour une information vitale, ajoutez WhatsApp ou un e-mail.',
      },
      {
        id: 'comite-notif-sondage',
        ask: 'Faut-il annoncer l’ouverture du sondage à la main ?',
        options: ['Non, le site le fait seul', 'Oui, chaque lundi', 'Oui, à chaque réponse'],
        answer: 0,
        because: 'Le sondage et les nouvelles traces partent tout seuls. Un rappel de plus fatigue, et les gens coupent tout.',
      },
    ],
    keep: ['Le titre dit tout.', 'Un test sur vous, puis l’envoi.', 'Annulation : notification et WhatsApp.'],
  },

  pointage: {
    start: '/admin/pointage-express',
    intro: 'Samedi, un quart d’heure avant le départ, place de la Féchère. Le peloton arrive, vous avez votre téléphone. Une minute pour savoir qui roule.',
    steps: [
      {
        id: 'feuille',
        title: 'La liste est déjà à moitié faite',
        text: 'La page a choisi la sortie, et coché ceux qui l’ont annoncée au sondage. Un anneau par groupe montre combien sont là, sur combien d’attendus.',
        why: 'Ouvrez la page une fois chez vous : elle continue ensuite sans réseau, et envoie vos pointages quand il revient.',
        at: '/admin/pointage-express',
        actions: [look<Club>(at('#express-event-select'))],
      },
      {
        id: 'arrive',
        title: 'Karim arrive sans avoir prévenu',
        text: 'Cherchez son nom, puis touchez sa ligne : il est pointé.',
        at: '/admin/pointage-express',
        actions: [
          type<Club>(at('#express-member-search'), 'Recherche', 'Karim', true),
          click<Club>(at('.admin-page button[aria-pressed]', 'Karim Haddad'), (c) => SURPRISE in present(c.world, RIDE())),
        ],
        done: (c) => SURPRISE in present(c.world, RIDE()),
      },
      {
        id: 'absente',
        title: 'Camille ne vient pas',
        text: 'Camille s’était annoncée, elle est malade. Trouvez-la et touchez sa ligne pour la retirer.',
        why: 'Une case cochée compte au Carré Vert. Retirer les absents, c’est la seule règle du challenge qui dépend de vous.',
        at: '/admin/pointage-express',
        actions: [
          type<Club>(at('#express-member-search'), 'Recherche', 'Camille', true),
          click<Club>(at('.admin-page button[aria-pressed]', 'Camille'), (c) => !(NO_SHOW in present(c.world, RIDE()))),
        ],
        done: (c) => !(NO_SHOW in present(c.world, RIDE())),
      },
      {
        id: 'urgence',
        title: 'La personne à prévenir',
        text: 'Le bouclier, au bout de chaque ligne, ouvre le contact d’urgence. Ouvrez celui du coureur affiché.',
        why: 'En cas d’accident, le 112 d’abord. Ensuite le bouclier : l’appel part d’un geste. Un bouclier orange veut dire que personne n’est renseigné, demandez-le avant de partir.',
        at: '/admin/pointage-express',
        actions: [click<Club>(at('.admin-page button[aria-label^="Fiche urgence ICE"]'), (c) => c.sees(at('[role="dialog"]', /Appeler le contact ICE/)))],
        done: (c) => c.sees(at('[role="dialog"]', /Appeler le contact ICE/)),
      },
      {
        id: 'terminer',
        title: 'Au retour, terminez la sortie',
        text: 'Fermez la fiche, puis touchez **Terminer la sortie**. Les capitaines et les administrateurs reçoivent la liste, pour vérifier le Carré Vert.',
        at: '/admin/pointage-express',
        actions: [
          click<Club>(at('[role="dialog"] button', 'Fermer la fiche ICE')),
          click<Club>(onPage('Terminer la sortie')),
        ],
        done: (c) => Boolean(field(c.world, `attendance/${RIDE()}/endMail`)) || c.sees(onPage('Renvoyer la liste')),
      },
    ],
    questions: [
      {
        id: 'comite-pointage-reseau',
        ask: 'Pas de réseau au départ. Que faire ?',
        options: ['Pointer normalement, cela partira plus tard', 'Noter sur un papier', 'Reporter le départ'],
        answer: 0,
        because: 'Vos touches sont gardées sur le téléphone. Ne videz pas le navigateur et ne changez pas d’appareil avant l’envoi.',
      },
      {
        id: 'comite-pointage-coche',
        ask: 'Pourquoi certains coureurs sont-ils cochés dès l’ouverture ?',
        options: ['Ils ont répondu présent au sondage', 'Ils ont payé leur cotisation', 'Ils sont capitaines'],
        answer: 0,
        because: 'La cotisation en règle, c’est le point vert après le nom. La case cochée vient du sondage : décochez les absents.',
      },
      {
        id: 'comite-pointage-ice',
        ask: 'Un accident pendant la sortie. Le premier geste ?',
        options: ['Appeler le 112', 'Toucher le bouclier', 'Terminer la sortie'],
        answer: 0,
        because: 'Les secours d’abord. Le bouclier donne ensuite la personne à prévenir, avec son numéro.',
      },
    ],
    keep: ['Ouvrez la page chez vous avant de partir.', 'Décochez ceux qui ne sont pas venus.', 'Le bouclier donne le contact d’urgence.'],
  },

  'carre-vert': {
    start: '/admin/carre-vert',
    intro: 'Dimanche soir, un message : « J’ai roulé samedi, mais je n’ai pas mon carré. » Le site calcule tout seul. Vous, vous corrigez une présence, jamais un total.',
    steps: [
      {
        id: 'sortie',
        title: 'Ouvrez la sortie de samedi',
        text: 'La liste de gauche montre les sorties passées, avec leur nombre de présents. Choisissez celle de samedi dernier.',
        phoneText: 'La liste montre les sorties passées, avec leur nombre de présents. Choisissez celle de samedi dernier.',
        at: '/admin/carre-vert',
        actions: [
          click<Club>(at('#carre-vert-events-list button', (c) => listDay(String(lastRide(c.world).isoDate))), (c) => c.sees(at('#attendance-member-search'))),
        ],
        done: (c) => c.sees(at('#attendance-member-search')),
      },
      {
        id: 'ajouter',
        title: (c) => `Rendez son carré à ${nameIn(c.world, forgotten(c.mission).id)}`,
        text: (c) => `Cherchez ${nameIn(c.world, forgotten(c.mission).id).split(' ')[0]}, puis cochez la case devant son nom.`,
        why: 'Un carré par week-end au maximum : samedi et dimanche ne comptent qu’une fois. Une sortie en semaine inscrite au calendrier en donne un aussi.',
        actions: [
          type<Club>(at('#attendance-member-search'), 'Recherche', (c) => nameIn(c.world, forgotten(c.mission).id), true),
          click<Club>(at('.admin-page button', (c) => `Pointer ${nameIn(c.world, forgotten(c.mission).id)}`), (c) => forgotten(c.mission).id in present(c.world, lastRide(c.mission).id)),
        ],
        done: (c) => forgotten(c.mission).id in present(c.world, lastRide(c.mission).id),
      },
      {
        id: 'retirer',
        title: 'Olivier n’a pas roulé',
        text: 'Sa réponse au sondage l’avait coché d’avance, et personne ne l’a retiré au départ. Décochez sa case.',
        actions: [
          type<Club>(at('#attendance-member-search'), 'Recherche', 'Olivier', true),
          click<Club>(at('.admin-page button', 'Retirer Olivier Stassart'), (c) => !(MISTAKEN in present(c.world, lastRide(c.mission).id))),
        ],
        done: (c) => !(MISTAKEN in present(c.world, lastRide(c.mission).id)),
      },
      {
        id: 'saison',
        title: 'Toute la saison sur une feuille',
        text: 'Plus bas, une ligne par membre et une colonne par sortie. Le classement que voient les membres vient de là, il est déjà recalculé.',
        why: 'La saison dure une année civile. Le 1er janvier, le compteur repart à zéro, et les anciennes saisons restent consultables.',
        actions: [look<Club>(at('#carre-vert-season-year'))],
      },
    ],
    questions: [
      {
        id: 'comite-carre-weekend',
        ask: 'Un membre roule samedi et dimanche. Combien de carrés ?',
        options: ['Un', 'Deux', 'Aucun, il faut trois sorties'],
        answer: 0,
        because: 'Un carré par week-end au maximum. Une sortie en semaine, inscrite au calendrier, en ajoute un.',
      },
      {
        id: 'comite-carre-corriger',
        ask: 'Le total d’un membre vous paraît faux. Que corrigez-vous ?',
        options: ['Ses présences, sortie par sortie', 'Son total', 'Son groupe'],
        answer: 0,
        because: 'Le total se calcule tout seul à partir des présences. Corrigez une présence, il suit.',
      },
    ],
    keep: ['On coche une présence, jamais un total.', 'Un carré par week-end, au plus.', 'Remise à zéro le 1er janvier.'],
  },
};

/** For the exam and the guides. */
export const NEXT_RIDE = RIDE;
export const openRides = openSection('Événements & Sorties', '/admin/events');
