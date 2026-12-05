'use client';

import React from 'react';
import { SegmentBar, type Segment } from '@/app/components/carte/SegmentBar';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import type { ChartInk } from '@/app/lib/inks';
import type { PollTally } from './homeData';

/**
 * Each group's spot ink, after its road class on the sheet (RoadSwatch): A the red main road,
 * B the amber secondary road, BC the amber-cased link road (amber, lighter), C the cased local
 * road in ink, VTT the woods, Gravel the bistre track. "Autre" stays a quiet grey.
 */
const GROUP_INKS: ReadonlyArray<{ id: keyof PollTally['byGroup']; ink: ChartInk; muted?: boolean }> = [
  { id: 'A', ink: 'brand-vif' },
  { id: 'B', ink: 'ambre' },
  { id: 'BC', ink: 'ambre', muted: true },
  { id: 'C', ink: 'ink' },
  { id: 'VTT', ink: 'vert' },
  { id: 'Gravel', ink: 'bistre' },
  { id: 'Autre', ink: 'ink-3' },
];

/** The riders' spread across the groups as one bar; the counts are printed under it. */
export function groupShareSegments(
  byGroup: Partial<PollTally['byGroup']>,
  label: (code: string) => string
): Segment[] {
  return GROUP_INKS.map((g) => ({
    key: g.id,
    label: g.id === 'Autre' ? 'Autre' : label(g.id),
    value: byGroup[g.id] ?? 0,
    ink: g.ink,
    muted: g.muted,
  }));
}

export default function GroupShareBar({
  byGroup,
  className,
}: {
  byGroup: Partial<PollTally['byGroup']>;
  className?: string;
}): React.ReactElement {
  const { label } = useGroupLabels();
  return (
    <SegmentBar
      label="Répartition par groupe"
      segments={groupShareSegments(byGroup, label)}
      className={className}
      barClassName="h-3"
    />
  );
}
