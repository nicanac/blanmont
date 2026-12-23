'use client';

import React from 'react';
import { HeatGrid } from '@/app/components/carte/HeatGrid';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { NO_GROUP_KEY, POLL_GROUP_OPTIONS, tallySlotsByGroup, type PollSlotInfo } from '@/app/lib/poll-slots';
import type { PollResponse } from '@/app/types';

/**
 * Which slot, which group, in one view: riders of the weekend poll per slot (rows) and per
 * group (columns, in the club's group order, "Sans groupe" last when any), as the kit's heat grid.
 * Shared by the member page /sondage and the admin poll detail; group names follow the
 * admin's labels (GroupLabels). Nothing when nobody rides yet.
 */
export default function SlotGroupHeatGrid({
  responses,
  slots,
  headingId = 'sondage-heatgrid',
  headingLevel = 2,
  className,
}: {
  responses: ReadonlyArray<Pick<PollResponse, 'slots' | 'dayChoice' | 'groupChoice'>>;
  /** Slots offered this weekend, in display order. */
  slots: ReadonlyArray<PollSlotInfo>;
  headingId?: string;
  /** h3 inside an admin section that already has its h2. */
  headingLevel?: 2 | 3;
  className?: string;
}): React.ReactElement | null {
  const { label, compare, key } = useGroupLabels();
  const { groups, cells } = tallySlotsByGroup(responses, (choice) => key(choice));
  if (groups.length === 0) return null;
  // Every group the poll offers has its column, so an empty one reads as « personne » and not as missing.
  const columns = new Set([...POLL_GROUP_OPTIONS.map((o) => key(o.group)), ...groups]);
  const ordered = [
    ...[...columns].filter((g) => g !== NO_GROUP_KEY).sort(compare),
    ...(groups.includes(NO_GROUP_KEY) ? [NO_GROUP_KEY] : []),
  ];
  const colText = (g: string): string => (g === NO_GROUP_KEY ? 'Sans groupe' : label(g));
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <section aria-labelledby={headingId} className={className}>
      <Heading
        id={headingId}
        className="mb-2 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
      >
        Créneaux × groupes
      </Heading>
      <HeatGrid
        caption="Membres inscrits par créneau et par groupe"
        rows={slots.map((s) => ({ key: s.id, label: s.label }))}
        cols={ordered.map((g) => ({ key: g, label: colText(g) }))}
        value={(slot, group) => cells[group]?.[slot as PollSlotInfo['id']] ?? 0}
        cellLabel={(row, col, n) => `${row.label}, ${col.label} : ${n} membre${n > 1 ? 's' : ''}`}
      />
    </section>
  );
}
