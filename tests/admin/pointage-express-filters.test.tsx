/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PointageExpressClient from '@/app/admin/pointage-express/PointageExpressClient';
import { GroupLabelsProvider } from '@/app/context/GroupLabelsContext';
import type { GroupSettings } from '@/app/constants/groups';
import type { CalendarEvent, Member } from '@/app/types';
import type { PollRespondent } from '@/app/lib/poll-attendance';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('sonner', () => ({
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('@/app/utils/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/utils/date')>()),
  getTodayIso: () => '2026-11-28',
}));

const MERGED_SETTINGS: GroupSettings = {
  groups: [
    { code: 'A', label: 'GR1', aliases: ['A-'] },
    { code: 'B', label: 'GR2' },
    { code: 'BC', label: 'GR3' },
    { code: 'C', label: 'GR4', aliases: ['Club'] },
    { code: 'VTT', label: 'VTT', aliases: ['V'] },
  ],
};

const EVENTS: CalendarEvent[] = [
  { id: 'sat', isoDate: '2026-11-28', location: 'Blanmont', departure: '9h00' } as CalendarEvent,
];

const mkMember = (
  id: string,
  name: string,
  preferredGroup?: Member['preferredGroup']
): Member => ({ id, name, role: ['Membre'], bio: '', photoUrl: '', preferredGroup });

const MEMBERS: Member[] = [
  mkMember('m-pref-a', 'Adrien Delforge', 'A'),
  mkMember('m-lb-a', 'Christian Marquigny'), // no preferredGroup, A in leaderboard
  mkMember('m-lb-aminus', 'Jérôme Galle'), // no preferredGroup, A- (alias of A) in leaderboard
  mkMember('m-poll-a', 'Nicolas Bruyère', 'B'), // preferred B, voted A in poll
  mkMember('m-att-a', 'Sébastien Baeyens', 'B'), // preferred B, checked in as A
  mkMember('m-pref-b', 'Marc Dupont', 'B'),
  mkMember('m-lb-v', 'Laurent VTT'), // V (alias of VTT) in leaderboard
  mkMember('m-lb-club', 'Luc Club'), // Club (alias of C / GR4) in leaderboard
  mkMember('m-unset', 'Nouveau Membre'), // no group anywhere
];

const LEADERBOARD_GROUPS: Record<string, string> = {
  'm-lb-a': 'A',
  'm-lb-aminus': 'A-',
  'm-lb-v': 'V',
  'm-lb-club': 'Club',
};

const POLL_RESPONDENTS: Record<string, PollRespondent[]> = {
  sat: [{ memberId: 'm-poll-a', name: 'Nicolas Bruyère', group: 'A', slotsLabel: 'Samedi matin' }],
};

const ATTENDANCE_MAP = {
  sat: {
    'm-att-a': { name: 'Sébastien Baeyens', group: 'A', markedAt: '2026-11-28T08:00:00Z' },
    'm-lb-aminus': { name: 'Jérôme Galle', group: 'A-', markedAt: '2026-11-28T08:01:00Z' },
    'm-lb-v': { name: 'Laurent VTT', group: 'V', markedAt: '2026-11-28T08:02:00Z' },
  },
};

function renderWithGroups(ui: React.ReactElement) {
  return render(<GroupLabelsProvider initialSettings={MERGED_SETTINGS}>{ui}</GroupLabelsProvider>);
}

