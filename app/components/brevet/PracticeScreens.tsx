'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import EquipmentSheet from '@/app/(public)/le-club/equipement/EquipmentSheet';
import ProductSheet from '@/app/(public)/le-club/equipement/[id]/ProductSheet';
import CalendarSheet from '@/app/calendrier/CalendarSheet';
import { rideRoutes } from '@/app/calendrier/ride-routes';
import CheckoutClient from '@/app/checkout/CheckoutClient';
import CarreVertBand from '@/app/components/home/CarreVertBand';
import GroupRoads from '@/app/components/home/GroupRoads';
import HomeCover from '@/app/components/home/HomeCover';
import SeasonTimetable from '@/app/components/home/SeasonTimetable';
import WeekendBoard from '@/app/components/home/WeekendBoard';
import { tallyPoll, upcomingEvents } from '@/app/components/home/homeData';
import { rideReviewSlot } from '@/app/components/home/RideReviewSlot';
import { seasonWeeks } from '@/app/components/home/seasonWeeks';
import { buttonVariants } from '@/app/components/ui/Button';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import WeekendPollView from '@/app/features/sondage/components/WeekendPollView';
import TraceList from '@/app/features/traces/components/TraceList';
import LeaderboardView from '@/app/leaderboard/LeaderboardView';
import { pageOf } from '@/app/lib/brevet/screens';
import { kudosViewOf, reviewTracesOf } from '@/app/lib/brevet/practice-actions';
import { eventOf, everybody, personOf, type World } from '@/app/lib/brevet/world';
import { calculateLeaderboardFromAttendance, getPossibleCarresCount } from '@/app/lib/carreVert';
import { groupSummaryText } from '@/app/lib/groupSummary';
import { calendarAttendees, pollRespondentsForDay, type CalendarAttendee } from '@/app/lib/poll-attendance';
import { weekendTraces } from '@/app/lib/poll-share';
import { previewOf } from '@/app/lib/messages/model';
import type { PaymentInfo } from '@/app/lib/payments/settings';
import { getNextScheduledRide } from '@/app/lib/next-ride';
import { pendingRideReviews, withoutSkippedQuestions } from '@/app/lib/ride-review';
import { albumsForSheet, albumsForTrace, ridesForTrace } from '@/app/lib/trace-links';
import { weekendSchedule } from '@/app/lib/weekendSchedule';
import { withMemberTraceLinks } from '@/app/lib/member-trace';
import ConversationView from '@/app/messages/[memberId]/ConversationView';
import MessagesView from '@/app/messages/MessagesView';
import NewMessageView from '@/app/messages/nouveau/NewMessageView';
import ProfilePage from '@/app/profile/page';
import MemberPassClient from '@/app/profile/pass/MemberPassClient';
import SecuriteView from '@/app/securite/SecuriteView';
import TraceSheet from '@/app/traces/[id]/TraceSheet';

/** The members page reads the whole directory code: only loaded when it is opened. */
const MembersSheet = dynamic(() => import('./MembersPractice'), { ssr: false });

const NO_HERO = { badge: '', slides: [], cards: [] };

/** An account nobody can pay: the number is not a valid one, on purpose. */
const PAYMENT: PaymentInfo = {
  account: { beneficiary: 'Exemple, ne pas payer', iban: 'BE00000000000000' },
  ogmPlacement: 'structured',
  cash: { instructions: 'auprès du trésorier' },
  deadlineDays: 14,
  pickupPlace: 'Place de Blanmont',
  contact: null,
};

function attendanceList(world: World): { eventId: string; isoDate: string; members: Record<string, { memberId: string; name: string; group: string; markedAt: string }> }[] {
  return Object.entries(world.attendance).map(([eventId, ids]) => {
    const isoDate = eventOf(world, eventId)?.isoDate ?? world.today;
    return {
      eventId,
      isoDate,
      members: Object.fromEntries(
        ids.flatMap((id) => {
          const person = personOf(world, id);
          return person ? [[id, { memberId: id, name: person.name, group: person.group, markedAt: `${isoDate}T07:55:00Z` }]] : [];
        })
      ),
    };
  });
}

/** The year whose Carré Vert is on show: in early January, last season still has the rides. */
const carreYear = (world: World): number =>
  Number((world.events.findLast((e) => world.attendance[e.id])?.isoDate ?? world.today).slice(0, 4));

function carreVert(world: World): { year: number; possible: number; entries: ReturnType<typeof calculateLeaderboardFromAttendance> } {
  const year = carreYear(world);
  const roster = everybody(world).map((p) => ({ id: p.id, name: p.name, group: p.group, rides: 0, dates: [] }));
  return {
    year,
    possible: getPossibleCarresCount(world.events, year, { maxIsoDate: world.today }),
    entries: calculateLeaderboardFromAttendance(roster, world.events, attendanceList(world), year),
  };
}

