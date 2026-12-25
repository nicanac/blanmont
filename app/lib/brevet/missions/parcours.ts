import { cardOf } from '../catalogue';
import { button, click, css, inMain, look, type, type Mission, type StepContext } from '../steps';

const WANTED = 'brevet-hesbaye';
const onSheet = (c: StepContext): boolean => c.path === `/traces/${WANTED}`;

export const parcours: Mission = {
  ...cardOf('parcours')!,
  start: '/traces',
  intro: 'Mercredi soir, il fait encore bon. Vous voulez rouler vers la Hesbaye, seul ou à deux. Le club y a déjà tracé une boucle.',
  steps: [
    {
      id: 'chercher',
      title: 'Cherchez la Hesbaye',
      text: 'La case **Rechercher** accepte un nom, une commune ou une direction. Écrivez **Hesbaye**.',
      why: 'Les filtres font le reste : distance, dénivelé, note, direction, et même le retour vent dans le dos.',
      at: '/traces',
      actions: [type(css('#traces-recherche'), 'Recherche', 'Hesbaye')],
      done: (c) => c.path === '/traces' && /hesb/i.test(c.query.get('q') ?? ''),
    },
    {
      id: 'ouvrir',
      title: 'Ouvrez le parcours',
      text: 'Il en reste un. Cliquez sur **Tour de la Hesbaye**.',
      at: '/traces?q=Hesbaye',
      actions: [click(css(`main a[href="/traces/${WANTED}"]`), onSheet)],
      done: onSheet,
    },
    {
      id: 'lire',
      title: 'La fiche avant la route',
      text: 'La carte se colore selon le vent du jour : rouge de face, vert dans le dos. En dessous, le relief et les temps estimés par groupe.',
      why: 'Les temps estimés servent aussi à dire à la maison quand vous rentrez.',
      at: `/traces/${WANTED}`,
      actions: [look(css('main h1'))],
    },
    {
      id: 'avis',
      title: 'Qu’en pense le peloton ?',
      text: 'Descendez à **Avis du peloton** : Karim y prévient déjà pour le vent. Ces lignes viennent de membres qui ont roulé la boucle.',
      at: `/traces/${WANTED}`,
      actions: [look({ among: 'main h2, main h3', name: 'Avis du peloton' })],
    },
    {
      id: 'gpx',
      title: 'Emportez-le',
      text: 'Cliquez sur **Télécharger le GPX**. Garmin Connect, Wahoo, Bryton ou Komoot : tous savent ouvrir ce fichier.',
      at: `/traces/${WANTED}`,
      actions: [click(inMain('Télécharger le GPX', 'main a[href]'), (c) => c.left.some((o) => o.kind === 'download'))],
      done: (c) => c.left.some((o) => o.kind === 'download'),
    },
    {
      id: 'partager',
      title: 'Emmenez quelqu’un',
      text: 'Touchez **Partager** : un ami scanne le QR code avec son téléphone et repart avec le même tracé.',
      at: `/traces/${WANTED}`,
      actions: [click(button('Partager', 'main button'), (c) => c.sees(css('[role="dialog"][aria-modal="true"]')))],
      done: (c) => onSheet(c) && c.sees(css('[role="dialog"][aria-modal="true"]')),
    },
  ],
  questions: [
    {
      id: 'gpx-quoi',
      ask: 'À quoi sert le fichier GPX ?',
      options: ['À guider votre compteur sur le parcours', 'À enregistrer votre présence', 'À noter le parcours'],
      answer: 0,
      because: 'C’est le tracé de la boucle. Votre compteur ou votre téléphone le lit et vous guide.',
    },
    {
      id: 'vent-couleur',
      ask: 'Sur la carte d’un parcours, un tronçon est rouge. Qu’annonce-t-il ?',
      options: ['Du vent de face', 'Une forte montée', 'Une route fermée'],
      answer: 0,
      because: 'Rouge de face, orange de côté, vert dans le dos. Le relief, lui, se lit sur le profil.',
    },
  ],
  keep: [
    'Un nom, une commune ou une direction : la recherche comprend.',
    'La couleur de la carte, c’est le vent du jour.',
    'Le GPX se charge avec l’application de votre compteur.',
  ],
};
