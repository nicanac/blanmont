'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { useAuth } from '@/app/context/AuthContext';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buildPollShareMessage, type WeekendTrace } from '@/app/lib/poll-share';
import { humanizePollTitle } from '@/app/lib/pollTitle';
import { traceForGroup, traceKey } from '@/app/lib/poll-traces';
import WeekendTraces from './WeekendTraces';
import QuickVoteCard from './QuickVoteCard';
import ParticipantCard from './ParticipantCard';
import GroupBreakdown from './GroupBreakdown';
import ShareGroupCard from './ShareGroupCard';
import { SHEET_NAME, SHEET_TITLE, ctaClass, plural } from './poll-ui';
import SlotGroupHeatGrid from './SlotGroupHeatGrid';
import type { CyclingGroup } from '@/app/constants/cycling';
import type { WeekendPoll, PollResponse, Member, PollSlot } from '@/app/types';
import type { SaturdayRideEmbedData } from '@/app/lib/saturday-ride-loader';
import SaturdayRideSession from '@/app/features/saturday-ride/components/SaturdayRideSession';
import {
  POLL_GROUP_OPTIONS,
  offeredPollSlots,
  responseSlots,
  responseGroupKey,
  pollGroupName,
  tallySlots,
} from '@/app/lib/poll-slots';
import { Select } from '@/app/components/ui/Select';

interface WeekendPollViewProps {
  poll: WeekendPoll | null;
  responses: PollResponse[];
  members: Member[];
  /** GPS traces the calendar lists for the poll's weekend (with their resolved map, if any). */
  traces?: WeekendTrace[];
  /** Active Saturday route vote (when enabled in back office and >= 2 options exist). */
  saturdayVote?: SaturdayRideEmbedData | null;
}

