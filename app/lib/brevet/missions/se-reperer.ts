import { cardOf } from '../catalogue';
import { accountMenu, clubMenu, css, goTo, look, menu, type Mission } from '../steps';

export const seReperer: Mission = {
  ...cardOf('se-reperer')!,
  start: '/',
  intro:
    'Vous arrivez sur le site du club, sur la page que voit chaque membre le samedi matin. En deux minutes, vous saurez où se trouve tout le reste.',
  steps: [
    {
      id: 'accueil',
      title: 'L’accueil répond à une question',
      text: 'Quand part la prochaine sortie ? Le jour et l’heure sont écrits en grand, avec le parcours à télécharger juste en dessous.',
      why: 'Le rendez-vous est toujours le même : place de la Féchère à Blanmont, un quart d’heure avant l’heure affichée.',
      at: '/',
      actions: [look(css('#depart-title'))],
    },
    {
      id: 'calendrier',
      title: 'Ouvrez le calendrier',
      text: 'Les rubriques sont dans la barre du haut. Cliquez sur **Calendrier**.',
      phoneText: 'Tout part des trois traits, en haut à droite. Touchez-les, puis **Calendrier**.',
      at: '/',
      actions: [goTo('/calendrier', menu('Calendrier'))],
      done: (c) => c.path === '/calendrier',
    },
    {
      id: 'club',
      title: 'Trouvez les parcours GPS',
      text: 'Ouvrez **Le Club**, puis **Parcours GPS**. C’est là que se rangent aussi la sécurité, la tenue et la galerie.',
      phoneText: 'Dans le menu, dépliez **Présentation, sécurité & vie du club**, puis touchez **Parcours GPS**.',
      at: '/calendrier',
      actions: [goTo('/traces', clubMenu('Parcours GPS'))],
      done: (c) => c.path === '/traces',
    },
    {
      id: 'compte',
      title: 'Ouvrez votre compte',
      text: 'Votre photo, en haut à droite, cache votre menu : profil, messages et pass. Choisissez **Mon compte**.',
      phoneText: 'Votre profil, vos messages et votre pass sont tout en bas du menu. Touchez **Mon compte**.',
      why: 'Une pastille rouge sur votre photo annonce un message non lu.',
      at: '/traces',
      actions: [goTo('/profile', accountMenu('Mon compte'))],
      done: (c) => c.path === '/profile',
    },
    {
      id: 'retour',
      title: 'Revenez au départ',
      text: 'De n’importe quelle page, le nom du club en haut à gauche ramène à l’accueil.',
      at: '/profile',
      actions: [goTo('/', css('nav[aria-label="Navigation principale"] a[href="/"]'))],
      done: (c) => c.path === '/',
    },
  ],
  questions: [
    {
      id: 'parcours-ou',
      ask: 'Vous cherchez la trace GPS d’une boucle déjà roulée. Où regarder ?',
      options: ['Dans Le Club, rubrique Parcours GPS', 'Dans Actualités', 'Dans Mon compte'],
      answer: 0,
      because: 'Tous les parcours du club sont dans Le Club, Parcours GPS. Le calendrier donne aussi celui de chaque sortie.',
    },
    {
      id: 'rendez-vous',
      ask: 'Le site annonce un départ à 9h00. À quelle heure être sur la place ?',
      options: ['8h45', '9h00 pile', '8h15'],
      answer: 0,
      because: 'Le rassemblement a lieu un quart d’heure avant : le temps de trouver son groupe et de se faire pointer.',
    },
  ],
  keep: [
    'L’accueil donne toujours le prochain départ.',
    'Le Club range les parcours, la sécurité et la tenue.',
    'Votre photo ouvre profil, messages et pass.',
  ],
};
