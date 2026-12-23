/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WeekendPollView from '@/app/features/sondage/components/WeekendPollView';
import type { WeekendPoll, PollResponse, Member } from '@/app/types';
import type { WeekendTrace } from '@/app/lib/poll-share';
import { GroupLabelsProvider } from '@/app/context/GroupLabelsContext';
import { submitWeekendPollResponseAction, deleteWeekendPollResponseAction } from '@/app/actions';
import { pick, selectOptions } from '@/tests/utils/select';

// Mock next/image
vi.mock('next/image', () => ({
  default: ({ src, alt, ...props }: any) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} {...props} />
  ),
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Leaflet is client-only: the trace map is replaced by a probe.
vi.mock('next/dynamic', () => ({
  default: () =>
    function MapProbe() {
      return <div data-testid="trace-map" />;
    },
}));

// Mock AuthContext
let mockAuthState = {
  user: null as any,
  isAuthenticated: false,
};

vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

// Mock server actions
vi.mock('@/app/actions', () => ({
  submitWeekendPollResponseAction: vi.fn(),
  deleteWeekendPollResponseAction: vi.fn(),
}));

const mockPoll: WeekendPoll = {
  id: 'poll-123',
  title: 'Sorties du week-end du 26-27 Septembre',
  description: 'Votez pour vos disponibilités et vos groupes préférés.',
  weekendIsoDate: '2026-09-26',
  status: 'active',
  createdAt: '2026-09-22T10:00:00Z',
};

const mockResponses: PollResponse[] = [
  {
    updatedAt: '2026-09-22T12:00:00Z',
    id: 'res-1',
    pollId: 'poll-123',
    memberId: 'm1',
    memberName: 'Nicolas Bruyère',
    dayChoice: 'samedi',
    groupChoice: 'Groupe A',
    comment: 'Départ 8h30 à la Place.',
  },
  {
    updatedAt: '2026-09-22T12:00:00Z',
    id: 'res-2',
    pollId: 'poll-123',
    memberId: 'm2',
    memberName: 'Laurent Cycliste',
    dayChoice: 'dimanche',
    groupChoice: 'Groupe B',
  },
  {
    updatedAt: '2026-09-22T12:00:00Z',
    id: 'res-3',
    pollId: 'poll-123',
    memberId: 'm3',
    memberName: 'Alain D',
    dayChoice: 'les-deux',
    groupChoice: 'Groupe B',
  },
  {
    updatedAt: '2026-09-22T12:00:00Z',
    id: 'res-4',
    pollId: 'poll-123',
    memberId: 'm4',
    memberName: 'Bernard C',
    dayChoice: 'absent',
    groupChoice: 'Autre',
  },
];

const mockMembers: Member[] = [
  { id: 'm1', name: 'Nicolas Bruyère', email: 'nicolas@blanmont.be' } as any,
  { id: 'm2', name: 'Laurent Cycliste', email: 'laurent@blanmont.be' } as any,
];

describe('WeekendPollView Component (app/features/sondage/components/WeekendPollView.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      user: null,
      isAuthenticated: false,
    };
  });

  it('renders empty state when no poll is active', () => {
    render(<WeekendPollView poll={null} responses={[]} members={[]} />);

    expect(screen.getByText(/Aucun sondage actif pour le moment/)).toBeDefined();
    expect(screen.getByText('Consulter le calendrier des sorties')).toBeDefined();
  });

  it('renders slot tally and participants when poll is active', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const { container } = render(
      <WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />
    );

    // The tally is the cartouche legend. Legacy dayChoice answers are read as slots:
    // samedi + les-deux → 2 on Saturday morning, dimanche + les-deux → 2 on Sunday.
    const legend = container.querySelector('header dl') as HTMLElement;
    for (const label of ['Samedi matin', 'Samedi après-midi', 'Dimanche matin', 'Absents']) {
      expect(within(legend).getByText(label)).toBeDefined();
    }
    expect(within(legend).getAllByText('2 membres').length).toBe(2);
    expect(within(legend).getByText('0 membre')).toBeDefined();
    expect(within(legend).getByText('1 membre')).toBeDefined();

    // Group breakdown sits in the cartouche legend column, under the slot tally.
    const breakdown = container.querySelector('header section[aria-labelledby="sondage-groupes"]');
    expect(breakdown?.textContent).toContain('Membres par groupe de niveau');
    // One line per group: the count is a bare figure, its unit is read by screen readers.
    const gr1 = within(breakdown as HTMLElement)
      .getByText('A')
      .closest('li') as HTMLElement;
    expect(gr1.textContent).toContain('1 membre');
    expect(within(breakdown as HTMLElement).queryByRole('link')).toBeNull();
    expect(screen.getByText(/Liste des participants/i)).toBeDefined();
    expect(screen.getByText('Nicolas Bruyère')).toBeDefined();
    // Participant cards use the short slot text and no longer repeat the group (the list is grouped).
    expect(screen.getByText('Sam. matin + Dim. matin')).toBeDefined();
    expect(screen.queryByText('Samedi matin + Dimanche matin')).toBeNull();
  });

  it('makes the scrollable participant list reachable by keyboard (#350)', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    const list = screen.getByRole('list', { name: 'Liste des participants' });
    expect(list.getAttribute('tabindex')).toBe('0');
    expect(list.className).toContain('overflow-y-auto');
  });

  it('prints the group breakdown and its GPX links before the participants on phones', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const { container } = render(
      <WeekendPollView
        poll={mockPoll}
        responses={mockResponses}
        members={mockMembers}
        traces={[
          {
            eventId: 'evt-sat',
            index: 0,
            label: 'GR1',
            isoDate: '2026-09-26',
            url: 'https://example.org/gr1.gpx',
          },
        ]}
      />
    );

    // Phones follow the source order (one column): the GPX link must come before the list.
    const gpx = screen.getAllByRole('link', { name: /Télécharger le GPX/ })[0];
    const list = screen.getByRole('list', { name: 'Liste des participants' });
    expect(gpx.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // From lg the list goes back under the vote, in the main column of the cartouche.
    const footer = container.querySelector('header [data-slot="sheet-main-footer"]');
    expect(footer).toContainElement(list);
    expect(footer?.className).toContain('lg:col-start-1');
  });

  it('hides the participants (names, photos) from a guest but keeps the counts', () => {
    const { container } = render(
      <WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />
    );

    expect(screen.queryByRole('heading', { name: /Liste des participants/i })).toBeNull();
    expect(screen.queryByText('Nicolas Bruyère')).toBeNull();
    expect(screen.queryByLabelText(/Filtrer par créneau/i)).toBeNull();
    expect(screen.getByText(/réservée aux membres connectés/)).toBeDefined();
    expect(container.querySelector('header dl')?.textContent).toContain('2 membres');
  });

  it('prints the weekend trace in the legend column, under the group breakdown (#244)', () => {
    const { container } = render(
      <WeekendPollView
        poll={mockPoll}
        responses={mockResponses}
        members={mockMembers}
        traces={[
          {
            index: 0,
            label: '',
            eventId: 'evt-thyle',
            isoDate: '2026-09-26',
            url: 'https://connect.garmin.com/app/course/532374522',
            route: {
              name: 'Boucle de la Thyle',
              distanceKm: 72.4,
              elevationM: 610,
              polyline: 'abc',
            },
          },
        ]}
      />
    );

    const traces = container.querySelector(
      'header section[aria-labelledby="sondage-traces"]'
    ) as HTMLElement;
    expect(traces).not.toBeNull();
    // Same legend column as the group breakdown, printed after it.
    const breakdown = container.querySelector('header section[aria-labelledby="sondage-groupes"]')!;
    expect(
      breakdown.compareDocumentPosition(traces) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(within(traces).getByText('Boucle de la Thyle')).toBeDefined();
    expect(within(traces).getByTestId('trace-map')).toBeDefined();
    // Same GPX download as the home page (#259).
    expect(
      within(traces)
        .getByRole('link', { name: /Télécharger le GPX/ })
        .getAttribute('href')
    ).toBe('/api/trace/evt-thyle');
  });

  it('puts the GPX link at the end of the row of the group the trace is labelled for', () => {
    const { container } = render(
      <GroupLabelsProvider
        initialSettings={{
          groups: [
            { code: 'A', label: 'GR1', aliases: ['A-'] },
            { code: 'B', label: 'GR2' },
            { code: 'BC', label: 'GR3' },
            { code: 'C', label: 'GR4' },
            { code: 'VTT', label: 'VTT' },
          ],
        }}
      >
        <WeekendPollView
          poll={mockPoll}
          responses={mockResponses}
          members={mockMembers}
          traces={[
            {
              eventId: 'evt-sat',
              index: 0,
              label: 'GR1 · 110 km',
              isoDate: '2026-09-26',
              url: 'https://example.org/gr1.gpx',
              route: { name: 'Boucle GR1', distanceKm: 110, elevationM: 900, polyline: 'abc' },
            },
            {
              eventId: 'evt-sat',
              index: 1,
              label: 'Parcours libre',
              isoDate: '2026-09-26',
              url: 'https://example.org/libre.gpx',
            },
          ]}
        />
      </GroupLabelsProvider>
    );

    const breakdown = container.querySelector(
      'header section[aria-labelledby="sondage-groupes"]'
    ) as HTMLElement;
    const row = within(breakdown).getByText('GR1').closest('li') as HTMLElement;
    const link = within(row).getByRole('link', { name: 'Télécharger le GPX · GR1' });
    expect(link).toHaveTextContent('GPX');
    expect(link.getAttribute('href')).toBe('/api/trace/evt-sat');
    // GR2+ rides GR1's route, so its row links the same trace; the other groups have none.
    expect(within(breakdown).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual([
      'Télécharger le GPX · GR1',
      'Télécharger le GPX · GR2+',
    ]);

    // The map keeps its caption but loses the button; the unmatched trace keeps its own.
    const traces = container.querySelector(
      'header section[aria-labelledby="sondage-traces"]'
    ) as HTMLElement;
    expect(within(traces).getAllByRole('figure')).toHaveLength(2);
    const downloads = within(traces).getAllByRole('link');
    expect(downloads).toHaveLength(1);
    expect(downloads[0].getAttribute('href')).toBe('/api/trace/evt-sat?t=1');
  });

  it('gives GR2+ the GR1 trace (same route) and GR2− the GR2 trace when they have none of their own', () => {
    const { container } = render(
      <GroupLabelsProvider
        initialSettings={{
          groups: [
            { code: 'A', label: 'GR1', aliases: ['A-'] },
            { code: 'B', label: 'GR2' },
            { code: 'BC', label: 'GR3' },
            { code: 'C', label: 'GR4' },
            { code: 'VTT', label: 'VTT' },
          ],
        }}
      >
        <WeekendPollView
          poll={mockPoll}
          responses={mockResponses}
          members={mockMembers}
          traces={[
            { eventId: 'evt-sat', index: 0, label: 'GR1', isoDate: '2026-09-26', url: 'https://example.org/gr1.gpx' },
            { eventId: 'evt-sat', index: 1, label: 'GR2', isoDate: '2026-09-26', url: 'https://example.org/gr2.gpx' },
          ]}
        />
      </GroupLabelsProvider>
    );

    const breakdown = container.querySelector(
      'header section[aria-labelledby="sondage-groupes"]'
    ) as HTMLElement;
    const hrefOf = (group: string): string | null =>
      within(within(breakdown).getByText(group).closest('li') as HTMLElement)
        .getByRole('link', { name: `Télécharger le GPX · ${group}` })
        .getAttribute('href');
    expect(hrefOf('GR1')).toBe('/api/trace/evt-sat');
    expect(hrefOf('GR2+')).toBe('/api/trace/evt-sat');
    expect(hrefOf('GR2−')).toBe('/api/trace/evt-sat?t=1');
    // GR1, GR2 (older answers without variant), GR2+ and GR2−; GR3, GR4 and VTT have no trace.
    expect(within(breakdown).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual([
      'Télécharger le GPX · GR1',
      'Télécharger le GPX · GR2',
      'Télécharger le GPX · GR2+',
      'Télécharger le GPX · GR2−',
    ]);
  });

  it('prints no trace block when the calendar has no trace for the weekend', () => {
    const { container } = render(
      <WeekendPollView
        poll={mockPoll}
        responses={mockResponses}
        members={mockMembers}
        traces={[]}
      />
    );
    expect(container.querySelector('section[aria-labelledby="sondage-traces"]')).toBeNull();
  });

  it('renders login required prompt for unauthenticated users', () => {
    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    // The sheet header carries the poll even before login.
    expect(screen.getByRole('heading', { level: 1, name: 'Votre week-end à vélo' })).toBeDefined();
    expect(screen.getByText(mockPoll.title)).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Se connecter pour répondre' }).getAttribute('href')
    ).toBe('/login?redirect=/sondage');
    expect(screen.queryAllByRole('checkbox').length).toBe(0);
  });

  it('shows the quick vote card with slots, groups and no submit button', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };

    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Votre week-end à vélo' })).toBeDefined();
    for (const name of [
      'Samedi matin',
      'Samedi après-midi',
      'Dimanche matin',
      'Absent ce week-end',
    ]) {
      expect(screen.getByRole('checkbox', { name: new RegExp(name) })).toBeDefined();
    }
    expect(screen.getAllByRole('radio').length).toBe(7);
    expect(screen.queryByRole('button', { name: /Confirmer/i })).toBeNull();
  });

  it('names GR2+ / GR2− after the admin group names', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };

    render(
      <GroupLabelsProvider
        initialSettings={{
          groups: [
            { code: 'A', label: 'GR1', aliases: ['A-'] },
            { code: 'B', label: 'GR2' },
            { code: 'BC', label: 'GR3' },
            { code: 'C', label: 'GR4' },
            { code: 'VTT', label: 'VTT' },
            { code: 'Gravel', label: 'Gravel' },
          ],
        }}
      >
        <WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />
      </GroupLabelsProvider>
    );

    const titles = screen
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.querySelector('span span')?.textContent);
    expect(titles).toEqual(['GR1 · 1 membre', 'GR2+', 'GR2−', 'GR3', 'GR4', 'VTT', 'Gravel']);
    expect(screen.getByText('25–28 km/h · même parcours que GR1')).toBeDefined();
  });

  it('auto-saves once a slot and a group are picked', async () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    window.localStorage.clear();

    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Samedi matin/ }));
    expect(submitWeekendPollResponseAction).not.toHaveBeenCalled();
    expect(screen.getByText('Choisissez votre groupe pour enregistrer.')).toBeDefined();

    fireEvent.click(screen.getByRole('radio', { name: /parcours plus court/ }));
    await waitFor(() =>
      expect(submitWeekendPollResponseAction).toHaveBeenCalledWith(
        expect.objectContaining({
          slots: ['samedi-matin'],
          groupChoice: 'Groupe B',
          groupVariant: 'moins',
        })
      )
    );
    expect(window.localStorage.getItem('blanmont:sondage-group')).toBe('B-');
  });

  it('prefills an existing answer and withdraws it when every slot is unticked', async () => {
    mockAuthState = {
      user: { id: 'm1', name: 'Nicolas Bruyère', avatarUrl: '' },
      isAuthenticated: true,
    };

    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    const saturday = screen.getByRole('checkbox', { name: /Samedi matin/ }) as HTMLInputElement;
    expect(saturday.checked).toBe(true);
    const status = screen.getByText('Samedi matin enregistré · modifiable à tout moment');
    expect(status).toBeDefined();
    // #468: the confirmation sits right under the question, above the slot cards.
    expect(status.compareDocumentPosition(saturday) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(saturday);
    await waitFor(() =>
      expect(deleteWeekendPollResponseAction).toHaveBeenCalledWith('poll-123', 'm1')
    );
  });

  it('groups participants per cycling group, then riders without group, then absents', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const responses: PollResponse[] = [
      { id: 'r1', pollId: 'poll-123', memberId: 'm1', memberName: 'Zoe', slots: ['dimanche-matin'], groupChoice: 'Groupe B', groupVariant: 'plus' },
      { id: 'r2', pollId: 'poll-123', memberId: 'm2', memberName: 'Ben', slots: ['dimanche-matin'], groupChoice: 'Groupe B', groupVariant: 'moins' },
      { id: 'r3', pollId: 'poll-123', memberId: 'm3', memberName: 'Cleo', slots: ['dimanche-matin'], groupChoice: 'Groupe A' },
      { id: 'r4', pollId: 'poll-123', memberId: 'm4', memberName: 'Dan', slots: ['dimanche-matin'] },
      { id: 'r5', pollId: 'poll-123', memberId: 'm5', memberName: 'Eve', slots: [], groupChoice: 'Groupe A' },
    ] as PollResponse[];
    render(<WeekendPollView poll={mockPoll} responses={responses} members={mockMembers} />);

    const list = screen.getByRole('list', { name: 'Liste des participants' });
    expect(within(list).getAllByRole('heading').map((h) => h.textContent)).toEqual([
      'Groupe A (1)',
      'Groupe B (2)',
      'Sans groupe (1)',
      'Absents (1)',
    ]);
    // GR2+ and GR2− share one heading; members are sorted by name; cards no longer repeat the group (#482).
    const groupB = screen.getByRole('list', { name: 'Groupe B (2)' });
    expect(within(groupB).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Ben'),
      expect.stringContaining('Zoe'),
    ]);
    expect(within(groupB).queryByText(/B−/)).toBeNull();
  });

  it('expands a participant card to the full detail of the member and their weekend', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const responses: PollResponse[] = [
      {
        id: 'r1',
        pollId: 'poll-123',
        memberId: 'm1',
        memberName: 'Nicolas Bruyère',
        slots: ['samedi-apres-midi', 'dimanche-matin'],
        groupChoice: 'Groupe A',
        comment: 'Je prends le gravel dimanche.',
      },
      { id: 'r2', pollId: 'poll-123', memberId: 'm2', memberName: 'Sébastien Dupont', slots: ['samedi-apres-midi'], groupChoice: 'Groupe A' },
    ] as PollResponse[];
    render(<WeekendPollView poll={mockPoll} responses={responses} members={mockMembers} />);

    const toggle = screen.getByRole('button', { name: /Nicolas Bruyère/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Participation ce week-end')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const detail = document.getElementById(toggle.getAttribute('aria-controls') as string) as HTMLElement;
    expect(within(detail).getByText('Participation ce week-end')).toBeDefined();
    // Saturday afternoon and Sunday morning, each with its departure.
    expect(detail.textContent).toContain('Samedi');
    expect(detail.textContent).toContain('après-midi · Départ à 13h00');
    expect(detail.textContent).toContain('Dimanche');
    expect(detail.textContent).toContain('matin · Départ à');
    expect(within(detail).getByText(/Je prends le gravel dimanche\./)).toBeDefined();

    // Another card opens: the first one closes, and the second shows it does not ride on Sunday.
    const other = screen.getByRole('button', { name: /Sébastien Dupont/ });
    fireEvent.click(other);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(other.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(other.getAttribute('aria-controls') as string)?.textContent).toContain('ne roule pas');

    fireEvent.click(other);
    expect(other.getAttribute('aria-expanded')).toBe('false');
  });

  it('filters participants by slot', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);

    pick(screen.getByLabelText(/Filtrer par créneau/i), 'dimanche-matin');

    // Laurent voted dimanche, Alain les-deux (includes Sunday morning)
    expect(screen.getByText('Laurent Cycliste')).toBeDefined();
    expect(screen.getByText('Alain D')).toBeDefined();
    expect(screen.queryByText('Nicolas Bruyère')).toBeNull();
  });

  it('offers no Saturday morning on a winter weekend, in form, legend and filter (#297)', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const winterPoll = { ...mockPoll, weekendIsoDate: '2026-11-28' } as WeekendPoll;
    const { container } = render(
      <WeekendPollView poll={winterPoll} responses={[]} members={mockMembers} />
    );

    expect(screen.queryByRole('checkbox', { name: /Samedi matin/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Samedi après-midi.*Départ à 13h00/ })).toBeDefined();
    const legend = container.querySelector('header dl') as HTMLElement;
    expect(within(legend).queryByText('Samedi matin')).toBeNull();
    expect(within(legend).getByText('Départ à 9h00')).toBeDefined();
    const slotFilter = screen.getByLabelText(/Filtrer par créneau/i);
    expect(within(slotFilter).queryByText('Samedi matin')).toBeNull();
  });

  it('keeps the Saturday morning slot on a summer weekend (#297)', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const summerPoll = { ...mockPoll, weekendIsoDate: '2026-07-11' } as WeekendPoll;
    render(<WeekendPollView poll={summerPoll} responses={[]} members={mockMembers} />);
    expect(screen.getByRole('checkbox', { name: /Samedi matin.*Départ à 8h30/ })).toBeDefined();
  });

  it('prints the poll title as the home page does, with no ISO date (#303)', () => {
    const poll = { ...mockPoll, title: 'Sortie du Weekend - 2026-11-28 (Blanmont)' } as WeekendPoll;
    render(<WeekendPollView poll={poll} responses={[]} members={mockMembers} />);
    expect(screen.getByText('Sortie du week-end · 28 novembre (Blanmont)')).toBeDefined();
  });

  it('lists the form groups apart in legend and filter, VTT named alike (#343)', () => {
    mockAuthState = {
      user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' },
      isAuthenticated: true,
    };
    const responses: PollResponse[] = [
      { id: 'r1', pollId: 'poll-123', memberId: 'm1', memberName: 'Ana', slots: ['dimanche-matin'], groupChoice: 'Groupe B', groupVariant: 'plus' },
      { id: 'r2', pollId: 'poll-123', memberId: 'm2', memberName: 'Ben', slots: ['dimanche-matin'], groupChoice: 'Groupe B', groupVariant: 'moins' },
      { id: 'r3', pollId: 'poll-123', memberId: 'm3', memberName: 'Cleo', slots: ['dimanche-matin'], groupChoice: 'Groupe VTT' },
    ] as PollResponse[];
    const { container } = render(
      <WeekendPollView poll={mockPoll} responses={responses} members={mockMembers} />
    );
    const breakdown = container.querySelector(
      'header section[aria-labelledby="sondage-groupes"]'
    ) as HTMLElement;
    const rows = within(breakdown)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    // Default settings do not configure BC, so it prints as stored.
    expect(rows).toEqual(['A0 membre', 'B+1 membre', 'B−1 membre', 'Groupe BC0 membre', 'C0 membre', 'VTT1 membre', 'Gravel0 membre']);

    // The filter lists the same names as the form and isolates a variant.
    const filter = screen.getByLabelText(/Filtrer par groupe/i);
    expect(selectOptions(filter).map((o) => o.label)).toEqual([
      'Tous les groupes', 'A', 'B+', 'B−', 'Groupe BC', 'C', 'VTT', 'Gravel',
    ]);
    pick(filter, 'B-');
    expect(screen.getByText('Ben')).toBeDefined();
    expect(screen.queryByText('Ana')).toBeNull();

    // One heading style for every question.
    const headings = ['Quand roulez-vous ?', 'Avec quel groupe ?'].map((t) => screen.getByText(t));
    expect(headings[0].className).toBe(headings[1].className.replace('shrink-0 ', ''));
  });

  it('shows riders per slot and group as a heat grid above the participants, to guests too', () => {
    render(<WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} />);
    const table = screen.getByRole('table', { name: 'Membres inscrits par créneau et par groupe' });
    // Legacy « les-deux » counts on both days; the absent member nowhere.
    expect(within(table).getByText('Samedi matin, B : 1 membre')).toBeInTheDocument();
    expect(within(table).getByText('Dimanche matin, B : 2 membres')).toBeInTheDocument();
  });
});

