import { describe, it, expect } from 'vitest';
import {
  DASHBOARD_SECTION_IDS,
  DEFAULT_QUICK_ACTIONS,
  MAX_QUICK_ACTIONS,
  QUICK_ACTION_IDS,
  addQuickAction,
  canStepSection,
  defaultDashboardLayout,
  layoutsEqual,
  moveQuickAction,
  moveSection,
  normalizeDashboardLayout,
  removeQuickAction,
  setSectionHidden,
  stepSection,
  zoneOfSection,
} from '@/app/admin/lib/dashboard-layout';
import { QUICK_ACTIONS, quickActionDefinition } from '@/app/admin/lib/dashboard-actions-catalog';

describe('dashboard layout model', () => {
  it('starts from the historical dashboard: buttons, then top band, main and side columns', () => {
    const layout = defaultDashboardLayout();
    expect(layout.quickActions).toEqual(['next-poll', 'next-ride', 'next-ride-trace', 'add-trace', 'new-post']);
    expect(layout.zones).toEqual({
      top: ['onboarding', 'priority', 'blocked-access', 'mail-health'],
      main: ['peloton', 'upcoming-rides', 'recent-posts', 'recent-logs'],
      side: ['season', 'equipment', 'backoffice-index', 'geodetic'],
    });
    expect(layout.hidden).toEqual([]);
  });

  it('turns null or garbage into the default layout', () => {
    expect(normalizeDashboardLayout(null)).toEqual(defaultDashboardLayout());
    expect(normalizeDashboardLayout('nope')).toEqual(defaultDashboardLayout());
    expect(normalizeDashboardLayout({})).toEqual(defaultDashboardLayout());
  });

  it('drops unknown and repeated ids and puts back sections the stored layout does not know', () => {
    const layout = normalizeDashboardLayout({
      quickActions: ['banque', 'banque', 'hack', 'new-post'],
      zones: { top: [], main: ['geodetic', 'peloton', 'peloton', 'evil'], side: ['season'] },
      hidden: ['season', 'nope', 'season'],
    });
    expect(layout.quickActions).toEqual(['banque', 'new-post']);
    expect(layout.zones.main.slice(0, 2)).toEqual(['geodetic', 'peloton']);
    expect(layout.zones.side[0]).toBe('season');
    // Every section is placed exactly once.
    const placed = [...layout.zones.top, ...layout.zones.main, ...layout.zones.side];
    expect([...placed].sort()).toEqual([...DASHBOARD_SECTION_IDS].sort());
    expect(layout.zones.top).toEqual(['onboarding', 'priority', 'blocked-access', 'mail-health']);
    expect(layout.hidden).toEqual(['season']);
  });

  it('turns the retired « Importer un parcours » button into « Ajouter une trace » (folded 2026-12-20)', () => {
    expect(QUICK_ACTION_IDS).not.toContain('import-trace');
    expect(normalizeDashboardLayout({ quickActions: ['banque', 'import-trace', 'new-post'] }).quickActions).toEqual([
      'banque',
      'add-trace',
      'new-post',
    ]);
    // Already on the bar: no second « Ajouter une trace ».
    expect(normalizeDashboardLayout({ quickActions: ['add-trace', 'import-trace'] }).quickActions).toEqual(['add-trace']);
  });

  it('keeps an emptied button bar empty, and reads RTDB arrays stored as objects', () => {
    expect(normalizeDashboardLayout({ quickActions: [] }).quickActions).toEqual([]);
    expect(normalizeDashboardLayout({ quickActions: { 1: 'banque', 0: 'members' } }).quickActions).toEqual(['members', 'banque']);
  });

  it('caps the button bar', () => {
    const layout = normalizeDashboardLayout({ quickActions: QUICK_ACTION_IDS });
    expect(layout.quickActions).toHaveLength(MAX_QUICK_ACTIONS);
  });

  it('moves a section inside its zone and across zones', () => {
    const start = defaultDashboardLayout();
    const inZone = moveSection(start, 'recent-logs', 'main', 0);
    expect(inZone.zones.main).toEqual(['recent-logs', 'peloton', 'upcoming-rides', 'recent-posts']);
    const across = moveSection(start, 'equipment', 'main', 1);
    expect(across.zones.main).toEqual(['peloton', 'equipment', 'upcoming-rides', 'recent-posts', 'recent-logs']);
    expect(across.zones.side).not.toContain('equipment');
    expect(zoneOfSection(across, 'equipment')).toBe('main');
    // The original is untouched.
    expect(start.zones.side).toContain('equipment');
  });

  it('steps a section one place, crossing into the next zone at an edge', () => {
    const start = defaultDashboardLayout();
    expect(stepSection(start, 'upcoming-rides', -1).zones.main[0]).toBe('upcoming-rides');
    const down = stepSection(start, 'recent-logs', 1);
    expect(down.zones.side[0]).toBe('recent-logs');
    const up = stepSection(start, 'peloton', -1);
    expect(up.zones.top.at(-1)).toBe('peloton');
    expect(canStepSection(start, 'onboarding', -1)).toBe(false);
    expect(canStepSection(start, 'geodetic', 1)).toBe(false);
    expect(canStepSection(start, 'geodetic', -1)).toBe(true);
  });

  it('hides and shows a section', () => {
    const hidden = setSectionHidden(defaultDashboardLayout(), 'geodetic', true);
    expect(hidden.hidden).toEqual(['geodetic']);
    expect(setSectionHidden(hidden, 'geodetic', false).hidden).toEqual([]);
  });

  it('adds, orders and removes buttons', () => {
    let layout = defaultDashboardLayout();
    layout = addQuickAction(layout, 'banque');
    expect(layout.quickActions.at(-1)).toBe('banque');
    expect(addQuickAction(layout, 'banque')).toBe(layout);
    layout = moveQuickAction(layout, 'banque', 0);
    expect(layout.quickActions[0]).toBe('banque');
    layout = removeQuickAction(layout, 'next-poll');
    expect(layout.quickActions).not.toContain('next-poll');
    expect(layoutsEqual(defaultDashboardLayout(), defaultDashboardLayout())).toBe(true);
  });

  it('refuses a button past the cap', () => {
    let layout = normalizeDashboardLayout({ quickActions: [] });
    for (const id of QUICK_ACTION_IDS) layout = addQuickAction(layout, id);
    expect(layout.quickActions).toHaveLength(MAX_QUICK_ACTIONS);
  });
});

