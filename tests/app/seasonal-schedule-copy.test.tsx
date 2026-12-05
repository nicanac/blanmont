/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('@/app/lib/firebase/group-settings', async () => {
  const { DEFAULT_GROUP_SETTINGS } = await import('@/app/constants/groups');
  return { getCachedGroupSettings: vi.fn(async () => DEFAULT_GROUP_SETTINGS) };
});
vi.mock('@/app/rejoindre/saturdays', () => ({ loadTrialSaturdays: async () => [] }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import JoinRoute from '@/app/components/home/JoinRoute';
import LeClubPage from '@/app/le-club/page';
import RejoindrePage from '@/app/rejoindre/page';
import TrialRideForm from '@/app/rejoindre/TrialRideForm';
import { weekendSchedule, weekendTimes } from '@/app/lib/weekendSchedule';

const WINTER = new Date('2026-11-28T09:00:00Z');
const SUMMER = new Date('2026-07-11T07:00:00Z');

/** Page text with non-breaking spaces flattened, so assertions read like the copy. */
function pageText(container: HTMLElement): string {
  return (container.textContent ?? '').replace(/[  ]/g, ' ');
}

async function renderLeClub(): Promise<HTMLElement> {
  return render(await LeClubPage()).container;
}

describe('seasonal schedule copy (#271)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('winter (2026-11-28)', () => {
    beforeEach(() => vi.setSystemTime(WINTER));

    it('home join path meets 15 minutes before the 13h00 departure', () => {
      const { container } = render(<JoinRoute times={weekendTimes(weekendSchedule(new Date()))} />);
      const text = pageText(container);
      expect(screen.getByRole('heading', { level: 3, name: 'Rendez-vous à 12h45' })).toBeTruthy();
      expect(text).toContain('départ de 13h00');
      expect(text).not.toMatch(/samedi matin|8h15|8h30/i);
    });

    it('/le-club legend matches the home strip and nothing says « matin »', async () => {
      const text = pageText(await renderLeClub());
      expect(text).toContain('Samedi 13h00 · Dimanche 9h00');
      expect(text).not.toMatch(/samedi matin|dimanche matin|8h15|8h30/i);
    });

    it('/rejoindre legend and step 2 say 12h45 / 13h00', async () => {
      const text = pageText(render(await RejoindrePage()).container);
      expect(text).toContain('Samedi 12h45 (départ 13h00)');
      expect(screen.getByRole('heading', { level: 3, name: 'Rendez-vous à 12h45' })).toBeTruthy();
      expect(text).toContain('un quart d’heure avant le départ de 13h00');
      expect(text).not.toMatch(/samedi matin|8h15|8h30/i);
    });

    it('the trial-ride success message repeats the winter times', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({}) })));
      const { container } = render(<TrialRideForm times={weekendTimes(weekendSchedule(new Date()))} />);
      fireEvent.submit(container.querySelector('form')!);
      await waitFor(() => expect(screen.getByText('Rappel du rendez-vous')).toBeTruthy());
      const text = pageText(container);
      expect(text).toContain('Samedi à 12h45 (départ du peloton à 13h00 précises)');
      expect(text).not.toMatch(/8h15|8h30/);
      vi.unstubAllGlobals();
    });
  });

  describe('summer (2026-07-11)', () => {
    beforeEach(() => vi.setSystemTime(SUMMER));

    it('home join path meets at 8h15 for the 8h30 departure', () => {
      const { container } = render(<JoinRoute times={weekendTimes(weekendSchedule(new Date()))} />);
      expect(screen.getByRole('heading', { level: 3, name: 'Rendez-vous à 8h15' })).toBeTruthy();
      expect(pageText(container)).toContain('départ de 8h30');
    });

    it('/le-club legend reads Samedi 8h30 · Dimanche 9h00', async () => {
      expect(pageText(await renderLeClub())).toContain('Samedi 8h30 · Dimanche 9h00');
    });

    it('/rejoindre shows the summer times', async () => {
      const text = pageText(render(await RejoindrePage()).container);
      expect(text).toContain('Samedi 8h15 (départ 8h30)');
      expect(screen.getByRole('heading', { level: 3, name: 'Rendez-vous à 8h15' })).toBeTruthy();
    });

    it('the success message repeats the summer times', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({}) })));
      const { container } = render(<TrialRideForm times={weekendTimes(weekendSchedule(new Date()))} />);
      fireEvent.submit(container.querySelector('form')!);
      await waitFor(() => expect(screen.getByText('Rappel du rendez-vous')).toBeTruthy());
      expect(pageText(container)).toContain('Samedi à 8h15 (départ du peloton à 8h30 précises)');
      vi.unstubAllGlobals();
    });
  });
});
