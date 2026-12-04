/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminDashboardPage from '@/app/admin/page';
import AdminDashboardV2Redirect from '@/app/admin/v2/page';
import type { AdminDashboardData } from '@/app/admin/lib/dashboard-data';

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  isSessionAdmin: vi.fn(),
  load: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/app/lib/auth/session', () => ({
  getSessionUser: mocks.getSessionUser,
  isSessionAdmin: mocks.isSessionAdmin,
}));

vi.mock('@/app/lib/auth/admin-access', () => ({
  allowedAdminSections: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/app/admin/lib/dashboard-data', () => ({
  formatDashboardDate: (d: string) => d,
  loadAdminDashboardData: mocks.load,
}));

vi.mock('@/app/admin/components/AdminOnboardingChecklist', () => ({
  default: () => <div data-testid="onboarding-checklist" />,
}));

vi.mock('@/app/admin/components/PelotonBriefingAction', () => ({
  default: () => <button type="button">Copier Briefing</button>,
}));

vi.mock('@/app/admin/components/DashboardTutorialButton', () => ({
  default: () => <button type="button">Guide du QG</button>,
}));

vi.mock('@/app/components/shared/GroupName', () => ({
  default: ({ code }: { code: string }) => <span>{code}</span>,
}));

const baseData: AdminDashboardData = {
  todayIso: '2026-12-01',
  saturdayDeparture: '09:00',
  sundayDeparture: '09:00',
  totalMembers: 42,
  totalBlogPosts: 3,
  activePoll: {
    id: 'poll-next-1',
    title: 'Sortie du Weekend - 2026-12-05',
    weekendIsoDate: '2026-12-05',
    status: 'active',
    createdAt: '2026-11-30T10:00:00Z',
  },
  nextAvailablePoll: {
    id: 'poll-next-1',
    title: 'Sortie du Weekend - 2026-12-05',
    weekendIsoDate: '2026-12-05',
    status: 'active',
    createdAt: '2026-11-30T10:00:00Z',
  },
  nextPollHref: '/admin/sondages/poll-next-1',
  activeAttendees: 6,
  upcomingEvents: 2,
  hasUpcomingEvents: true,
  upcomingEventsCount: 2,
  nextRide: null,
  nextRideTraces: [],
  groupSettings: {} as AdminDashboardData['groupSettings'],
  groupCounts: {
    'Groupe A': 2,
    'Groupe B': 3,
    'Groupe BC': 0,
    'Groupe C': 1,
    'Groupe VTT': 0,
  },
  otherGroupCount: 0,
  dayCounts: { samedi: 5, dimanche: 1 },
  pendingTrials: [],
  pendingTrialsCount: 0,
  unreadContacts: [],
  unreadContactsCount: 0,
  recentPosts: [],
  briefingGroups: [],
  pendingOrdersCount: 3,
  paidOrdersCount: 2,
  unmatchedBankCount: 1,
  openCampaign: null,
  traceCount: 18,
  upcomingRides: [],
  openReportsCount: 1,
  albumCount: 4,
  photoTotal: 120,
  currentYear: 2026,
  seasonEventsCount: 32,
  possibleCarres: 24,
  recentLogs: [],
  actionableCount: 5,
  todoLedger: [],
  nextRideRoute: null,
};