describe('WeekendPollView streamed parts (traces maps, Saturday vote)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = { user: { id: 'm99', name: 'Nouveau Membre', avatarUrl: '' }, isAuthenticated: true };
  });

  const link: WeekendTrace = {
    eventId: 'evt-thyle',
    index: 0,
    label: '',
    isoDate: '2026-09-26',
    url: 'https://connect.garmin.com/app/course/532374522',
    drawable: true,
  };

  it('renders the vote at once and the trace map behind a skeleton until its route arrives', async () => {
    let resolve!: (traces: WeekendTrace[]) => void;
    const traceRoutes = new Promise<WeekendTrace[]>((r) => (resolve = r));
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(
        <WeekendPollView
          poll={mockPoll}
          responses={mockResponses}
          members={mockMembers}
          traces={[link]}
          traceRoutes={traceRoutes}
        />
      ));
    });
    // The vote and the breakdown are there; the traces block is busy, its download already usable.
    expect(screen.getByRole('region', { name: /Réponse de Nouveau Membre/ })).toBeDefined();
    const busy = container.querySelector('header [aria-busy="true"]') as HTMLElement;
    expect(busy).not.toBeNull();
    expect(within(busy).getByRole('link', { name: /Télécharger le GPX/ })).toBeDefined();
    expect(screen.queryByTestId('trace-map')).toBeNull();

    await act(async () => {
      resolve([{ ...link, route: { name: 'Boucle de la Thyle', distanceKm: 72.4, elevationM: 610, polyline: 'abc' } }]);
      await traceRoutes;
    });
    expect(container.querySelector('header [aria-busy="true"]')).toBeNull();
    expect(screen.getByText('Boucle de la Thyle')).toBeDefined();
  });

  it('prints the Saturday vote slot the page streams in, with or without a poll', () => {
    const slot = <p>vote du samedi</p>;
    const { unmount } = render(
      <WeekendPollView poll={mockPoll} responses={mockResponses} members={mockMembers} saturdayVote={slot} />
    );
    expect(screen.getByText('vote du samedi')).toBeDefined();
    unmount();
    render(<WeekendPollView poll={null} responses={[]} members={[]} saturdayVote={slot} />);
    expect(screen.getByText('vote du samedi')).toBeDefined();
  });
});
