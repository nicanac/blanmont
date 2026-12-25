import { cardOf } from '../catalogue';
import { accountMenu, button, click, css, goTo, inMain, look, type Mission } from '../steps';
import { CAPTAIN, todayRideId, withDepartureToday, type World } from '../world';

const checkedIn = (w: World): boolean => (w.attendance[todayRideId(w)] ?? []).includes(w.me.id);
const FULL = { among: '[role="dialog"][aria-modal="true"]' };

export const pass: Mission = {
  ...cardOf('pass')!,
  start: '/',
  intro:
    'C’est samedi, place de la Féchère. Hugo, le capitaine, fait le tour des coureurs avec son téléphone. Montrez-lui votre pass : sans pointage, la sortie ne compte pas.',
  stage: (world) =>
    withDepartureToday({
      ...world,
      profile: {
        ...world.profile,
        phone: '0470 12 34 56',
        iceContactName: 'Claude Lambert',
        iceContactPhone: '0471 98 76 54',
        iceRelationship: 'Conjoint',
      },
    }),
  steps: [
    {
      id: 'ouvrir',
      title: 'Sortez votre pass',
      text: 'Ouvrez votre menu, puis **Pass sécurité et carte**.',
      phoneText: 'Ouvrez le menu : **Pass sécurité et carte** est tout en bas.',
      at: '/',
      actions: [goTo('/profile/pass', accountMenu('Pass sécurité et carte'))],
      done: (c) => c.path === '/profile/pass',
    },
    {
      id: 'plein-ecran',
      title: 'Montrez-le à Hugo',
      text: 'Votre QR code est prêt. Touchez **Plein écran** : l’image devient grande et claire, même en plein soleil. Puis attendez Hugo.',
      why: 'Ouvrez votre pass une première fois avec du réseau. Ensuite, il reste lisible même sans connexion.',
      at: '/profile/pass',
      actions: [
        click(inMain('Pointage au départ', 'main button'), (c) => c.sees({ among: 'main button[aria-pressed="true"], [role="dialog"] h3', name: 'Pointage' })),
        click(inMain('Plein écran', 'main button'), (c) => c.sees(FULL)),
      ],
      scene: {
        when: (c) => c.path === '/profile/pass' && c.sees({ ...FULL, name: /Pointage/ }),
        after: 2600,
        play: (w) => ({ ...w, attendance: { ...w.attendance, [todayRideId(w)]: [...(w.attendance[todayRideId(w)] ?? [CAPTAIN]), w.me.id] } }),
        notice: { who: 'Hugo Delcourt, capitaine', text: (c) => `Scanné. ${c.world.me.name}, présence enregistrée. Bonne route.` },
      },
      done: (c) => checkedIn(c.world),
    },
    {
      id: 'secours',
      title: 'L’autre QR code',
      text: 'Fermez le plein écran, puis choisissez **Fiche de secours ICE**. Celui-ci s’adresse à la personne qui vous porte secours.',
      why: 'Il se lit avec n’importe quel téléphone, sans compte. Imprimé et glissé dans la sacoche de selle, il parle à votre place.',
      at: '/profile/pass',
      actions: [
        click({ ...button('Fermer'), among: '[role="dialog"][aria-modal="true"] button' }, (c) => !c.sees(FULL)),
        click(inMain('Fiche de secours ICE', 'main button')),
      ],
      done: (c) => c.sees({ among: 'main button[aria-pressed="true"]', name: 'Fiche de secours ICE' }),
    },
    {
      id: 'garder',
      title: 'Gardez-en une copie',
      text: 'Le bouton **Télécharger** enregistre l’image sur votre téléphone, pour l’imprimer ou la garder en photo.',
      at: '/profile/pass',
      actions: [look(css('main button', 'Télécharger'))],
    },
  ],
  questions: [
    {
      id: 'pointage-pourquoi',
      ask: 'Vous avez roulé, mais vous avez oublié de vous faire pointer. Quel effet ?',
      options: ['La sortie manque à votre Carré Vert', 'Aucun, le sondage suffit', 'Vous ne pouvez plus rouler'],
      answer: 0,
      because: 'Le sondage annonce, le pointage prouve. Parlez-en à un capitaine : il peut ajouter votre présence.',
    },
    {
      id: 'qr-secours',
      ask: 'Un passant vous aide après une chute. Quel QR code lui sert ?',
      options: ['Fiche de secours ICE', 'Pointage au départ', 'Celui de votre licence'],
      answer: 0,
      because: 'La fiche de secours donne votre contact d’urgence à tout téléphone, sans compte ni application.',
    },
  ],
  keep: [
    'Au départ, votre QR code en plein écran.',
    'Le pointage compte pour le Carré Vert, le sondage non.',
    'La fiche de secours se lit sans compte.',
  ],
};
