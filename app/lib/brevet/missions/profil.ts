import { cardOf } from '../catalogue';
import { css, inMain, look, click, type, type Mission } from '../steps';

export const profil: Mission = {
  ...cardOf('profil')!,
  start: '/profile',
  intro:
    'Un coureur tombe. Le capitaine ouvre sa fiche : qui appeler ? Ce contrôle prend trois minutes, et c’est le plus important du brevet.',
  steps: [
    {
      id: 'jauge',
      title: 'Ce qui manque à votre fiche',
      text: 'La jauge **Profil complété** liste ce que le club ne sait pas encore. Le contact d’urgence passe avant tout le reste.',
      at: '/profile',
      actions: [look({ among: 'main a[href]', name: 'Contact d’urgence (ICE)' })],
    },
    {
      id: 'ouvrir',
      title: 'Ouvrez la fiche',
      text: 'Descendez jusqu’à **Sécurité en peloton et contact d’urgence (ICE)** et cliquez sur **Modifier**.',
      why: 'ICE vient de l’anglais « In Case of Emergency ». Les secours du monde entier cherchent ces trois lettres dans un téléphone.',
      at: '/profile',
      actions: [click(inMain('Modifier', 'main button'))],
      done: (c) => c.sees(css('#profile-field-ice')),
    },
    {
      id: 'remplir',
      title: 'Qui appeler en cas de chute ?',
      text: 'Remplissez ces quatre cases, puis **Valider**. Les vôtres ou celles-ci : rien n’est envoyé.',
      why: 'Choisissez quelqu’un qui ne roule pas avec vous et qui décroche le week-end. Et prévenez cette personne.',
      at: '/profile',
      actions: [
        click(inMain('Modifier', 'main button'), (c) => c.sees(css('#profile-field-ice'))),
        type(css('#profile-field-phone'), 'Votre GSM', '0470 12 34 56'),
        type(css('#profile-field-ice'), 'Contact', 'Claude Lambert'),
        type(css('#profile-field-icePhone'), 'Son téléphone', '0471 98 76 54'),
        type(css('#profile-field-iceRelationship'), 'Lien', 'Conjoint'),
        click(inMain('Valider', 'main button[type="submit"]'), (c) => Boolean(c.world.profile.iceContactPhone)),
      ],
      done: (c) => Boolean(c.world.profile.iceContactName?.trim() && c.world.profile.iceContactPhone?.trim() && c.world.profile.phone?.trim()),
    },
    {
      id: 'relire',
      title: 'Votre fiche est prête',
      text: 'Le nom et le numéro sont enregistrés. Les capitaines les voient, les autres membres non.',
      at: '/profile',
      actions: [look({ among: 'main a[href^="tel:"], main button, main h3', name: 'Sécurité en peloton et contact d’urgence (ICE)' })],
    },
  ],
  questions: [
    {
      id: 'ice-qui',
      ask: 'Qui inscrire comme contact d’urgence ?',
      options: ['Un proche qui ne roule pas avec vous', 'Votre meilleur équipier du samedi', 'Le président du club'],
      answer: 0,
      because: 'Votre équipier sera peut-être dans la même chute, ou sans réseau. Il faut quelqu’un qui répond depuis la maison.',
    },
    {
      id: 'ice-change',
      ask: 'Votre contact change de numéro. Que faire ?',
      options: ['Modifier la fiche dans Mon compte', 'Écrire au comité', 'Attendre la prochaine affiliation'],
      answer: 0,
      because: 'Vous changez votre fiche vous-même, à tout moment. La correction est visible aussitôt.',
    },
  ],
  keep: [
    'Le contact ICE d’abord, le reste ensuite.',
    'Une personne qui ne roule pas avec vous, et qui est prévenue.',
    'La fiche se corrige dans Mon compte, sans passer par le club.',
  ],
};
