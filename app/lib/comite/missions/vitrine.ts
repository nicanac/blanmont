/** « La vitrine »: what the club shows. */
import { click, look, pick, type } from '@/app/lib/brevet/steps';
import { brusselsTodayIso } from '@/app/lib/poll-selection';
import { formatShortDate } from '@/app/utils/date';
import { added, field, rows, type C, type Club, type Lesson } from '../club';
import { at, onPage } from '../targets';

const value = (path: string) => (c: C): unknown => field(c.world, path);
const DRAFT = 'article-3';
/** The last ride of the calendar that is over: the photos are from that day. */
const lastRide = (c: C): string => rows(c.world, 'calendar-events').map((e) => String(e.isoDate)).filter((day) => day < brusselsTodayIso()).sort().at(-1) ?? '';
const slides = (club: Club): string => ((field(club, 'hero-settings/slides') ?? []) as { id: string }[]).map((s) => s.id).join();
const wizard = (step: string) => (c: C): boolean => c.sees(at(step));
const NEXT = at('#galerie-wizard-section button[type="submit"]', 'Suivant');

export const VITRINE: Record<string, Lesson> = {
  articles: {
    start: '/admin/blog',
    intro: 'Un article met une minute à paraître et reste des années. Il s’écrit en trois morceaux : un titre, deux phrases qui donnent envie, et le récit.',
    steps: [
      {
        id: 'accroche',
        title: 'Un titre et une accroche',
        text: 'Cliquez sur **Nouvel article**. Écrivez le **Titre de l’article**, puis l’**Extrait** : deux phrases qui se lisent aussi sur l’accueil et dans un partage WhatsApp.',
        at: '/admin/blog',
        actions: [
          click<Club>(onPage('Nouvel article', 'a[href="/admin/blog/new"]'), (c) => c.path === '/admin/blog/new'),
          type<Club>(at('#title'), 'Titre', 'Vingt-deux au départ malgré la pluie'),
          type<Club>(at('#excerpt'), 'Extrait', 'Quatre heures de bruine, deux crevaisons et une tarte au sucre à l’arrivée. Récit du samedi.'),
        ],
        done: (c) => c.path === '/admin/blog/new' && c.sees(at('#title:not(:placeholder-shown)')) && c.sees(at('#excerpt:not(:placeholder-shown)')),
      },
      {
        id: 'brouillon',
        title: 'Le récit, en brouillon d’abord',
        text: 'Écrivez le contenu, décochez **Publié**, puis **Créer l’article**. Il est dans la liste, et invisible sur le site.',
        why: 'Laissez-le dormir une nuit ou faites-le relire. Publié trop vite, un nom mal écrit est lu par tout le club.',
        actions: [
          type<Club>(at('.admin-page [contenteditable="true"]'), 'Contenu', 'Samedi, la place de la Féchère était grise. Vingt-deux vélos, pourtant, et le sourire de ceux qui savent qu’il fera meilleur à midi.'),
          click<Club>(at('#isPublished'), (c) => c.sees(at('#isPublished:not(:checked)'))),
          click<Club>(onPage('Créer l’article')),
        ],
        done: (c) => added(c, 'blog').length > 0,
      },
      {
        id: 'publier',
        title: 'Celui de Marc est prêt',
        text: '« La commande de saison est ouverte » attend en brouillon. Ouvrez-le avec le crayon, cochez **Publié**, puis **Enregistrer**.',
        why: 'Le plus récent passe à la une. Il arrive sur le site en une minute environ.',
        at: '/admin/blog',
        actions: [
          click<Club>(at(`.admin-page a[href="/admin/blog/${DRAFT}/edit"]`), (c) => c.path.endsWith('/edit')),
          click<Club>(at('#isPublished')),
          click<Club>(onPage('Enregistrer')),
        ],
        done: (c) => value(`blog/${DRAFT}/isPublished`)(c) === true,
      },
      {
        id: 'corriger',
        title: 'Une faute après coup ?',
        text: 'Le même crayon la corrige, et l’adresse de l’article ne change pas : les liens déjà partagés restent bons. Pour le retirer, décochez **Publié**.',
        why: 'La corbeille efface pour de bon. Et pour une photo où l’on reconnaît quelqu’un, demandez son accord avant de publier. Pour un enfant, celui des parents.',
        at: '/admin/blog',
        actions: [look<Club>(at('#blog-table-section'))],
      },
    ],
    questions: [
      {
        id: 'comite-articles-retirer',
        ask: 'Un article dérange. Comment le retirer sans le perdre ?',
        options: ['Décocher « Publié »', 'Le supprimer', 'Effacer son titre'],
        answer: 0,
        because: 'Il redevient un brouillon : invisible sur le site, entier dans la liste.',
      },
      {
        id: 'comite-articles-extrait',
        ask: 'Où les gens lisent-ils l’extrait ?',
        options: ['Sur l’accueil et dans les partages', 'Seulement dans l’administration', 'Tout en bas de l’article'],
        answer: 0,
        because: 'C’est souvent la seule chose lue. Deux phrases, pas un résumé administratif.',
      },
    ],
    keep: ['Un titre, deux phrases, un récit.', 'Brouillon d’abord, publié ensuite.', 'Un accord pour chaque visage reconnaissable.'],
  },

  galeries: {
    start: '/admin/galerie',
    intro: 'Les photos restent dans l’album partagé de celui qui les a prises. Le site garde une fiche : un titre, une couverture, un lien. Trois étapes, et tout le monde les retrouve.',
    steps: [
      {
        id: 'identite',
        title: 'De quelle sortie ?',
        text: 'Cliquez sur **Nouvel album**. Donnez-lui un titre, reliez-le à sa **Sortie du calendrier**, puis **Suivant**.',
        why: 'Relié à une sortie, l’album s’affiche aussi au calendrier et sur la page du parcours.',
        at: '/admin/galerie',
        actions: [
          click<Club>(onPage('Nouvel album'), wizard('#galerie-wizard-section')),
          type<Club>(at('#galerie-album-title'), 'Titre', 'Samedi sous la bruine'),
          pick<Club>(at('#galerie-album-event'), 'Sortie du calendrier', (c) => formatShortDate(lastRide(c))),
          click<Club>(NEXT, wizard('#galerie-album-external-url')),
        ],
        done: wizard('#galerie-album-external-url'),
      },
      {
        id: 'lien',
        title: 'Collez le lien de partage',
        text: 'Dans Google Photos, « Partager » puis « Créer un lien ». Collez-le ici : la couverture et le nombre de photos se remplissent seuls. Puis **Suivant**.',
        why: 'Le site répond que l’album est inaccessible ? Il n’est pas partagé par lien, ou le lien est celui de votre propre compte.',
        actions: [
          click<Club>(onPage('Nouvel album'), wizard('#galerie-wizard-section')),
          type<Club>(at('#galerie-album-external-url'), 'Lien', 'https://photos.app.goo.gl/SamediBruine2026'),
          click<Club>(at('#galerie-wizard-section button[type="submit"]:not([disabled])', (c) => (c.sees(at('#galerie-album-link-status', /Album accessible/)) ? 'Suivant' : 'en attente')), wizard('#galerie-album-is-public')),
        ],
        done: wizard('#galerie-album-is-public'),
      },
      {
        id: 'publier',
        title: 'Pour qui ?',
        text: 'Laissez **Album public** décoché : seuls les membres connectés le voient. Cliquez sur **Créer l’album**.',
        why: 'C’est le réglage de départ, et ce n’est pas un hasard. Cochez-le seulement si chaque personne photographiée est d’accord.',
        actions: [click<Club>(at('#galerie-wizard-section button[type="submit"]', 'Créer l’album'))],
        done: (c) => added(c, 'galleries').length > 0,
      },
    ],
    questions: [
      {
        id: 'comite-galeries-public',
        ask: 'Un album qui n’est pas « public », qui le voit ?',
        options: ['Les membres connectés', 'Seulement le comité', 'Toute personne qui a l’adresse du site'],
        answer: 0,
        because: 'Public veut dire tout Internet. Pour les photos d’une sortie, les membres suffisent.',
      },
      {
        id: 'comite-galeries-supprimer',
        ask: 'Vous supprimez un album du site. Que deviennent les photos ?',
        options: ['Elles restent dans l’album partagé', 'Elles sont effacées partout', 'Elles vont dans la corbeille du site'],
        answer: 0,
        because: 'Le site ne garde qu’une fiche et un lien. Les images ne lui ont jamais appartenu.',
      },
    ],
    keep: ['Un album partagé, un lien, une sortie.', 'Réservé aux membres par défaut.', 'Le site garde la fiche, pas les photos.'],
  },

  accueil: {
    start: '/admin/hero',
    intro: 'La première image du site, c’est la réponse à « ces gens-là, je roulerais avec ? ». Deux ou trois photos larges, des visages, et rien de plus vieux que l’an dernier.',
    steps: [
      {
        id: 'ordre',
        title: 'Le samedi passe devant',
        text: 'La première photo de la liste s’affiche en premier. Montez la deuxième avec la flèche **Monter**. L’aperçu, en haut, suit aussitôt.',
        why: '**Haut · visages** ou **Bas · vélos** choisit ce qui reste visible quand un téléphone coupe la photo.',
        at: '/admin/hero',
        actions: [click<Club>(at('button[aria-label="Monter la photo #2"]'), (c) => c.sees(at('#hero-slide-alt-0[value="Sortie du samedi"]')))],
        done: (c) => c.sees(at('#hero-slide-alt-0[value="Sortie du samedi"]')) || slides(c.world) !== slides(c.before),
      },
      {
        id: 'enregistrer',
        title: 'Une étiquette, puis en ligne',
        text: 'Changez le **Texte du badge sur l’image**, puis **Enregistrer**. Cette fois c’est immédiat : l’accueil a changé.',
        at: '/admin/hero',
        actions: [type<Club>(at('#hero-badge'), 'Badge', 'Départ chaque samedi · Blanmont', true), click<Club>(at('#hero-save-btn'))],
        done: (c) => value('hero-settings/badge')(c) !== field(c.before, 'hero-settings/badge'),
      },
      {
        id: 'blocs',
        title: 'Sous l’image, presque rien à faire',
        text: 'Seul le lieu de rendez-vous s’écrit ici. Les heures viennent du calendrier, les allures viennent de vos groupes.',
        why: 'Une information fausse sur l’accueil ? Corrigez-la à sa source : le départ dans le calendrier, un nom de groupe dans **Groupes & Pelotons**.',
        at: '/admin/hero',
        actions: [look<Club>(at('#hero-telemetry-section'))],
      },
    ],
    questions: [
      {
        id: 'comite-accueil-heure',
        ask: 'L’heure du samedi est fausse sur l’accueil. Où la corriger ?',
        options: ['Dans le calendrier', 'Dans la bannière', 'Dans un article'],
        answer: 0,
        because: 'L’accueil recopie : le calendrier pour les heures, les groupes pour les allures, le sondage pour les inscrits.',
      },
      {
        id: 'comite-accueil-defaut',
        ask: 'Que fait « Rétablir défaut » ?',
        options: ['Il remet les photos et textes d’origine', 'Il annule votre dernier changement', 'Il vide la bannière'],
        answer: 0,
        because: 'Vos photos et vos textes disparaissent d’un coup. Notez-les avant de cliquer.',
      },
    ],
    keep: ['La première photo de la liste s’affiche en premier.', 'Une erreur se corrige à sa source.', 'Rien n’est en ligne avant « Enregistrer ».'],
  },
};
