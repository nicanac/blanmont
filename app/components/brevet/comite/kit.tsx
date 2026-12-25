import type { MyAdminAccess } from '@/app/constants/admin-sections';
import { COMMITTEE_CERTIFICATE, COMMITTEE_EXAM, COMMITTEE_HOME, committeeHref } from '@/app/lib/brevet/paths';
import { cardsFor, committeeCardOf, petalOf } from '@/app/lib/comite/catalogue';
import type { CourseKit } from '../course-kit';
import { markOf } from './marks';

/** The committee's course for the shared screens. The missions are the ones this officer's rights open. */
export const committeeKit = (access: MyAdminAccess, leave?: (href: string) => void): CourseKit => ({
  cards: cardsFor(access),
  home: COMMITTEE_HOME,
  start: '/admin',
  exam: COMMITTEE_EXAM,
  certificate: COMMITTEE_CERTIFICATE,
  hrefOf: committeeHref,
  routeOf: ({ id }) => petalOf(committeeCardOf(id)?.petal ?? 'prologue').route,
  markOf: ({ id }) => {
    const card = committeeCardOf(id);
    return card ? markOf(card) : null;
  },
  coachName: 'Votre prédécesseur au comité',
  examName: 'La semaine du comité',
  examStart: 'Prendre la semaine du comité',
  phoneUpTo: 767,
  leave,
});
