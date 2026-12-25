/** « Prendre ses marques »: whatever the office, the same dashboard, the same menu, the same search. */
import { click, goTo, look, type } from '@/app/lib/brevet/steps';
import type { C, Club, Lesson } from '../club';
import { at, FOLDED_GROUP, NAV_LINKS, OPEN_NAV, section, type T } from '../targets';

/** What an officer looks for first, by the pages their rights open. */
const SEARCHES: [string, string][] = [
  ['Sondages week-end', 'sond'],
  ['Membres du Club', 'memb'],
  ['Commandes groupées', 'groupées'],
  ['Équipements Club', 'maillot'],
  ['Affiliations', 'affil'],
  ['Traces & Parcours GPS', 'gpx'],
  ['Articles & Blog', 'blog'],
  ['Galeries Photos', 'album'],
];
const RESULTS = '[role="dialog"][aria-label="Palette de commandes administrateur"] button';
const FIELD = at('#admin-command-palette-input');
const wanted = (c: C): [string, string] => SEARCHES.find(([name]) => c.sees({ name, among: RESULTS })) ?? ['Tableau de bord', 'tableau'];
const FIRST_PAGE: T = { css: `${NAV_LINKS}:not([href="/admin"])` };

export const PROLOGUE: Record<string, Lesson> = {
  'tableau-de-bord': {
    start: '/admin',
    intro:
      'Vous venez d’entrer au comité. Vous avez les clés de l’administration, et personne pour vous montrer où sont les pièces. Commençons par l’entrée.',
    steps: [
      {
        id: 'attention',
        title: 'Ce qui attend quelqu’un aujourd’hui',
        text: 'Le tableau de bord répond à cette question. Les sujets sont rangés du plus ancien au plus récent, et chaque ligne ouvre la page où la régler.',
        why: 'Prenez l’habitude de passer ici une fois par semaine. Un bulletin oublié, c’est un membre qui roule sans assurance.',
        at: '/admin',
        actions: [look<Club>([at('#priority-attention-heading'), at('.admin-page h2', 'Vos sections'), at('.admin-page h1')])],
      },
      {
        id: 'menu',
        title: 'Le menu suit la vie du club',
        text: 'Ouvrez une page dans le menu de gauche, celle que vous voulez. Un clic sur le titre d’un groupe le déplie.',
        phoneText: 'Touchez les trois traits, en haut à gauche, puis ouvrez la page que vous voulez.',
        why: 'Le menu ne montre que les pages ouvertes à votre rôle. S’il vous en manque une, un administrateur peut l’ouvrir dans « Accès & Rôles ».',
        at: '/admin',
        actions: [click<Club>([FIRST_PAGE, FOLDED_GROUP, OPEN_NAV], (c) => c.path !== '/admin')],
        done: (c) => c.path !== '/admin',
      },
      {
        id: 'retour',
        title: 'Revenez au point de départ',
        text: '**Tableau de bord** est toujours la première ligne du menu.',
        actions: [goTo<Club>('/admin', section('Tableau de bord'))],
        done: (c) => c.path === '/admin',
      },
      {
        id: 'chercher',
        title: 'Allez partout en trois lettres',
        text: 'Ouvrez la loupe de la barre du haut, ou tapez Ctrl + K. Écrivez quelques lettres, puis choisissez la page.',
        phoneText: 'Touchez la loupe de la barre du haut, écrivez quelques lettres, puis choisissez la page.',
        why: 'La recherche connaît les pages, les actions et, si votre rôle ouvre le fichier, les membres par leur nom. Les accents ne comptent pas.',
        at: '/admin',
        actions: [
          click<Club>(at('header button[title^="Rechercher"]'), (c) => c.sees(FIELD) || c.path !== '/admin'),
          type<Club>(FIELD, 'Recherche', (c) => wanted(c)[1]),
          click<Club>({ among: RESULTS, name: (c) => wanted(c)[0] }, (c) => c.path !== '/admin'),
        ],
        done: (c) => c.path !== '/admin',
      },
      {
        id: 'aide',
        title: 'Chaque page a son chapeau',
        text: 'Le petit chapeau de diplômé, dans la barre du haut, ouvre l’aide générale. À côté du titre d’une page, **S’entraîner sur cette page** ouvre son étape de ce Brevet, sur le club inventé.',
        phoneText: 'Le petit chapeau de diplômé est en bas du menu. À côté du titre d’une page, **S’entraîner sur cette page** ouvre son étape de ce Brevet, sur le club inventé.',
        actions: [look<Club>([at('header button[aria-label="Guide et raccourcis d’administration"]'), at('.admin-page h1')])],
      },
    ],
    questions: [
      {
        id: 'comite-ordre',
        ask: 'Dans quel ordre sont rangés les points d’attention du tableau de bord ?',
        options: ['Du plus ancien au plus récent', 'Par ordre alphabétique', 'Du plus facile au plus long'],
        answer: 0,
        because: 'Ce qui attend depuis le plus longtemps est en haut : commencez par la première ligne.',
      },
      {
        id: 'comite-menu-court',
        ask: 'Une page dont on vous a parlé n’est pas dans votre menu. Pourquoi ?',
        options: ['Votre rôle ne l’ouvre pas', 'Le site est en panne', 'Il faut d’abord agrandir la fenêtre'],
        answer: 0,
        because: 'Le menu suit vos droits. Un administrateur peut vous ouvrir la page, dans « Accès & Rôles ».',
      },
      {
        id: 'comite-raccourci',
        ask: 'Le chemin le plus court vers n’importe quelle page ?',
        options: ['Ctrl + K, puis trois lettres', 'Le bouton Précédent du navigateur', 'Une page enregistrée dans les favoris'],
        answer: 0,
        because: 'La recherche ouvre les pages, les actions et les fiches des membres, depuis n’importe où.',
      },
    ],
    keep: ['Une visite par semaine : le plus ancien d’abord.', 'Le menu montre vos droits, pas tout le site.', 'Ctrl + K, trois lettres, Entrée.'],
  },
};
