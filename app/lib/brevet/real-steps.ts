/**
 * « Pour de vrai »: what a new member does on the real site, once. Read from the club's data, never ticked by hand.
 */
import { profileCompleteness } from '@/app/lib/profile-completeness';
import { missionHref } from './paths';

export type RealStepId = 'urgence' | 'photo' | 'sondage' | 'pointage' | 'avis' | 'notifications' | 'app';

export interface RealStep {
  id: RealStepId;
  title: string;
  /** Why it matters to the others. */
  why: string;
  href: string;
  action: string;
  /** Where to learn it, when a mission does. */
  lesson?: string;
  done: boolean;
}

export interface RealFacts {
  profile: Parameters<typeof profileCompleteness>[0];
  hasRealPhoto: boolean;
  answeredPoll: boolean;
  checkedIn: boolean;
  reviewed: boolean;
  /** Null when the site cannot send notifications. */
  notified: boolean | null;
  /** The site can be installed as an app; whether it is, only the browser knows. */
  installable: boolean;
}

export function realStepsOf(facts: RealFacts): RealStep[] {
  const ice = profileCompleteness(facts.profile).items.find((i) => i.field === 'ice')?.done ?? false;
  const steps: (RealStep | false)[] = [
    {
      id: 'urgence',
      title: 'Enregistrer votre contact d’urgence',
      why: 'La seule ligne de cette liste qui peut sauver quelqu’un.',
      href: '/profile',
      action: 'Ouvrir mon profil',
      lesson: missionHref('profil'),
      done: ice,
    },
    {
      id: 'photo',
      title: 'Mettre votre photo',
      why: 'Sous un casque, tout le monde se ressemble.',
      href: '/profile',
      action: 'Ajouter ma photo',
      done: facts.hasRealPhoto,
    },
    {
      id: 'sondage',
      title: 'Répondre à votre premier sondage',
      why: 'Le capitaine sait que vous venez, et avec quel groupe.',
      href: '/sondage',
      action: 'Ouvrir le sondage',
      lesson: missionHref('sondage'),
      done: facts.answeredPoll,
    },
    {
      id: 'pointage',
      title: 'Vous faire pointer à un départ',
      why: 'Votre premier point au Carré Vert.',
      href: '/profile/pass',
      action: 'Ouvrir mon pass',
      lesson: missionHref('pass'),
      done: facts.checkedIn,
    },
    {
      id: 'avis',
      title: 'Donner un avis sur un parcours',
      why: 'Le suivant saura où sont les gravillons.',
      href: '/traces',
      action: 'Choisir un parcours',
      lesson: missionHref('apres-sortie'),
      done: facts.reviewed,
    },
    facts.installable && {
      id: 'app',
      title: 'Installer l’app sur votre téléphone',
      why: 'Le prochain départ en un geste, et votre pass même sans réseau.',
      href: '/mon-tableau',
      action: 'Installer l’app',
      done: false,
    },
    facts.notified !== null && {
      id: 'notifications',
      title: 'Activer les notifications',
      why: 'Le sondage du lundi vous trouve tout seul.',
      href: '/profile#notifications',
      action: 'Choisir mes notifications',
      done: facts.notified,
    },
  ];
  return steps.filter((s) => s !== false);
}