function Home({ world }: { world: World }): React.ReactElement {
  const { settings } = useGroupLabels();
  const events = withMemberTraceLinks(world.events);
  const nextRide = getNextScheduledRide(events);
  const tally = tallyPoll(world.responses);
  const hasVoted = world.responses.some((r) => r.memberId === world.me.id);
  const year = Number(world.today.slice(0, 4));
  const { entries, possible, year: seasonYear } = carreVert(world);
  const next = world.events.find((e) => e.isoDate === nextRide.isoDate);
  const trace = world.traces.find((t) => t.id === next?.traceId);
  const last = eventOf(world, world.lastRideId);
  const view = kudosViewOf(world, world.lastRideId);
  const requests = last
    ? [
        {
          eventId: last.id,
          isoDate: last.isoDate,
          location: last.location,
          traces: reviewTracesOf(world, last.id),
          ...(view.ballot ? { kudos: view.ballot } : {}),
        },
      ]
    : [];
  const saturday = new Date(`${nextRide.isoDate}T12:00:00`).getDay() === 6;
  return (
    <div className="bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <HomeCover
        nextRide={nextRide}
        weather={null}
        heroSettings={NO_HERO}
        schedule={weekendSchedule(new Date(), saturday ? nextRide.departure : undefined)}
        groupNames={groupSummaryText(settings)}
        activePoll={world.poll}
        ridersAnnounced={tally.riders}
        groupCounts={tally.byGroup}
        hasVoted={hasVoted}
        route={
          trace?.polyline
            ? {
                name: trace.name,
                distanceKm: trace.distance ?? 0,
                elevationM: trace.elevation,
                polyline: trace.polyline,
                profile: trace.elevationProfile ?? [],
              }
            : null
        }
        reviewSlot={
          rideReviewSlot({ pending: withoutSkippedQuestions(pendingRideReviews(requests), world.skipped), feedback: null }) ??
          undefined
        }
      />
      <GroupRoads />
      <SeasonTimetable
        events={upcomingEvents(events, world.today, 6)}
        totalThisSeason={events.filter((e) => e.isoDate.startsWith(String(year))).length}
        season={{ year, weeks: seasonWeeks(events, year, world.today) }}
      />
      <WeekendBoard poll={world.poll} tally={tally} hasVoted={hasVoted} />
      <CarreVertBand
        year={seasonYear}
        possible={possible}
        riders={entries.filter((e) => e.rides > 0).slice(0, 8)}
        isAuthenticated
      />
    </div>
  );
}

function Calendar({ world }: { world: World }): React.ReactElement {
  const events = withMemberTraceLinks(world.events);
  const attended = new Map(attendanceList(world).map((a) => [a.eventId, a]));
  const attendanceMap: Record<string, CalendarAttendee[]> = {};
  for (const event of events) {
    const voters = event.isoDate >= world.saturday ? pollRespondentsForDay(onWeekend(world, event.isoDate), event.isoDate) : undefined;
    const attendees = calendarAttendees(attended.get(event.id), voters, new Map(), event.isoDate < world.today);
    if (attendees.length > 0) attendanceMap[event.id] = attendees;
  }
  const nextRide = getNextScheduledRide(events);
  return (
    <CalendarSheet
      events={events}
      attendanceMap={attendanceMap}
      reviews={{}}
      albums={{ linked: {}, candidates: {} }}
      routes={rideRoutes(world.events, world.traces)}
      nextRide={nextRide}
      // The programme of the weekend to come, also in the last days of December.
      todayIso={world.saturday}
    />
  );
}

/** The poll is about one weekend only. */
function onWeekend(world: World, isoDate: string): World['responses'] {
  const days = (Date.parse(isoDate) - Date.parse(world.saturday)) / 86_400_000;
  return days === 0 || days === 1 ? world.responses : [];
}

function Trace({ world, id }: { world: World; id: string }): React.ReactElement {
  const trace = world.traces.find((t) => t.id === id);
  if (!trace) return <OffSheet />;
  const rides = ridesForTrace(trace.id, world.events, world.today);
  const feedback = world.reviews.filter((r) => r.traceId === id);
  return (
    <TraceSheet
      trace={trace}
      todayIso={world.today}
      windReading={{ wind: null, arrows: [], shares: null }}
      keyPoints={[]}
      links={{ rides, albums: albumsForSheet(albumsForTrace({ trace, rides, albums: [] })) }}
      reviews={{
        feedback,
        authors: Object.fromEntries(feedback.flatMap((f) => (f.memberId ? [[f.memberId, { name: f.memberName ?? '' }]] : []))),
        average: feedback.length ? feedback.reduce((sum, f) => sum + f.rating, 0) / feedback.length : null,
      }}
    />
  );
}