describe('quick actions catalog', () => {
  it('describes every button id once, with an admin or public link', () => {
    expect(QUICK_ACTIONS.map((a) => a.id).sort()).toEqual([...QUICK_ACTION_IDS].sort());
    const ctx = { nextPollHref: '/admin/sondages', nextRideEditHref: '/admin/events/e1/edit' };
    for (const action of QUICK_ACTIONS) {
      const resolved = action.resolve(ctx);
      expect(resolved, action.id).not.toBeNull();
      expect(resolved!.href === '/' || resolved!.href.startsWith('/admin')).toBe(true);
    }
    for (const id of DEFAULT_QUICK_ACTIONS) expect(quickActionDefinition(id)).toBeDefined();
  });

  it('points the context buttons at the next ride, and hides the trace button without one', () => {
    const none = { nextPollHref: '/admin/sondages/p1', nextRideEditHref: null };
    expect(quickActionDefinition('next-poll')!.resolve(none)).toEqual({ label: 'Prochain sondage', href: '/admin/sondages/p1' });
    expect(quickActionDefinition('next-ride')!.resolve(none)).toEqual({ label: 'Nouvelle sortie', href: '/admin/events/new' });
    expect(quickActionDefinition('next-ride-trace')!.resolve(none)).toBeNull();
    const planned = { ...none, nextRideEditHref: '/admin/events/e1/edit' };
    expect(quickActionDefinition('next-ride')!.resolve(planned)).toEqual({ label: 'Prochaine sortie', href: '/admin/events/e1/edit' });
  });
});
