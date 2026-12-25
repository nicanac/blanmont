import type { Objective } from '../exam';
import { addMessage, messageFrom } from '../practice-actions';
import { slotsOf, type StepContext } from '../steps';
import { CAPTAIN, FRIEND, myAnswer, type World } from '../world';
import { apresSortie } from './apres-sortie';
import { calendrier } from './calendrier';
import { equipement } from './equipement';
import { messages } from './messages';
import { pass } from './pass';
import { profil } from './profil';
import { sondage } from './sondage';
import type { Step } from '../steps';

const stepsOf = (mission: { steps: Step[] }, ...ids: string[]): Step['actions'] =>
  mission.steps.filter((s) => ids.includes(s.id)).flatMap((s) => s.actions ?? []);
const sent = (w: World, id: string): number => (w.threads[id] ?? []).filter((m) => m.senderId === w.me.id).length;
const wrote = (c: StepContext, id: string): boolean => sent(c.world, id) > sent(c.mission, id);
const mineIn = (w: World): number => w.reviews.filter((r) => r.memberId === w.me.id).length;

/** « Le grand samedi »: a whole week of the club, in any order. No hint, only the wanted result. */
export const OBJECTIVES: Objective[] = [
  {
    id: 'urgence',
    review: 'profil',
    title: 'Le club sait qui appeler si vous tombez',
    text: 'Votre fiche porte un nom et un numéro d’urgence.',
    at: '/profile',
    actions: stepsOf(profil, 'remplir'),
    done: (c) => Boolean(c.world.profile.iceContactName?.trim() && c.world.profile.iceContactPhone?.trim()),
  },
  {
    id: 'annonce',
    review: 'sondage',
    title: (c) => `Vous roulez ${slotsOf(c.world)[0].label.toLowerCase()}, en ${c.choice('B-')}`,
    text: 'Le capitaine compte sur vous, sur le parcours court.',
    at: '/sondage',
    actions: stepsOf(sondage, 'voter'),
    done: (c) => {
      const mine = myAnswer(c.world);
      return mine?.groupChoice === 'Groupe B' && mine.groupVariant === 'moins' && mine.slots?.length === 1 && mine.slots[0] === slotsOf(c.world)[0].id;
    },
  },
  {
    id: 'compteur',
    review: 'calendrier',
    title: 'Le parcours de samedi est prêt pour votre compteur',
    text: 'Un fichier GPX, celui de cette sortie-là.',
    at: (c) => `/calendrier?event=brevet-sortie-${c.world.saturday}`,
    actions: stepsOf(calendrier, 'ouvrir', 'gpx'),
    done: (c) => {
      const ride = c.world.events.find((e) => e.isoDate === c.world.saturday);
      return c.left.some((o) => o.kind === 'download' && (o.href.includes(ride?.id ?? '-') || o.href.includes(ride?.traceId ?? '-')));
    },
  },
  {
    id: 'agenda',
    review: 'calendrier',
    title: 'Les sorties arrivent seules dans votre agenda',
    text: 'Et l’heure se corrige si le club la change.',
    at: '/calendrier',
    actions: stepsOf(calendrier, 'agenda'),
    done: (c) => c.left.some((o) => /webcal|calendar\.google|outlook/.test(o.href)),
  },
  {
    id: 'capitaine',
    review: 'messages',
    title: 'Hugo a sa réponse',
    text: 'Il vous a écrit hier.',
    at: '/messages',
    actions: stepsOf(messages, 'repondre'),
    done: (c) => wrote(c, CAPTAIN),
  },
  {
    id: 'covoiturage',
    review: 'messages',
    title: 'Nadia sait que vous cherchez une voiture',
    text: 'Vous n’avez pas son numéro.',
    at: '/messages',
    actions: [...(stepsOf(messages, 'nouveau') ?? []), ...(stepsOf(messages, 'covoiturage') ?? [])],
    done: (c) => wrote(c, FRIEND),
    scene: {
      when: (c) => wrote(c, FRIEND),
      after: 1500,
      play: (w) => addMessage(w, FRIEND, messageFrom(FRIEND, 'Avec plaisir. Je passe à 12h20 ?')),
      notice: { who: 'Nadia Benali', text: 'Avec plaisir. Je passe à 12h20 ?' },
    },
  },
  {
    id: 'pointage',
    review: 'pass',
    title: 'Votre QR code est prêt à être scanné, en grand',
    text: 'Le capitaine arrive avec son téléphone.',
    at: '/profile/pass',
    actions: stepsOf(pass, 'plein-ecran'),
    done: (c) => c.path === '/profile/pass' && c.sees({ among: '[role="dialog"][aria-modal="true"]', name: /Pointage/ }),
  },
  {
    id: 'coureur',
    review: 'apres-sortie',
    title: 'Votre voix compte pour le coureur du jour',
    text: 'Pour la sortie de samedi dernier.',
    at: '/',
    actions: stepsOf(apresSortie, 'coureur'),
    done: (c) => (c.world.kudos[c.world.lastRideId] ?? []).some((v) => v.voterId === c.world.me.id),
  },
  {
    id: 'avis',
    review: 'apres-sortie',
    title: 'Le parcours de samedi dernier a votre avis',
    text: 'Des étoiles et une phrase, signées.',
    at: '/',
    actions: stepsOf(apresSortie, 'coureur', 'parcours'),
    done: (c) => mineIn(c.world) > mineIn(c.mission),
  },
  {
    id: 'tenue',
    review: 'equipement',
    title: 'Un coupe-vent est commandé à votre taille',
    text: 'La commande est enregistrée, prête à payer.',
    at: '/le-club/equipement/CoupeVent',
    actions: [...(stepsOf(equipement, 'trouver', 'ajouter', 'commander') ?? [])],
    done: (c) => c.world.orders.slice(c.mission.orders.length).some((o) => o.lines.some((l) => l.productId === 'CoupeVent')),
  },
];