function Messages({ world, query }: { world: World; query: URLSearchParams }): React.ReactElement {
  const conversations = Object.entries(world.threads)
    .flatMap(([otherId, messages]) => {
      const last = messages.at(-1);
      if (!last) return [];
      return [
        {
          otherId,
          otherName: personOf(world, otherId)?.name ?? '',
          lastText: previewOf(last.text),
          lastSenderId: last.senderId,
          lastAt: last.createdAt,
          unread: world.unread[otherId] ?? 0,
        },
      ];
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const reviews = world.reviews
    .filter((r) => r.memberId === world.me.id)
    .map((r) => ({ ...r, traceName: world.traces.find((t) => t.id === r.traceId)?.name ?? null }));
  return (
    <MessagesView
      conversations={conversations}
      reviews={reviews}
      selfId={world.me.id}
      tab={query.get('vue') === 'avis' ? 'avis' : 'conversations'}
      now={new Date()}
    />
  );
}

function Leaderboard({ world, query }: { world: World; query: URLSearchParams }): React.ReactElement {
  const { year, possible, entries } = carreVert(world);
  return (
    <LeaderboardView
      entries={entries}
      events={withMemberTraceLinks(world.events)}
      totalPossibleRides={possible}
      selectedYear={year}
      availableYears={[year]}
      initialMemberId={query.get('member') ?? undefined}
      initialGroup={query.get('group') ?? undefined}
      isHallOfFame={false}
      hallOfFame={[]}
      isAuthenticated
    />
  );
}

/** A page of the site that the practice does not hold. */
function OffSheet(): React.ReactElement {
  return (
    <section className="mx-auto flex min-h-[70vh] max-w-3xl flex-col justify-center px-4 py-16 sm:px-6">
      <div className="corner-ticks border border-line bg-white p-6 sm:p-10 dark:border-night-line dark:bg-night-2">
        <h1 className="font-wide text-2xl font-extrabold uppercase leading-none text-ink sm:text-3xl dark:text-snow">
          Hors de la feuille
        </h1>
        <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-ink-2 dark:text-snow-2">
          Cette page existe sur le site du club, mais l’entraînement n’en a pas besoin. Revenez sur la route par le calendrier ou
          par l’accueil.
        </p>
        <div className="action-row mt-6 flex flex-wrap gap-3">
          <Link href="/calendrier" className={buttonVariants({ variant: 'default' })}>
            Calendrier
          </Link>
          <Link href="/" className={buttonVariants({ variant: 'outline' })}>
            Accueil
          </Link>
        </div>
      </div>
    </section>
  );
}

/** The real screens of the club, for the address on show, with the practice data in place of the database. */
export function PracticeScreen({ world, url }: { world: World; url: URL }): React.ReactElement {
  const page = pageOf(url.pathname);
  const query = url.searchParams;
  const shop = { equipment: world.equipment, campaign: world.campaign, payment: PAYMENT };
  switch (page.name) {
    case 'home':
      return <Home world={world} />;
    case 'calendar':
      return <Calendar world={world} />;
    case 'poll':
      return (
        <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
          <WeekendPollView
            poll={world.poll}
            responses={world.responses}
            members={[]}
            traces={weekendTraces(withMemberTraceLinks(world.events), world.saturday)}
            traceRoutes={null}
          />
        </div>
      );
    case 'traces':
      return <TraceList initialTraces={world.traces} loadFailed={false} wind={null} />;
    case 'trace':
      return <Trace world={world} id={page.id} />;
    case 'messages':
      return <Messages world={world} query={query} />;
    case 'new-message':
      return <NewMessageView contacts={world.people.map((p) => ({ id: p.id, name: p.name }))} />;
    case 'conversation': {
      const other = personOf(world, page.id);
      if (!other) return <OffSheet />;
      const trace = world.traces.find((t) => t.id === query.get('trace'));
      return (
        <ConversationView
          selfId={world.me.id}
          other={{ id: other.id, name: other.name }}
          messages={world.threads[other.id] ?? []}
          attached={trace ? { id: trace.id, name: trace.name } : null}
        />
      );
    }
    case 'profile':
      return <ProfilePage />;
    case 'pass':
      return <MemberPassClient />;
    case 'carre-vert':
      return <Leaderboard world={world} query={query} />;
    case 'members':
      return <MembersSheet people={everybody(world)} />;
    case 'safety':
      return <SecuriteView />;
    case 'equipment':
      return <EquipmentSheet {...shop} isMember />;
    case 'product': {
      const product = world.equipment.find((e) => e.id === page.id);
      return product ? <ProductSheet product={product} {...shop} isMember /> : <OffSheet />;
    }
    case 'checkout':
      return <CheckoutClient memberName={world.me.name} {...shop} />;
    default:
      return <OffSheet />;
  }
}

