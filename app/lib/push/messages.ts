import { rideDayLabel } from '../ride-review';
import { humanizePollTitle } from '../pollTitle';
import type { PushMessage } from './send';

/** French copy of the automatic notifications. */
export function pollMessage(poll: { title: string; weekendIsoDate: string }): PushMessage {
  const day = new Date(`${poll.weekendIsoDate}T00:00:00Z`);
  const weekend = Number.isNaN(day.getTime())
    ? ''
    : ` du ${new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(day)}`;
  return {
    title: 'Nouveau sondage',
    body: poll.title ? humanizePollTitle(poll.title) : `Qui roule ce week-end${weekend} ? Répondez en une minute.`,
    url: '/sondage',
  };
}

export function traceMessage(trace: { id: string; name: string; distance?: number; elevation?: number }): PushMessage {
  const facts = [
    trace.distance ? `${Math.round(trace.distance)} km` : '',
    trace.elevation ? `${Math.round(trace.elevation)} m D+` : '',
  ].filter(Boolean);
  return {
    title: 'Nouvelle trace',
    body: [trace.name, ...facts].join(' · '),
    url: `/traces/${trace.id}`,
  };
}

/**
 * The day after a ride, to a member who rode it (app/lib/ride-review-push): « Comment était le parcours
 * de samedi ? ». One trace left to review opens its route sheet on the review form; several (one per
 * group) open the home page, whose strip lists them.
 */
export function rideReviewMessage(ride: {
  isoDate: string;
  traces: readonly { traceId: string; name: string }[];
}): PushMessage {
  const weekday = rideDayLabel(ride.isoDate).split(' ')[0];
  const only = ride.traces.length === 1 ? ride.traces[0] : null;
  return {
    title: `Comment était le parcours de ${weekday} ?`,
    body: only
      ? `Notez « ${only.name} » en deux minutes : revêtement, circulation, côtes à connaître.`
      : 'Notez le parcours que vous avez suivi, en deux minutes : revêtement, circulation, côtes à connaître.',
    url: only ? `/traces/${only.traceId}#feedback-form` : '/',
  };
}
