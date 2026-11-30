/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';

vi.mock('@/app/lib/firebase/group-settings', async () => {
  const { DEFAULT_GROUP_SETTINGS } = await import('@/app/constants/groups');
  return { getCachedGroupSettings: vi.fn(async () => DEFAULT_GROUP_SETTINGS) };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import JoinRoute from '@/app/components/home/JoinRoute';
import LeClubPage from '@/app/le-club/page';
import { TRIAL_RIDES_COUNT, TRIAL_RIDES_WORD } from '@/app/constants/trial-rides';
import { weekendSchedule, weekendTimes } from '@/app/lib/weekendSchedule';

/** Page text with non-breaking spaces flattened, so assertions read like the copy. */
function pageText(container: HTMLElement): string {
  return (container.textContent ?? '').replace(/[  ]/g, ' ');
}

afterEach(cleanup);

describe('trial-ride rule (#317)', () => {
  it('is three rides, written once', () => {
    expect(TRIAL_RIDES_COUNT).toBe(3);
    expect(TRIAL_RIDES_WORD).toBe('trois');
  });

  it('/le-club and the home join band quote the same number', async () => {
    const leClub = pageText(render(await LeClubPage()).container);
    expect(leClub).toContain('tester trois sorties librement');
    expect(leClub).not.toMatch(/1 ou 2/);
    cleanup();
    const join = pageText(
      render(<JoinRoute times={weekendTimes(weekendSchedule(new Date()))} />).container
    );
    expect(join).toContain("Trois sorties d'essai gratuites");
    expect(join).toContain('Après trois sorties d’essai');
  });
});

describe('home join band (#312)', () => {
  it('is printed on the recessed sheet with one red action, not a red wash', () => {
    const { container } = render(
      <JoinRoute times={weekendTimes(weekendSchedule(new Date()))} />
    );
    const section = container.querySelector('section')!;
    expect(section.className).not.toMatch(/\bbg-brand\b/);
    expect(section.className).toContain('bg-paper-2');
    expect(section.className).toContain('dark:bg-night-3');
    const links = Array.from(container.querySelectorAll('a'));
    const redFilled = links.filter((a) => /(^|\s)bg-brand(\s|$)/.test(a.className));
    expect(redFilled).toHaveLength(1);
    expect(redFilled[0].textContent).toContain("Réserver ma sortie d'essai");
  });
});
