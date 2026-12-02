/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminDashboardPage from '@/app/admin/page';
import AdminDashboardV2Page from '@/app/admin/v2/page';
import type { AdminDashboardV1Data, AdminDashboardV2Data } from '@/app/admin/lib/dashboard-data';

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  isSessionAdmin: vi.fn(),
  getAdminDashboardSettings: vi.fn(),
  loadV1: vi.fn(),
  loadV2: vi.fn(),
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

vi.mock('@/app/lib/firebase/dashboard-settings', () => ({
  getAdminDashboardSettings: mocks.getAdminDashboardSettings,
}));

vi.mock('@/app/admin/lib/dashboard-data', () => ({
  formatDashboardDate: (d: string) => d,
  loadAdminDashboardV1Data: mocks.loadV1,
  loadAdminDashboardV2Data: mocks.loadV2,
}));

vi.mock('@/app/components/carte/SheetHeader', () => ({
  SheetHeader: ({
    title,
    actions,
    legendFooter,
  }: {
    title: React.ReactNode;
    actions?: React.ReactNode;
    legendFooter?: React.ReactNode;
  }) => (
    <header>
      <h1>{title}</h1>
      <div>{actions}</div>
      <div>{legendFooter}</div>
    </header>
  ),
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

const baseV1Data: AdminDashboardV1Data = {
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
  groupSettings: {} as AdminDashboardV1Data['groupSettings'],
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
};

const baseV2Data: AdminDashboardV2Data = {
  ...baseV1Data,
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
};

describe('Admin dashboard version routing & Prochain sondage button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSessionUser.mockResolvedValue({ id: 'admin-1', isAdmin: true });
    mocks.isSessionAdmin.mockReturnValue(true);
    mocks.loadV1.mockResolvedValue(baseV1Data);
    mocks.loadV2.mockResolvedValue(baseV2Data);
  });

  it('renders V1 on /admin with Prochain Sondage linking to the next available poll', async () => {
    mocks.getAdminDashboardSettings.mockResolvedValue({ version: 'v1', updatedAt: '' });

    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Tableau de bord');
    const nextPollLinks = screen.getAllByRole('link', { name: /Prochain Sondage/i });
    expect(nextPollLinks[0].getAttribute('href')).toBe('/admin/sondages/poll-next-1');
    expect(screen.queryByRole('link', { name: /Nouveau Sondage/i })).toBeNull();
  });

  it('falls back to /admin/sondages when no upcoming poll is available', async () => {
    mocks.getAdminDashboardSettings.mockResolvedValue({ version: 'v1', updatedAt: '' });
    mocks.loadV1.mockResolvedValue({
      ...baseV1Data,
      activePoll: null,
      nextAvailablePoll: null,
      nextPollHref: '/admin/sondages',
    });

    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    expect(screen.getByRole('link', { name: /Prochain Sondage/i }).getAttribute('href')).toBe(
      '/admin/sondages'
    );
  });

  it('renders V2 on /admin when switched to v2', async () => {
    mocks.getAdminDashboardSettings.mockResolvedValue({ version: 'v2', updatedAt: '' });

    const el = await AdminDashboardPage({ searchParams: Promise.resolve({}) });
    render(el);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quartier Général');
    expect(screen.getByText('V2 · Carte IGN')).toBeTruthy();
    expect(screen.getByText('Membres').nextElementSibling?.textContent).toBe('42');
    expect(screen.getByRole('link', { name: /Changer de version/i }).getAttribute('href')).toBe(
      '/admin/settings#settings-dashboard-section'
    );
    expect(screen.getByText(/Équipements & Banque/i)).toBeTruthy();
    expect(screen.getByText(/Journal d'activité récent/i)).toBeTruthy();
    const pollLinks = screen.getAllByRole('link', { name: /Prochain sondage/i });
    expect(pollLinks[0].getAttribute('href')).toBe('/admin/sondages/poll-next-1');
  });

  it('gates /admin/v2 by redirecting to /admin when version is v1', async () => {
    mocks.getAdminDashboardSettings.mockResolvedValue({ version: 'v1', updatedAt: '' });

    await expect(AdminDashboardV2Page()).rejects.toThrow('NEXT_REDIRECT:/admin');
    expect(mocks.redirect).toHaveBeenCalledWith('/admin');
  });

  it('renders /admin/v2 when version is v2 and user is admin', async () => {
    mocks.getAdminDashboardSettings.mockResolvedValue({ version: 'v2', updatedAt: '' });

    const el = await AdminDashboardV2Page();
    render(el);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quartier Général');
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