describe('Pointage Express: group filters, leaderboard fallback & aliases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (window as any).location;
    (window as any).location = new URL('https://blanmont.be/admin/pointage-express');
    global.fetch = vi.fn(async () => Response.json({ success: true })) as any;
  });

  it('shows all GR1 riders (preferred, leaderboard, alias A-, poll, attendance) with counts and never dumps unset members into GR2', () => {
    renderWithGroups(
      <PointageExpressClient
        initialEvents={EVENTS}
        members={MEMBERS}
        initialAttendanceMap={ATTENDANCE_MAP}
        pollRespondents={POLL_RESPONDENTS}
        initialPollPrefilled={{ sat: ['m-poll-a'] }}
        leaderboardGroups={LEADERBOARD_GROUPS}
      />
    );

    const gr1Chip = screen.getByRole('button', { name: /^GR1\s*5$/ });
    const gr2Chip = screen.getByRole('button', { name: /^GR2\s*1$/ });
    const gr4Chip = screen.getByRole('button', { name: /^GR4\s*1$/ });
    const vttChip = screen.getByRole('button', { name: /^VTT\s*1$/ });
    const unsetChip = screen.getByRole('button', { name: /^Sans groupe\s*1$/ });

    expect(gr1Chip).toBeInTheDocument();
    expect(gr2Chip).toBeInTheDocument();
    // A group nobody belongs to gets no chip.
    expect(screen.queryByRole('button', { name: /^GR3/ })).not.toBeInTheDocument();
    expect(gr4Chip).toBeInTheDocument();
    expect(vttChip).toBeInTheDocument();
    expect(unsetChip).toBeInTheDocument();

    // Filter GR1: shows all 5 GR1 riders (none of the B/VTT/Club/unset riders)
    fireEvent.click(gr1Chip);
    expect(screen.getByText('Adrien Delforge')).toBeInTheDocument();
    expect(screen.getByText('Christian Marquigny')).toBeInTheDocument();
    expect(screen.getByText('Jérôme Galle')).toBeInTheDocument();
    expect(screen.getByText('Nicolas Bruyère')).toBeInTheDocument();
    expect(screen.getByText('Sébastien Baeyens')).toBeInTheDocument();
    expect(screen.queryByText('Marc Dupont')).not.toBeInTheDocument();
    expect(screen.queryByText('Nouveau Membre')).not.toBeInTheDocument();

    // Filter GR2: only Marc Dupont (Nouveau Membre is NOT silently treated as GR2)
    fireEvent.click(gr2Chip);
    expect(screen.getByText('Marc Dupont')).toBeInTheDocument();
    expect(screen.queryByText('Nouveau Membre')).not.toBeInTheDocument();

    // Filter GR4: Luc Club (alias Club -> C / GR4)
    fireEvent.click(gr4Chip);
    expect(screen.getByText('Luc Club')).toBeInTheDocument();

    // Filter VTT: Laurent VTT (alias V -> VTT)
    fireEvent.click(vttChip);
    expect(screen.getByText('Laurent VTT')).toBeInTheDocument();

    // Filter Sans groupe: Nouveau Membre displays "Groupe non défini"
    fireEvent.click(unsetChip);
    expect(screen.getByText('Nouveau Membre')).toBeInTheDocument();
    expect(screen.getByText('Groupe non défini')).toBeInTheDocument();
  });

  it('buckets alias codes in the top attendance counters and sends canonical group on check-in', async () => {
    const fetchMock = vi.fn(async () => Response.json({ success: true }));
    global.fetch = fetchMock as any;

    renderWithGroups(
      <PointageExpressClient
        initialEvents={EVENTS}
        members={MEMBERS}
        initialAttendanceMap={ATTENDANCE_MAP}
        pollRespondents={POLL_RESPONDENTS}
        initialPollPrefilled={{ sat: ['m-poll-a'] }}
        leaderboardGroups={LEADERBOARD_GROUPS}
      />
    );

    // Present in ATTENDANCE_MAP: m-att-a (A) + m-lb-aminus (A- -> A) => 2 GR1; m-lb-v (V -> VTT) => 1 VTT
    const header = document.getElementById('pointage-express-header') as HTMLElement;
    const legendValue = (term: string): string | null =>
      within(header).getByText(term).nextElementSibling?.textContent ?? null;
    expect(legendValue('GR1')).toBe('2');
    expect(legendValue('VTT')).toBe('1');

    // Check in Christian Marquigny (leaderboard 'A') -> posts group 'A'
    const christianRow = screen.getByText('Christian Marquigny').closest('div.flex.items-center.justify-between') as HTMLElement;
    fireEvent.click(within(christianRow).getAllByRole('button')[0]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String((fetchMock.mock.calls[0] as any)[1].body));
    expect(body).toMatchObject({ memberId: 'm-lb-a', group: 'A', action: 'add' });
  });

  it('hides the Sans groupe chip when every member has a resolved group and wraps search in a <search> landmark', () => {
    renderWithGroups(
      <PointageExpressClient
        initialEvents={EVENTS}
        members={[mkMember('m1', 'Jérôme Galle', 'A')]}
        initialAttendanceMap={{}}
        leaderboardGroups={{}}
      />
    );

    expect(screen.queryByRole('button', { name: /Sans groupe/ })).not.toBeInTheDocument();
    const searchInput = screen.getByRole('textbox', { name: /Rechercher un coureur/i });
    expect(searchInput.closest('search')).not.toBeNull();
    expect(searchInput).toHaveAttribute('autocorrect', 'off');
    expect(searchInput).toHaveAttribute('autocapitalize', 'none');
    expect(searchInput).toHaveAttribute('spellcheck', 'false');

    // Accent-insensitive search finds Jérôme when typing "jerome"
    fireEvent.change(searchInput, { target: { value: 'jerome' } });
    expect(screen.getByText('Jérôme Galle')).toBeInTheDocument();
  });
});