export default function WeekendPollView({
  poll,
  responses,
  members: _members,
  traces = [],
  saturdayVote = null,
}: WeekendPollViewProps): React.ReactElement {
  const { label, fullName, compare, key: groupOf } = useGroupLabels();
  const { user, isAuthenticated } = useAuth();
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterSlot, setFilterSlot] = useState<string>('all');
  /** Participant card opened to its full detail (one at a time). */
  const [openResponseId, setOpenResponseId] = useState<string | null>(null);

  const saturdayVoteSection =
    saturdayVote && saturdayVote.enabled && saturdayVote.activeRides.length > 0 ? (
      <section
        aria-label="Vote du parcours du samedi"
        className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8"
      >
        <div className="space-y-10 rounded-md border border-line bg-white p-5 sm:p-8 dark:border-night-line dark:bg-night-2">
          {saturdayVote.activeRides.map((ride) => (
            <SaturdayRideSession
              key={ride.id}
              ride={ride}
              traces={saturdayVote.traces}
              votes={saturdayVote.votes}
              candidateMeta={saturdayVote.candidateMeta}
              returnPath="/sondage"
              headingLevel={2}
              showDedicatedLink
            />
          ))}
        </div>
      </section>
    ) : null;

  if (!poll) {
    return (
      <>
        <SheetHeader
          sheet={SHEET_NAME}
          title={SHEET_TITLE}
          description="Aucun sondage actif pour le moment. Le prochain sondage des sorties du week-end sera ouvert par les capitaines de route."
          actions={
            <Link href="/calendrier" className={ctaClass}>
              <span>Consulter le calendrier des sorties</span>
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          }
        />
        {saturdayVoteSection && <div className="pt-8">{saturdayVoteSection}</div>}
      </>
    );
  }

  const myResponse = user ? (responses.find((r) => r.memberId === user.id) ?? null) : null;
  const tally = tallySlots(responses);
  const riders = responses.filter((r) => responseSlots(r).length > 0);

  // One row per group choice of the form (GR2+ and GR2− apart), named the way the form names them.
  // A GR2 answer saved before the split has no variant: it gets its own row while any exists.
  const groupRows: { key: string; group: CyclingGroup; name: string }[] = POLL_GROUP_OPTIONS.map(
    (o) => ({
      key: o.key,
      group: o.group.replace('Groupe ', '') as CyclingGroup,
      name: pollGroupName({ groupChoice: o.group, groupVariant: o.variant }, label),
    })
  );
  const rowKeyOf = (r: PollResponse): string | null =>
    responseGroupKey(r) ?? (r.groupChoice === 'Groupe B' ? 'B' : null);
  if (riders.some((r) => rowKeyOf(r) === 'B')) {
    groupRows.splice(
      groupRows.findIndex((g) => g.key === 'B+'),
      0,
      { key: 'B', group: 'B', name: label('Groupe B') }
    );
  }
  const groupCounts: Record<string, number> = Object.fromEntries(groupRows.map((g) => [g.key, 0]));
  riders.forEach((r) => {
    const key = rowKeyOf(r);
    if (key && groupCounts[key] !== undefined) groupCounts[key]++;
  });

  const filteredResponses = responses.filter((r) => {
    if (filterGroup !== 'all' && rowKeyOf(r) !== filterGroup) return false;
    const slots = responseSlots(r);
    if (filterSlot === 'absent') return slots.length === 0;
    if (filterSlot !== 'all') return slots.includes(filterSlot as PollSlot);
    return true;
  });

  // Participants per cycling group (GR2+ and GR2− share GR2's heading), then riders with no group, then absents.
  const byName = (a: PollResponse, b: PollResponse): number =>
    a.memberName.localeCompare(b.memberName, 'fr', { sensitivity: 'base' });
  const byGroup = new Map<string, PollResponse[]>();
  const ungrouped: PollResponse[] = [];
  const absents: PollResponse[] = [];
  filteredResponses.forEach((r) => {
    if (responseSlots(r).length === 0) return void absents.push(r);
    if (!r.groupChoice || r.groupChoice === 'Autre') return void ungrouped.push(r);
    const key = groupOf(r.groupChoice);
    byGroup.set(key, [...(byGroup.get(key) ?? []), r]);
  });
  const sections = [
    ...[...byGroup].sort(([a], [b]) => compare(a, b)).map(([key, members]) => ({ id: `g-${key}`, title: fullName(key), members })),
    { id: 'none', title: 'Sans groupe', members: ungrouped },
    { id: 'absent', title: 'Absents', members: absents },
  ]
    .filter((sec) => sec.members.length > 0)
    .map((sec) => ({ ...sec, members: [...sec.members].sort(byName) }));

  // Live tally printed as the cartouche legend (SheetHeader rule: key facts in the legend, not metric tiles).
  const slotOptions = offeredPollSlots(poll.weekendIsoDate, tally.bySlot);
  const legend = [
    ...slotOptions.map((s) => ({
      term: s.label,
      value: `${tally.bySlot[s.id]} membre${plural(tally.bySlot[s.id])}`,
      hint: s.departure,
    })),
    { term: 'Absents', value: `${tally.absent} membre${plural(tally.absent)}` },
  ];
  const signedIn = isAuthenticated && user;

  // A trace labelled for a group ("GR1", "GR2− · 85 km") puts its GPX link in that group's row;
  // the others (unlabelled, or a label no group carries) keep their button under the map.
  // Without its own trace, GR2+ takes GR1's (same route) and GR2− takes GR2's.
  const rowName = (key: string): string | undefined => groupRows.find((g) => g.key === key)?.name;
  const groupTraces = Object.fromEntries(
    groupRows.map((g) => {
      const routeKey = POLL_GROUP_OPTIONS.find((o) => o.key === g.key)?.sameRouteAs;
      const routeName = routeKey ? rowName(routeKey) : undefined;
      return [g.key, traceForGroup(traces, [g.name], routeName ? { sameRouteAs: [routeName] } : {})];
    })
  );
  const linkedKeys = new Set(Object.values(groupTraces).flatMap((t) => (t ? [traceKey(t)] : [])));

  // Group breakdown printed in the cartouche legend column, under the slot tally.
  // One line per group on a shared grid: swatch, name, share bar, count, GPX link.
  const groupBreakdown = (
    <GroupBreakdown groupRows={groupRows} groupCounts={groupCounts} riders={riders.length} groupTraces={groupTraces} />
  );

  // Participants: the cartouche's main footer, under the vote from lg and after the legend
  // (group breakdown with the GPX links) on phones, so the downloads stay above the long list.
  // Guests never get the names or photos (left out on the server too): a sign-in prompt instead.
  const participants = !signedIn ? (
    <p className="text-xs text-ink-3 dark:text-snow-3">
      La liste des participants est réservée aux membres connectés.
    </p>
  ) : (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-night-line">
          <h2 className="font-semiwide text-sm font-extrabold uppercase tracking-tight tabular-nums text-ink dark:text-snow">
            Liste des participants ({filteredResponses.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Select
              value={filterSlot}
              onChange={(e) => setFilterSlot(e.target.value)}
              className="min-h-[44px] cursor-pointer rounded-sm border border-line bg-paper px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.04em] text-ink focus:outline-hidden dark:border-night-line dark:bg-night-3 dark:text-snow"
              aria-label="Filtrer par créneau"
            >
              <option value="all">Tous les créneaux</option>
              {slotOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
              <option value="absent">Absents</option>
            </Select>
            <Select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="min-h-[44px] cursor-pointer rounded-sm border border-line bg-paper px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.04em] text-ink focus:outline-hidden dark:border-night-line dark:bg-night-3 dark:text-snow"
              aria-label="Filtrer par groupe"
            >
              <option value="all">Tous les groupes</option>
              {groupRows.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <p className="py-8 text-center text-xs italic text-ink-3 dark:text-snow-3">
            Aucune réponse correspondant aux filtres sélectionnés.
          </p>
        ) : (
          <ul
            tabIndex={0}
            aria-label="Liste des participants"
            className="max-h-[460px] space-y-4 overflow-y-auto pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {sections.map(({ id, title, members }) => (
              <li key={id}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                  <h3
                    id={`sondage-participants-${id}`}
                    className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                  >
                    {title} ({members.length})
                  </h3>
                </div>
                <ul
                  aria-labelledby={`sondage-participants-${id}`}
                  className="grid grid-cols-1 gap-2"
                >
                  {members.map((res) => (
                    <ParticipantCard
                      key={res.id}
                      res={res}
                      open={openResponseId === res.id}
                      onToggle={() => setOpenResponseId(openResponseId === res.id ? null : res.id)}
                      slotOptions={slotOptions}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
  );

  return (
    <>
      <SheetHeader
        sheet={SHEET_NAME}
        title={SHEET_TITLE}
        description={humanizePollTitle(poll.title)}
        legend={legend}
        legendFooter={
          <>
            {groupBreakdown}
            {traces.length > 0 && (
              <div className="mt-5 border-t border-line pt-5 dark:border-night-line">
                <WeekendTraces traces={traces} linkedKeys={linkedKeys} />
              </div>
            )}
          </>
        }
        mainFooter={
          <div className="space-y-6">
            <SlotGroupHeatGrid responses={responses} slots={slotOptions} />
            {participants}
          </div>
        }
        actions={
          signedIn ? undefined : (
            <Link href="/login?redirect=/sondage" className={ctaClass}>
              Se connecter pour répondre
            </Link>
          )
        }
      >
        {signedIn ? (
          <QuickVoteCard
            key={user.id}
            poll={poll}
            user={user}
            myResponse={myResponse}
            responses={responses}
            slotOptions={slotOptions}
          />
        ) : (
          <p className="max-w-[62ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            Connectez-vous avec votre compte membre pour indiquer vos créneaux et votre groupe.
          </p>
        )}
      </SheetHeader>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <ShareGroupCard
          message={buildPollShareMessage({ poll, responses, traces, groupName: label })}
        />
      </section>

      {saturdayVoteSection}
    </>
  );
}
