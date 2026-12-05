/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ParticipantCard from '@/app/features/sondage/components/ParticipantCard';
import GroupBreakdown from '@/app/features/sondage/components/GroupBreakdown';
import { POLL_SLOTS } from '@/app/lib/poll-slots';
import type { PollResponse } from '@/app/types';

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const RES = {
  id: 'r1',
  pollId: 'p',
  memberId: 'm1',
  memberName: 'Alain D',
  slots: ['samedi-matin'],
  groupChoice: 'Groupe A',
  comment: 'Je prends le café',
  createdAt: '2026-09-23T12:00:00Z',
} as PollResponse;

describe('pieces split out of WeekendPollView', () => {
  it('ParticipantCard toggles through its own button and shows the day-by-day detail when open', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <ul>
        <ParticipantCard res={RES} open={false} onToggle={onToggle} slotOptions={POLL_SLOTS} />
      </ul>
    );
    const button = screen.getByRole('button', { expanded: false });
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(
      <ul>
        <ParticipantCard res={RES} open onToggle={onToggle} slotOptions={POLL_SLOTS} />
      </ul>
    );
    expect(screen.getByText('Participation ce week-end')).toBeInTheDocument();
    expect(screen.getByText('ne roule pas')).toBeInTheDocument();
  });

  it('GroupBreakdown prints each group with its count read in words', () => {
    render(
      <GroupBreakdown
        groupRows={[
          { key: 'A', group: 'A', name: 'GR1' },
          { key: 'C', group: 'C', name: 'GR4' },
        ]}
        groupCounts={{ A: 3, C: 0 }}
        riders={3}
        groupTraces={{}}
      />
    );
    expect(screen.getByRole('heading', { name: 'Membres par groupe de niveau' })).toBeInTheDocument();
    expect(screen.getByText('GR1').closest('li')?.textContent).toContain('3 membres');
    expect(screen.getByText('GR4').closest('li')?.textContent).toContain('0 membre');
  });
});
