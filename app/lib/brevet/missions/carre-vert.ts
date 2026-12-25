import { cardOf } from '../catalogue';
import { click, css, look, type Mission, type StepContext } from '../steps';

const DRAWER = '[role="dialog"][aria-modal="true"]';
const mine = (c: StepContext): string => `Voir les présences de ${c.world.me.name}`;
const open = (c: StepContext): boolean => c.sees(css(`${DRAWER} h2`, c.world.me.name));

export const carreVert: Mission = {
  ...cardOf('carre-vert')!,
  start: '/leaderboard',
  intro: 'Au club, on ne classe pas la vitesse. On compte les samedis et les dimanches où vous étiez là. C’est le Carré Vert.',
  steps: [
    {
      id: 'classement',
      title: 'Une saison, un tableau',
      text: 'Une sortie pointée vaut un point. Le plus assidu mène, quel que soit son groupe.',
      why: 'Le pointage se fait au départ, avec votre QR code. Répondre au sondage ne rapporte rien.',
      at: '/leaderboard',
      actions: [look(css('#podium-title'))],
    },
    {
      id: 'groupe',
      title: 'Votre groupe d’abord',
      text: (c) => `Trop de monde ? Cliquez sur **${c.group('B')}** pour ne garder que votre groupe.`,
      at: '/leaderboard',
      actions: [click(css('main button[aria-pressed]', (c) => c.group('B')), (c) => c.sees(css('main button[aria-pressed="true"]', c.group('B'))))],
      done: (c) => c.sees(css('main button[aria-pressed="true"]', c.group('B'))),
    },
    {
      id: 'moi',
      title: 'Trouvez-vous',
      text: 'Votre ligne est dans le **Classement complet**. Ouvrez-la pour voir vos présences, sortie par sortie.',
      at: '/leaderboard',
      actions: [click(css('main button', mine), open)],
      done: open,
    },
    {
      id: 'verifier',
      title: 'Une sortie manque ?',
      text: 'Comparez la liste avec vos souvenirs. S’il manque un départ, écrivez au capitaine : il peut corriger le pointage.',
      at: '/leaderboard',
      actions: [look(css(`${DRAWER} h3`, 'Présences')), look(css('#classement-title'))],
    },
  ],
  questions: [
    {
      id: 'carre-gagner',
      ask: 'Qu’est-ce qui fait monter au Carré Vert ?',
      options: ['Être pointé au départ', 'Rouler vite', 'Répondre au sondage'],
      answer: 0,
      because: 'Une présence pointée vaut un point. Vitesse, distance et sondage ne comptent pas.',
    },
    {
      id: 'carre-manque',
      ask: 'Une sortie manque à votre liste. Qui peut l’ajouter ?',
      options: ['Un capitaine de route', 'Vous-même, dans Mon compte', 'Personne'],
      answer: 0,
      because: 'Le capitaine tient la liste des présences. Écrivez-lui avec la date de la sortie.',
    },
  ],
  keep: ['Une présence pointée, un point.', 'Tous les groupes comptent pareil.', 'Un oubli se corrige auprès du capitaine.'],
};
