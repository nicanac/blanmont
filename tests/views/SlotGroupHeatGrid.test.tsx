/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import SlotGroupHeatGrid from '@/app/features/sondage/components/SlotGroupHeatGrid';
import { GroupLabelsProvider } from '@/app/context/GroupLabelsContext';
import { NO_GROUP_KEY, POLL_SLOTS, tallySlotsByGroup } from '@/app/lib/poll-slots';
import type { GroupSettings } from '@/app/constants/groups';
import type { PollResponse } from '@/app/types';

type Answer = Pick<PollResponse, 'slots' | 'dayChoice' | 'groupChoice'>;

const ANSWERS: Answer[] = [
  { slots: ['samedi-matin'], groupChoice: 'Groupe A' },
  { slots: ['samedi-matin', 'dimanche-matin'], groupChoice: 'Groupe B' },
  { slots: ['dimanche-matin'], groupChoice: 'Groupe B' },
  { slots: ['samedi-apres-midi'], groupChoice: 'Autre' },
  // Absent: counted nowhere.
  { slots: [], groupChoice: 'Groupe C' },
] as Answer[];

const SETTINGS: GroupSettings = {
  groups: [
    { code: 'A', label: 'GR1' },
    { code: 'B', label: 'GR2' },
    { code: 'BC', label: 'GR3' },
    { code: 'C', label: 'GR4' },
    { code: 'VTT', label: 'VTT' },
    { code: 'Gravel', label: 'Gravel' },
  ],
};

describe('tallySlotsByGroup', () => {
  it('counts riders per slot and group, two slots in both, absents nowhere, no group apart', () => {
    const { groups, cells } = tallySlotsByGroup(ANSWERS, (choice) => choice.replace('Groupe ', ''));
    expect(groups).toEqual(['A', 'B', NO_GROUP_KEY]);
    expect(cells.B).toEqual({ 'samedi-matin': 1, 'samedi-apres-midi': 0, 'dimanche-matin': 2 });
    expect(cells[NO_GROUP_KEY]['samedi-apres-midi']).toBe(1);
    expect(cells.C).toBeUndefined();
  });

  it('reads legacy dayChoice answers as slots', () => {
    const { cells } = tallySlotsByGroup([{ dayChoice: 'les-deux', groupChoice: 'Groupe A' } as Answer], (c) => c);
    expect(cells['Groupe A']['samedi-matin']).toBe(1);
    expect(cells['Groupe A']['dimanche-matin']).toBe(1);
  });
});

describe('SlotGroupHeatGrid', () => {
  it('prints slot rows, one column per club group even without a rider, named by the admin labels and a reading per cell', () => {
    render(
      <GroupLabelsProvider initialSettings={SETTINGS}>
        <SlotGroupHeatGrid responses={ANSWERS} slots={POLL_SLOTS} />
      </GroupLabelsProvider>
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Créneaux × groupes' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Membres inscrits par créneau et par groupe' });
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual(['GR1', 'GR2', 'GR3', 'GR4', 'VTT', 'Gravel', 'Sans groupe']);
    expect(within(table).getByRole('rowheader', { name: 'Dimanche matin' })).toBeInTheDocument();
    expect(within(table).getByText('Dimanche matin, GR2 : 2 membres')).toBeInTheDocument();
    expect(within(table).getByText('Samedi après-midi, GR1 : 0 membre')).toBeInTheDocument();
  });

  it('takes an h3 inside an admin section, and draws nothing before the first rider', () => {
    const { container, rerender } = render(
      <SlotGroupHeatGrid responses={ANSWERS} slots={POLL_SLOTS} headingLevel={3} />
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Créneaux × groupes' })).toBeInTheDocument();
    rerender(<SlotGroupHeatGrid responses={[{ slots: [], groupChoice: 'Groupe A' } as Answer]} slots={POLL_SLOTS} />);
    expect(container.querySelector('table')).toBeNull();
  });
});
