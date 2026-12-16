import type { CalendarEvent, PollResponse, WeekendPoll } from '@/app/types';
import { formatFrenchDate } from '@/app/utils/date';
import type { TraceRoute } from './trace-route';
import { rideTraces, rideTraceTitle } from './ride-traces';
import { SITE_URL } from '../constants/site';
import {
  POLL_GROUP_OPTIONS,
  offeredPollSlots,
  pollGroupName,
  responseGroupKey,
  responseSlots,
  tallySlots,
} from './poll-slots';

export const SONDAGE_URL = `${SITE_URL}/sondage`;

export interface WeekendTrace {
  /** Calendar event of the ride: the page links its member download, `/api/trace/<eventId>` (#259). */
  eventId: string;
  /** Position of the trace in its ride (0 = main): the download is `/api/trace/<eventId>?t=<index>`. */
  index: number;
  /** Group or distance of the trace when the ride has several ("GR1", "110 km"); '' otherwise. */
  label: string;
  /** Catalogue trace of this ride (#255): when set, `/traces/<traceId>` is its page. */
  traceId?: string;
  isoDate: string;
  /** Source link (Garmin, Strava, Komoot, GPX file): drawn server-side, shared on WhatsApp. */
  url: string;
  /** Map and figures resolved server-side (`withTraceRoutes`); null or absent = link only. */
  route?: TraceRoute | null;
  /**
   * The server is drawing this link (`canDrawTraceRoute`): while its route streams in, the
   * placeholder reserves the map and the figures. Absent = a link that is never drawn.
   */
  drawable?: boolean;
}

/**
 * GPS traces the calendar lists for the poll's weekend: the target Saturday and the Sunday after,
 * every trace of each ride (one per group or distance), main trace first.
 */
export function weekendTraces(
  events: readonly CalendarEvent[],
  saturdayIso: string
): WeekendTrace[] {
  const [y, m, d] = saturdayIso.split('-').map(Number);
  const sundayIso = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return events
    .filter((e) => e.isoDate === saturdayIso || e.isoDate === sundayIso)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate))
    .flatMap((e) => {
      const traces = rideTraces(e);
      return traces.map((t) => ({
        eventId: e.id,
        index: t.index,
        label: rideTraceTitle(t, traces.length),
        ...(t.traceId ? { traceId: t.traceId } : {}),
        isoDate: e.isoDate,
        url: t.gpxUrl,
      }));
    });
}

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;
const dayLabel = (iso: string): string =>
  formatFrenchDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * WhatsApp message with the live state of the poll: riders per slot and per group,
 * the weekend's GPS traces and the poll link. *bold* is WhatsApp markup.
 */
export function buildPollShareMessage({
  poll,
  responses,
  traces,
  groupName,
}: {
  poll: Pick<WeekendPoll, 'weekendIsoDate' | 'status'>;
  responses: readonly PollResponse[];
  traces: readonly (Pick<WeekendTrace, 'isoDate' | 'url'> & Partial<Pick<WeekendTrace, 'label'>>)[];
  /** Maps a stored group code to its display name (useGroupLabels().label). */
  groupName: (code: string) => string;
}): string {
  const tally = tallySlots(responses);
  const lines = [
    '🚴 *Sondage du week-end — CC Blanmont*',
    `📅 ${dayLabel(poll.weekendIsoDate)}`,
    '',
    `👥 *${plural(tally.riders, 'membre')} inscrit${tally.riders > 1 ? 's' : ''}*${
      tally.absent ? ` · ${plural(tally.absent, 'absent')}` : ''
    }`,
    ...offeredPollSlots(poll.weekendIsoDate, tally.bySlot).map(
      (s) => `• ${s.label} (${s.departure.replace('Départ à ', '')}) : ${tally.bySlot[s.id]}`
    ),
  ];

  // Riders per group, in the quick-vote order (GR1, GR2+, GR2−…); unknown groups last.
  const rank = (r: PollResponse): number => {
    const i = POLL_GROUP_OPTIONS.findIndex((o) => o.key === responseGroupKey(r));
    return i < 0 ? POLL_GROUP_OPTIONS.length : i;
  };
  const counts = new Map<string, number>();
  responses
    .filter((r) => responseSlots(r).length > 0)
    .sort((a, b) => rank(a) - rank(b))
    .forEach((r) => {
      const name = pollGroupName(r, groupName);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    });
  if (counts.size > 0) {
    lines.push(`🏁 Groupes : ${[...counts].map(([name, n]) => `${name} ${n}`).join(' · ')}`);
  }

  if (traces.length > 0) lines.push('');
  traces.forEach((t) =>
    lines.push(`🗺️ Tracé GPS · ${dayLabel(t.isoDate)}${t.label ? ` · ${t.label}` : ''} : ${t.url}`)
  );

  lines.push(
    '',
    poll.status === 'closed'
      ? `🔒 Votes clôturés · détails : ${SONDAGE_URL}`
      : `🗳️ Votez ici : ${SONDAGE_URL}`
  );
  return lines.join('\n');
}

/**
 * Responses as a guest may see them: slots and groups for the tallies, nothing that names a
 * member (id, name, photo, comment, custom answers). Stripped on the server, so the details
 * never reach a logged-out browser.
 */
export function anonymizePollResponses(responses: readonly PollResponse[]): PollResponse[] {
  return responses.map((r, i) => ({
    id: `anonymous-${i}`,
    pollId: r.pollId,
    memberId: '',
    memberName: '',
    slots: r.slots,
    dayChoice: r.dayChoice,
    groupChoice: r.groupChoice,
    groupVariant: r.groupVariant,
    updatedAt: r.updatedAt,
  }));
}
