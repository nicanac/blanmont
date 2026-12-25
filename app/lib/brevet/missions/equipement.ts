import { cardOf } from '../catalogue';
import { click, css, inMain, look, type, type Mission, type StepContext, type Target } from '../steps';

const SHEET = '/le-club/equipement/CoupeVent';
const GUIDE: Target = { among: '[role="dialog"][aria-modal="true"]' };
const inCart = (c: StepContext): boolean => c.sees({ among: 'main a[href="/checkout"]' });

export const equipement: Mission = {
  ...cardOf('equipement')!,
  start: '/le-club/equipement',
  intro: 'La Hesbaye en novembre, sans coupe-vent, on ne le fait qu’une fois. Commandez-en un : ici, personne ne paie.',
  steps: [
    {
      id: 'trouver',
      title: 'Trouvez le coupe-vent',
      text: 'Cherchez **coupe**, ou descendez jusqu’à l’article **Coupe vent** et ouvrez-le.',
      at: '/le-club/equipement',
      actions: [
        type(css('main input[type="search"]'), 'Recherche', 'coupe'),
        click(css(`main a[href="${SHEET}"]`), (c) => c.path === SHEET),
      ],
      done: (c) => c.path === SHEET,
    },
    {
      id: 'taille',
      title: 'Vérifiez votre taille',
      text: 'Ouvrez le **Guide des tailles Gobik** : votre tour de poitrine donne la réponse.',
      why: 'La coupe cycliste est près du corps. Entre deux tailles, demandez un essayage au club avant de commander.',
      at: SHEET,
      actions: [click(css('main button', 'Guide des tailles Gobik'), (c) => c.sees(GUIDE))],
      done: (c) => c.sees(GUIDE),
    },
    {
      id: 'ajouter',
      title: 'Mettez-le sur le bon',
      text: 'Fermez le guide, choisissez votre taille, puis **Ajouter au bon de commande**.',
      at: SHEET,
      actions: [
        click({ among: '[role="dialog"][aria-modal="true"] button', name: 'Fermer' }, (c) => !c.sees(GUIDE)),
        click(css('main fieldset button', /^M(?![a-z])/), (c) => c.sees({ among: 'main fieldset button[aria-pressed="true"], main fieldset [aria-checked="true"]' })),
        click(css('main button', 'Ajouter au bon de commande'), inCart),
      ],
      done: inCart,
    },
    {
      id: 'commander',
      title: 'Passez la commande',
      text: 'Ouvrez le bon avec **Voir le bon et payer**, relisez, puis **Commander et payer**.',
      why: 'Une commande groupée part chez le fabricant à une date fixe, affichée sur le bon. Après, il faut attendre la suivante.',
      at: '/checkout',
      actions: [
        click(css('main a[href="/checkout"]'), (c) => c.path === '/checkout'),
        click(inMain('Commander et payer', 'main button'), (c) => c.world.orders.length > c.mission.orders.length),
      ],
      done: (c) => c.world.orders.length > c.mission.orders.length,
    },
    {
      id: 'payer',
      title: 'Payer sans se tromper',
      text: 'Sur le vrai site, l’app de votre banque lit ce QR code. Sinon, recopiez la **Communication structurée** : elle relie votre virement à votre commande.',
      why: 'Sans cette communication, le trésorier reçoit un virement sans savoir ce qu’il paie.',
      at: '/checkout',
      actions: [look(css('main button', 'Copier communication structurée')), look(css('main h1'))],
    },
  ],
  questions: [
    {
      id: 'commande-communication',
      ask: 'Vous payez votre commande par virement. Que faut-il recopier avec soin ?',
      options: ['La communication structurée', 'Le nom de l’article', 'Votre numéro de licence'],
      answer: 0,
      because: 'Elle relie le virement à la commande. Le QR code la remplit pour vous.',
    },
    {
      id: 'commande-groupee',
      ask: 'Que se passe-t-il à la clôture d’une commande groupée ?',
      options: ['Toutes les tenues partent chez le fabricant', 'Les prix augmentent', 'Votre bon est effacé'],
      answer: 0,
      because: 'Le club envoie une seule commande pour tous. Une taille oubliée attend la suivante.',
    },
  ],
  keep: [
    'La taille d’abord, avec le guide ou un essayage.',
    'Une commande groupée a une date de clôture.',
    'La communication structurée, sans faute.',
  ],
};
