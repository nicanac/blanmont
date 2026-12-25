import { cardOf } from '../catalogue';
import { click, clubMenu, css, goTo, type, type Mission, type StepContext } from '../steps';
import { eventOf, type World } from '../world';

const voted = (w: World): boolean => (w.kudos[w.lastRideId] ?? []).some((v) => v.voterId === w.me.id);
const reviewed = (w: World): number => w.reviews.filter((r) => r.memberId === w.me.id).length;
/** The route of last Saturday: it depends on the week. */
const ridden = (w: World): { id: string; name: string } => {
  const id = eventOf(w, w.lastRideId)?.traceId ?? '';
  return { id, name: w.traces.find((t) => t.id === id)?.name ?? '' };
};
const starred = (c: StepContext): boolean => c.sees(css('main textarea'));

export const apresSortie: Mission = {
  ...cardOf('apres-sortie')!,
  start: '/',
  intro:
    'Dimanche matin, jambes lourdes. Le site vous pose deux questions sur la sortie d’hier : qui a fait la différence, et que valait la route ?',
  steps: [
    {
      id: 'coureur',
      title: 'Qui a été le coureur du jour ?',
      text: 'Nadia est restée avec Olivier pendant sa crevaison. Choisissez **Nadia Benali**, une raison si vous voulez, puis **Voter**.',
      why: 'Le vote est anonyme, et il ne récompense pas le plus rapide. La question reste ouverte jusqu’au jeudi.',
      at: '/',
      actions: [
        click({ among: 'main input[type="radio"]', name: 'Nadia Benali' }),
        click({ among: 'main input[type="checkbox"]', name: 'A aidé un coureur' }),
        click(css('main button[type="submit"]', 'Voter'), (c) => voted(c.world)),
      ],
      done: (c) => voted(c.world),
    },
    {
      id: 'parcours',
      title: 'Et la route ?',
      text: 'Seconde question : le parcours. Donnez vos étoiles, écrivez une phrase utile à qui le roulera ensuite, puis **Publier mon avis**.',
      why: 'Cet avis est signé de votre nom. Un gravier dangereux, un point d’eau, une route refaite : c’est ce qui aide vraiment.',
      at: '/',
      actions: [
        click(css('main button', '4 sur 5'), starred),
        type(css('main textarea'), 'Votre avis', 'Belle boucle. Des gravillons dans une descente.'),
        click(css('main button', 'Publier mon avis'), (c) => reviewed(c.world) > reviewed(c.mission)),
      ],
      done: (c) => reviewed(c.world) > reviewed(c.mission),
    },
    {
      id: 'relire',
      title: 'Retrouvez votre avis',
      text: (c) => `Il se range sur la fiche du parcours. Dans **Le Club**, **Parcours GPS**, ouvrez **${ridden(c.world).name}**.`,
      phoneText: (c) => `Il se range sur la fiche du parcours. Dans le menu, **Parcours GPS**, puis **${ridden(c.world).name}**.`,
      why: 'Vous pouvez l’y modifier ou l’effacer quand vous voulez.',
      at: '/traces',
      actions: [
        click({ among: 'main a[href^="/traces/brevet-"]', name: (c) => ridden(c.world).name }, (c) => c.path === `/traces/${ridden(c.world).id}`),
        goTo('/traces', clubMenu('Parcours GPS')),
      ],
      done: (c) => c.path === `/traces/${ridden(c.world).id}`,
    },
  ],
  questions: [
    {
      id: 'vote-anonyme',
      ask: 'Votre vote pour le coureur du jour et votre avis sur le parcours sont-ils signés ?',
      options: ['Le vote est anonyme, l’avis est signé', 'Les deux sont anonymes', 'Les deux sont signés'],
      answer: 0,
      because: 'Personne ne voit qui a voté pour qui. L’avis sur le parcours porte votre nom, pour qu’on puisse vous répondre.',
    },
    {
      id: 'vote-qui',
      ask: 'Qui mérite le titre de coureur du jour ?',
      options: ['Celui qui a aidé les autres à bien rouler', 'Le plus rapide', 'Le capitaine, d’office'],
      answer: 0,
      because: 'Les raisons proposées le disent : relais, allure tenue, sécurité, coup de main, bonne humeur.',
    },
  ],
  keep: [
    'Deux questions le lendemain, trente secondes.',
    'Le vote est anonyme, l’avis est signé.',
    'Un avis utile parle de la route.',
  ],
};
