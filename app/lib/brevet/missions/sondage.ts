import { cardOf } from '../catalogue';
import { click, css, goTo, look, menu, slotsOf, type, type Mission, type Target } from '../steps';
import { myAnswer } from '../world';

const box = (name: Target['name']): Target => ({ among: 'main input[type="checkbox"]', name });

export const sondage: Mission = {
  ...cardOf('sondage')!,
  start: '/',
  intro:
    'Lundi, le sondage du week-end s’ouvre. Dix secondes par semaine, c’est tout ce que le club vous demande : les capitaines savent alors combien de groupes former.',
  steps: [
    {
      id: 'ouvrir',
      title: 'Ouvrez le sondage',
      text: 'Cliquez sur **Sondage du week-end** dans la barre du haut.',
      phoneText: 'Ouvrez le menu, puis **Sondage du week-end**.',
      at: '/',
      actions: [goTo('/sondage', menu('Sondage du week-end'))],
      done: (c) => c.path === '/sondage',
    },
    {
      id: 'voter',
      title: (c) => `Annoncez-vous ${slotsOf(c.world)[0].label.toLowerCase()}`,
      text: (c) => `Cochez **${slotsOf(c.world)[0].label}**, puis votre groupe : **${c.choice('B-')}**. Il n’y a pas de bouton Envoyer, chaque case est enregistrée aussitôt.`,
      why: 'Le + et le − désignent la distance, pas la vitesse. En +, vous suivez le long parcours du premier groupe. En −, un parcours plus court. Dans le doute, prenez −.',
      at: '/sondage',
      actions: [
        click(box((c) => slotsOf(c.world)[0].label)),
        click({ among: 'main input[type="radio"]', name: (c) => c.choice('B-') }),
      ],
      done: (c) => {
        const mine = myAnswer(c.world);
        return Boolean(mine?.slots?.length && mine.groupChoice);
      },
    },
    {
      id: 'remarque',
      title: 'Ajoutez un mot',
      text: 'Une question de covoiturage, un retard prévu ? Dépliez **Ajouter une remarque**, écrivez, puis quittez la case.',
      at: '/sondage',
      actions: [
        click(css('main summary', 'Ajouter une remarque'), (c) => c.sees(css('main textarea', 'Remarque'))),
        type(css('main textarea', 'Remarque'), 'Remarque', 'J’arrive à vélo de Wavre, juste à l’heure.'),
      ],
      done: (c) => Boolean(myAnswer(c.world)?.comment),
    },
    {
      id: 'absent',
      title: 'Vendredi soir, tout change',
      text: 'Un imprévu. Cochez **Absent ce week-end** : votre réponse est remplacée, sans mot d’excuse.',
      why: '« Absent » est une vraie réponse. Le silence, lui, laisse le capitaine attendre quelqu’un qui ne viendra pas.',
      at: '/sondage',
      actions: [click(box('Absent ce week-end'))],
      done: (c) => myAnswer(c.world)?.slots?.length === 0,
    },
    {
      id: 'liste',
      title: 'Voyez qui roule',
      text: 'Plus bas, la liste des participants se met à jour à chaque réponse. Seuls les membres connectés la voient.',
      at: '/sondage',
      actions: [look({ among: 'main h2', name: 'Liste des participants' })],
    },
  ],
  questions: [
    {
      id: 'sondage-envoi',
      ask: 'Comment envoyer votre réponse au sondage ?',
      options: ['Rien à faire, chaque case est enregistrée', 'Avec le bouton Envoyer, en bas', 'Par message au capitaine'],
      answer: 0,
      because: 'La réponse part dès que vous touchez une case, et vous pouvez la changer jusqu’à la clôture.',
    },
    {
      id: 'sondage-absent',
      ask: 'Vous ne roulez pas ce week-end. Que faire ?',
      options: ['Cocher Absent ce week-end', 'Ne pas répondre', 'Répondre lundi prochain'],
      answer: 0,
      because: 'Dire « absent » évite au capitaine d’attendre, et montre que vous avez lu le sondage.',
    },
    {
      id: 'groupe-plus-moins',
      ask: 'Quelle différence entre les variantes + et − d’un même groupe ?',
      options: ['La distance', 'La vitesse', 'L’heure de départ'],
      answer: 0,
      because: 'L’allure est la même. Le + suit le long parcours, le − coupe plus court.',
    },
  ],
  keep: [
    'Le sondage s’ouvre le lundi, répondez tôt.',
    'Pas de bouton Envoyer : une case touchée est enregistrée.',
    'Absent est une réponse.',
  ],
};