describe('Admin dashboard (Quartier Général) & Prochain sondage button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue({ id: 'admin-1', isAdmin: true });
    mocks.isSessionAdmin.mockReturnValue(true);
    mocks.load.mockResolvedValue(baseData);
  });

  it('renders the Quartier Général for an admin, with no version switch left', async () => {
    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quartier Général');
    expect(screen.getByText('Membres').nextElementSibling?.textContent).toBe('42');
    expect(screen.queryByText('V2 · Carte IGN')).toBeNull();
    expect(screen.queryByRole('link', { name: /Changer de version/i })).toBeNull();
    expect(screen.getByText(/Équipements & Banque/i)).toBeTruthy();
    expect(screen.getByText(/Journal d'activité récent/i)).toBeTruthy();
    const pollLinks = screen.getAllByRole('link', { name: /Prochain sondage/i });
    expect(pollLinks[0].getAttribute('href')).toBe('/admin/sondages/poll-next-1');
  });

  it('puts the Carré Vert block above the equipment catalogue block (#464)', async () => {
    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));

    const season = screen.getByRole('heading', { name: /Carré Vert/i });
    const equipment = screen.getByRole('heading', { name: /Équipements & Banque/i });
    expect(season.compareDocumentPosition(equipment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('falls back to /admin/sondages when no upcoming poll is available', async () => {
    mocks.load.mockResolvedValue({
      ...baseData,
      activePoll: null,
      nextAvailablePoll: null,
      nextPollHref: '/admin/sondages',
    });

    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    for (const link of screen.getAllByRole('link', { name: /Prochain sondage/i })) {
      expect(link.getAttribute('href')).toBe('/admin/sondages');
    }
  });

  it('points the quick actions at the direct next event (#458)', async () => {
    const nextRide = {
      id: 'event_next',
      isoDate: '2026-12-05',
      location: 'Blanmont',
      distances: '80 km',
      departure: '09h00',
      address: '',
      remarks: '',
      alternative: '',
      group: '',
    };
    mocks.load.mockResolvedValue({ ...baseData, nextRide });

    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('link', { name: 'Prochaine sortie' }).getAttribute('href')).toBe('/admin/events/event_next/edit');
    expect(screen.getByRole('link', { name: /Trace pour la prochaine sortie/ }).getAttribute('href')).toBe('/admin/events/event_next/edit');
    expect(screen.queryByRole('link', { name: 'Nouvelle sortie' })).toBeNull();
  });

  it('keeps "Nouvelle sortie" when no event is planned', async () => {
    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('link', { name: 'Nouvelle sortie' }).getAttribute('href')).toBe('/admin/events/new');
    expect(screen.queryByRole('link', { name: /prochaine sortie/i })).toBeNull();
  });

  it('lists what waits as a ledger, oldest first, with its age and its page (visual audit #9)', async () => {
    mocks.load.mockResolvedValue({
      ...baseData,
      todoLedger: [
        {
          key: 'bank',
          count: 2,
          label: 'virements CODA non rapprochés',
          href: '/admin/commandes/banque',
          action: 'Rapprocher en banque',
          ageDays: 12,
          ageLabel: '12 j',
          late: true,
        },
        {
          key: 'contacts',
          count: 1,
          label: 'nouveau message de contact à traiter',
          href: '/admin/contacts',
          action: 'Ouvrir les messages',
          ageDays: 1,
          ageLabel: 'hier',
          late: false,
        },
      ],
    });

    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));

    const ledger = screen.getByRole('table', { name: /À traiter/ });
    const rows = ledger.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('virements CODA non rapprochés');
    expect(rows[0].textContent).toContain('plus ancien : 12 j');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/admin/commandes/banque');
    // The legend of the sheet gives the age of the oldest item beside the count.
    expect(screen.getByText('plus ancien 12 j')).toBeTruthy();
  });

  it('shows no ledger when nothing waits', async () => {
    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));
    expect(screen.queryByRole('table', { name: /À traiter/ })).toBeNull();
  });

  it('prints the next ride’s route plate with its facts', async () => {
    mocks.load.mockResolvedValue({
      ...baseData,
      nextRide: { id: 'e1', isoDate: '2026-12-05', location: 'Blanmont', distances: '', departure: '09h00', address: '', remarks: '', alternative: '', group: '' },
      nextRideRoute: {
        name: 'Boucle de la Thyle',
        distanceKm: 82.4,
        elevationM: 640,
        polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
        profile: [
          [0, 120],
          [40, 160],
          [82, 118],
        ],
      },
    });

    render(await AdminDashboardPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('img', { name: 'Tracé « Boucle de la Thyle », 82 km · 640 m D+' })).toBeTruthy();
    expect(screen.getByText('Parcours · 2026-12-05')).toBeTruthy();
  });

  it('gives a delegated role its own dashboard without loading the club-wide figures', async () => {
    mocks.isSessionAdmin.mockReturnValue(false);

    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tableau de bord');
    expect(mocks.load).not.toHaveBeenCalled();
  });

  it('sends the old /admin/v2 link to /admin', () => {
    expect(() => AdminDashboardV2Redirect()).toThrow('NEXT_REDIRECT:/admin');
    expect(mocks.redirect).toHaveBeenCalledWith('/admin');
  });
});
