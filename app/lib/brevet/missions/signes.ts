import { SIGNALS } from '@/app/securite/data';
import { cardOf } from '../catalogue';
import { click, css, look, type Mission, type StepContext } from '../steps';

const DEMO = 'Masquer la démo';
const TEST = 'main [role="tab"]';
/** The self-test of the page shows a call by its title; the answer is what is shouted. */
const shout = (): string => {
  const titles = Array.from(document.querySelectorAll('main p'), (p) => p.textContent?.trim());
  return SIGNALS.find((s) => titles.includes(s.title))?.calls[0] ?? '';
};
const score = (c: StepContext): boolean => c.sees({ among: 'main span', name: /^Score [3-8]$/ });

export const signes: Mission = {
  ...cardOf('signes')!,
  start: '/securite',
  intro:
    'À trente à l’heure, à vingt centimètres d’une roue, personne n’a le temps d’expliquer. Huit annonces suffisent. Apprenez-les ici, au sec.',
  steps: [
    {
      id: 'trou',
      title: 'Le geste, puis le cri',
      text: 'Chaque annonce a sa fiche. Cliquez sur **Voir la démo** de la première : le nid-de-poule.',
      why: 'Une annonce se relaie. Vous criez à votre tour, jusqu’au dernier coureur : lui ne voit rien de ce qui se passe devant.',
      at: '/securite',
      actions: [click(css('main button', 'Voir la démo'), (c) => c.sees(css('main button', DEMO)))],
      done: (c) => c.sees(css('main button', DEMO)),
    },
    {
      id: 'entrainer',
      title: 'À vous de crier',
      text: 'Passez à l’onglet **S’entraîner** : un geste apparaît, vous choisissez le cri. Il faut trois bonnes réponses.',
      at: '/securite',
      actions: [
        click(css(TEST, 'S’entraîner')),
        click(css('main button', 'Suivante')),
        click(css('main fieldset button:not(:disabled)', shout), score),
      ],
      done: score,
    },
    {
      id: 'chute',
      title: 'Si quelqu’un tombe',
      text: 'Protéger, ne pas retirer le casque, appeler le 112, prévenir le contact ICE. Dans cet ordre.',
      why: '**Afficher ma position** donne vos coordonnées exactes à lire au 112. En pleine campagne, c’est plus sûr qu’un nom de rue.',
      at: '/securite',
      actions: [look(css('#chute-title'))],
    },
    {
      id: 'depart',
      title: 'La liste avant de partir',
      text: 'Tout en bas, douze points à cocher la veille ou le matin. Elle se vide chaque jour, pour la sortie suivante.',
      at: '/securite',
      actions: [look(css('#depart-title'))],
    },
  ],
  questions: [
    {
      id: 'relais-coude',
      ask: 'Le coureur de tête donne un coup de coude à droite. Que veut-il ?',
      options: ['Il s’écarte et vous laisse prendre le relais', 'Il signale un trou à droite', 'Il va tourner à droite'],
      answer: 0,
      because: 'Le coup de coude annonce la fin du relais. Gardez la même allure et montez dans la ligne, sans accélérer.',
    },
    {
      id: 'voiture-derriere',
      ask: 'Vous fermez la marche et une voiture arrive. Que criez-vous ?',
      options: ['Voiture derrière', 'À droite', 'Ça ralentit'],
      answer: 0,
      because: 'Le cri part de la queue et remonte jusqu’en tête, relayé par chacun.',
    },
    {
      id: 'casque-chute',
      ask: 'Un coureur est au sol, conscient. Faut-il lui retirer son casque ?',
      options: ['Non, jamais', 'Oui, pour qu’il respire', 'Oui, s’il le demande'],
      answer: 0,
      because: 'Bouger la tête peut aggraver une blessure du cou. Protégez, appelez le 112, couvrez, attendez.',
    },
  ],
  keep: [
    'Une annonce se relaie jusqu’au dernier.',
    'Un geste du coude : à vous le relais, sans accélérer.',
    'En cas de chute : protéger, 112, contact ICE.',
  ],
};
