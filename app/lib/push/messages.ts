import type { PushMessage } from './send';

/** French copy of the automatic notifications. */
export function pollMessage(poll: { title: string; weekendIsoDate: string }): PushMessage {
  const day = new Date(`${poll.weekendIsoDate}T00:00:00Z`);
  const weekend = Number.isNaN(day.getTime())
    ? ''
    : ` du ${new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(day)}`;
  return {
    title: 'Nouveau sondage',
    body: poll.title ? poll.title : `Qui roule ce week-end${weekend} ? Répondez en une minute.`,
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
