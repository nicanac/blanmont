import { cardOf } from '../catalogue';
import { accountMenu, click, css, goTo, inMain, type, type Mission, type StepContext } from '../steps';
import { addMessage, messageFrom } from '../practice-actions';
import { CAPTAIN, FRIEND, type World } from '../world';

const sentTo = (w: World, id: string): number => (w.threads[id] ?? []).filter((m) => m.senderId === w.me.id).length;
const wrote = (c: StepContext, id: string): boolean => sentTo(c.world, id) > sentTo(c.mission, id);
const FIELD = 'main textarea';

export const messages: Mission = {
  ...cardOf('messages')!,
  start: '/',
  intro: 'Vous avez un message. C’est Hugo, le capitaine de votre groupe. Il veut savoir si vous venez samedi.',
  steps: [
    {
      id: 'ouvrir',
      title: 'Ouvrez vos messages',
      text: 'La pastille rouge vous prévient. Ouvrez votre menu, puis **Messages**.',
      phoneText: 'La pastille rouge vous prévient. Ouvrez le menu, puis **Messages**, en bas.',
      at: '/',
      actions: [goTo('/messages', accountMenu('Messages'))],
      done: (c) => c.path === '/messages',
    },
    {
      id: 'repondre',
      title: 'Répondez à Hugo',
      text: 'Ouvrez la conversation de **Hugo Delcourt**, écrivez votre réponse, puis **Envoyer**.',
      why: 'Personne d’autre ne lit une conversation. Pour prévenir tout un groupe, la remarque du sondage est plus utile.',
      at: '/messages',
      actions: [
        click(css(`main a[href^="/messages/${CAPTAIN}"]`), (c) => c.path === `/messages/${CAPTAIN}`),
        type(css(FIELD), 'Message', 'Bonjour Hugo, je serai là samedi, en GR2−.'),
        click(inMain('Envoyer', 'main button'), (c) => wrote(c, CAPTAIN)),
      ],
      done: (c) => wrote(c, CAPTAIN) && (c.world.threads[CAPTAIN].at(-1)?.senderId === CAPTAIN || !c.path.startsWith('/messages/')),
      scene: {
        when: (c) => wrote(c, CAPTAIN),
        after: 2200,
        play: (w) => addMessage(w, CAPTAIN, messageFrom(CAPTAIN, 'Parfait. Rendez-vous un quart d’heure avant, je te présente le groupe.')),
        notice: { who: 'Hugo Delcourt', text: 'Parfait. Rendez-vous un quart d’heure avant, je te présente le groupe.' },
      },
    },
    {
      id: 'nouveau',
      title: 'Écrivez à quelqu’un d’autre',
      text: 'Nadia habite près de chez vous. Revenez aux **Messages**, choisissez **Nouveau message**, puis **Nadia Benali**.',
      why: 'Pas besoin de son numéro : tous les membres du club sont dans la liste.',
      at: '/messages',
      actions: [
        click(css('main a[href="/messages/nouveau"]'), (c) => c.path !== '/messages'),
        click(css(`main a[href^="/messages/${FRIEND}"]`), (c) => c.path === `/messages/${FRIEND}`),
        click(css('main a[href="/messages"]'), (c) => c.path === `/messages/${FRIEND}` || c.path === '/messages/nouveau' || c.path === '/messages'),
      ],
      done: (c) => c.path === `/messages/${FRIEND}`,
    },
    {
      id: 'covoiturage',
      title: 'Proposez-lui un covoiturage',
      text: 'Une phrase suffit. Nadia reçoit une notification si elle les a activées.',
      at: `/messages/${FRIEND}`,
      actions: [
        type(css(FIELD), 'Message', 'Bonjour Nadia, on partage la voiture samedi ?'),
        click(inMain('Envoyer', 'main button'), (c) => wrote(c, FRIEND)),
      ],
      done: (c) => wrote(c, FRIEND),
      scene: {
        when: (c) => wrote(c, FRIEND),
        after: 700,
        play: (w) => addMessage(w, FRIEND, messageFrom(FRIEND, 'Bonne idée. Je passe à 12h20 ?')),
        notice: { who: 'Nadia Benali', text: 'Bonne idée. Je passe à 12h20 ?' },
      },
    },
  ],
  questions: [
    {
      id: 'message-numero',
      ask: 'Vous voulez écrire à un membre dont vous n’avez pas le numéro. Comment faire ?',
      options: ['Nouveau message, puis son nom', 'Demander au secrétariat', 'Laisser un avis sur un parcours'],
      answer: 0,
      because: 'Tous les membres sont dans Nouveau message. Leur numéro reste privé, le vôtre aussi.',
    },
    {
      id: 'notification-appareil',
      ask: 'Les notifications sont activées sur votre téléphone. Et sur votre tablette ?',
      options: ['Il faut les activer aussi sur la tablette', 'Elles suivent votre compte', 'Elles n’existent que sur téléphone'],
      answer: 0,
      because: 'Le réglage vaut pour un appareil. Il se trouve dans Mon compte, sous Notifications.',
    },
  ],
  keep: [
    'Messages, dans votre menu, avec une pastille rouge.',
    'Nouveau message ouvre la liste des membres.',
    'Les notifications s’activent appareil par appareil.',
  ],
};
