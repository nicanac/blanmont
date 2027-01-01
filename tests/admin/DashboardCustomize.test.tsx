/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AdminDashboard from '@/app/admin/components/AdminDashboard';
import { defaultDashboardLayout, normalizeDashboardLayout } from '@/app/admin/lib/dashboard-layout';
import { baseDashboardData } from './fixtures/dashboard-data';
import { pick } from '@/tests/utils/select';

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  reset: vi.fn(),
}));

vi.mock('@/app/admin/dashboard-actions', () => ({
  saveDashboardLayoutAction: mocks.save,
  resetDashboardLayoutAction: mocks.reset,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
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

/** The header's quick-action links, in order (the customise toggle and the guide are buttons). */
function headerLinks(): string[] {
  const header = screen.getByRole('heading', { level: 1 }).closest('header') ?? document.body;
  const row = header.querySelector('.action-row') as HTMLElement;
  return within(row)
    .queryAllByRole('link')
    .map((a) => a.textContent ?? '');
}

const sectionOrder = (): string[] =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-dashboard-section]')).map((el) => el.dataset.dashboardSection ?? '');

describe('Customisable Quartier Général', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    mocks.save.mockResolvedValue({ success: true });
    mocks.reset.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('draws the default buttons and sections when nothing is stored', () => {
    render(<AdminDashboard data={baseDashboardData} />);
    expect(headerLinks()).toEqual(['Prochain sondage', 'Nouvelle sortie', 'Ajouter une trace', 'Nouvel article']);
    expect(sectionOrder()).toEqual([
      'onboarding',
      'peloton',
      'upcoming-rides',
      'recent-posts',
      'recent-logs',
      'season',
      'equipment',
      'backoffice-index',
      'geodetic',
    ]);
  });

  it('follows the stored layout: its buttons, its order, without hidden sections', () => {
    const layout = normalizeDashboardLayout({
      quickActions: ['banque', 'members', 'new-post'],
      zones: { top: ['equipment'], main: ['recent-logs', 'peloton'], side: ['season'] },
      hidden: ['geodetic', 'backoffice-index'],
    });
    render(<AdminDashboard data={baseDashboardData} layout={layout} />);

    expect(headerLinks()).toEqual(['Banque CODA', 'Membres', 'Nouvel article']);
    expect(screen.getAllByRole('link', { name: 'Banque CODA' })[0].getAttribute('href')).toBe('/admin/commandes/banque');
    const order = sectionOrder();
    expect(order.slice(0, 1)).toEqual(['equipment']);
    expect(order.indexOf('recent-logs')).toBeLessThan(order.indexOf('peloton'));
    expect(order).not.toContain('geodetic');
    expect(order).not.toContain('backoffice-index');
    expect(screen.queryByText('Index du Back-Office')).toBeNull();
  });

  it('adds, orders and removes header buttons from the customise panel, then saves', async () => {
    render(<AdminDashboard data={baseDashboardData} />);
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }));
    const panel = screen.getByRole('region', { name: 'Personnaliser le Quartier Général' });

    fireEvent.change(within(panel).getByRole('searchbox', { name: 'Chercher un bouton' }), { target: { value: 'banque' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Ajouter Banque CODA' }));
    expect(headerLinks().at(-1)).toBe('Banque CODA');

    fireEvent.click(within(panel).getByRole('button', { name: 'Monter Banque CODA' }));
    expect(headerLinks().slice(-2)).toEqual(['Banque CODA', 'Nouvel article']);

    fireEvent.click(within(panel).getByRole('button', { name: 'Retirer Prochain sondage' }));
    expect(headerLinks()).not.toContain('Prochain sondage');

    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0].quickActions).toEqual(['next-ride', 'next-ride-trace', 'add-trace', 'banque', 'new-post']);
    expect(JSON.parse(localStorage.getItem('cc_admin_dashboard_layout') ?? '{}').quickActions).toContain('banque');
  });

  it('moves a section with its buttons and its column picker, and hides one with its switch', async () => {
    render(<AdminDashboard data={baseDashboardData} />);
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }));

    fireEvent.click(screen.getByRole('button', { name: 'Monter la section Prochaines sorties' }));
    expect(sectionOrder().indexOf('upcoming-rides')).toBeLessThan(sectionOrder().indexOf('peloton'));

    pick(screen.getByLabelText('Emplacement de la section Équipements & Banque'), 'top');
    expect(sectionOrder().indexOf('equipment')).toBeLessThan(sectionOrder().indexOf('upcoming-rides'));

    fireEvent.click(screen.getByRole('switch', { name: 'Afficher la section Repère géodésique' }));
    expect(screen.getByRole('switch', { name: 'Afficher la section Repère géodésique' }).getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getAllByRole('button', { name: 'Terminer' })[0]);
    expect(sectionOrder()).not.toContain('geodetic');

    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    const saved = mocks.save.mock.calls.at(-1)![0];
    expect(saved.zones.top).toEqual(['onboarding', 'priority', 'blocked-access', 'mail-health', 'equipment']);
    expect(saved.zones.main[0]).toBe('upcoming-rides');
    expect(saved.hidden).toEqual(['geodetic']);
  });

  it('clears the stored layout when it is back to the default', async () => {
    const custom = { ...defaultDashboardLayout(), hidden: ['geodetic' as const] };
    render(<AdminDashboard data={baseDashboardData} layout={custom} />);
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Afficher la section Repère géodésique' }));

    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(mocks.reset).toHaveBeenCalledTimes(1);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('reorders a section by dragging its handle, with a drop marker', async () => {
    render(<AdminDashboard data={baseDashboardData} />);
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }));

    // jsdom has no layout: give each main-column section a rect from its order.
    const frames = Array.from(document.querySelectorAll<HTMLElement>('[data-dashboard-section]'));
    frames.forEach((el) => {
      const zone = el.parentElement as HTMLElement;
      const index = Array.from(zone.querySelectorAll(':scope > [data-reorder-id]')).indexOf(el);
      const column = ['top', 'main', 'side'].findIndex((z) => zone.getAttribute('aria-label')?.toLowerCase().includes(z === 'top' ? 'haut' : z === 'main' ? 'principale' : 'latérale'));
      el.getBoundingClientRect = () => ({ top: index * 100, bottom: index * 100 + 90, left: column * 400, right: column * 400 + 380, width: 380, height: 90, x: column * 400, y: index * 100, toJSON: () => ({}) });
      zone.getBoundingClientRect = () => ({ top: 0, bottom: 1000, left: column * 400, right: column * 400 + 380, width: 380, height: 1000, x: column * 400, y: 0, toJSON: () => ({}) });
    });

    const handle = screen.getByRole('button', { name: "Glisser la section Journal d'activité" });
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 410, clientY: 345 });
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 410, clientY: 20 });
    expect(document.querySelector('[aria-label="Colonne principale"] > [aria-hidden="true"].bg-brand')).not.toBeNull();
    fireEvent.pointerUp(document, { pointerId: 1, clientX: 410, clientY: 20 });

    expect(sectionOrder().indexOf('recent-logs')).toBeLessThan(sectionOrder().indexOf('peloton'));
  });
});
