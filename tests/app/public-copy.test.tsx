/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('@/app/lib/firebase/group-settings', async () => {
  const { DEFAULT_GROUP_SETTINGS } = await import('@/app/constants/groups');
  return { getCachedGroupSettings: vi.fn(async () => DEFAULT_GROUP_SETTINGS) };
});
vi.mock('@/app/lib/firebase', () => ({
  getBlogPostBySlug: vi.fn(async () => ({
    slug: 'recit',
    title: 'Récit de sortie',
    excerpt: 'Un récit.',
    content: 'Texte.',
    author: 'Nico Test',
    category: 'Récit',
    publishedAt: '2026-11-01',
    coverImage: '',
  })),
  getBlogPosts: vi.fn(async () => []),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import JoinRoute from '@/app/components/home/JoinRoute';
import LeClubPage from '@/app/le-club/page';
import ConfidentialitePage from '@/app/confidentialite/page';
import SecuritePage from '@/app/securite/page';
import BlogPostPage from '@/app/blog/[slug]/page';
import RejoindrePage from '@/app/rejoindre/page';
import TrialRideForm from '@/app/rejoindre/TrialRideForm';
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

describe('public red buttons use the shared Button (#332)', () => {
  const times = weekendTimes(weekendSchedule(new Date()));

  it('/rejoindre hero action and form submit share lettering, shade and no glow', () => {
    const { container } = render(
      <>
        <RejoindrePage />
        <TrialRideForm times={times} />
      </>
    );
    const hero = screen.getAllByRole('link', { name: /Réserver ma sortie d'essai/ })[0];
    const submit = container.querySelector('form button[type="submit"]') as HTMLElement;
    for (const el of [hero, submit]) {
      expect(el.className).toContain('font-narrow');
      expect(el.className).toContain('uppercase');
      expect(el.className).toContain('bg-brand');
      expect(el.className).toContain('inset_0_-2px_0');
      expect(el.className).not.toMatch(/shadow-(lg|md)|shadow-brand/);
    }
  });
});

/** Controls filled with Route Red (the token, not bg-brand-tint or hover variants). */
function redFilled(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('a, button')).filter((el) =>
    el.className.split(/\s+/).includes('bg-brand')
  );
}

describe('one red-filled control per view (#326)', () => {
  it('/rejoindre: the selected form options are ink, only the actions are red', () => {
    const { container } = render(
      <>
        <RejoindrePage />
        <TrialRideForm times={weekendTimes(weekendSchedule(new Date()))} />
      </>
    );
    const selected = Array.from(container.querySelectorAll('[role="radio"][aria-checked="true"]'));
    expect(selected.length).toBeGreaterThan(0);
    for (const el of selected) expect(el.className).not.toMatch(/\bbg-brand\b|border-brand/);
    for (const el of selected) expect(el.textContent).not.toBe('');
  });

  it('/securite: the emergency protocol is the only red control', () => {
    const { container } = render(<SecuritePage />);
    const red = redFilled(container);
    expect(red).toHaveLength(1);
    expect(red[0].textContent).toContain("Protocole d'urgence (112)");
    // The § marks are body ink, not red.
    expect(screen.getByText('§1').className).not.toContain('text-brand');
  });

  it('article: back link and share are outline / ghost, none red or green', async () => {
    const { container } = render(
      await BlogPostPage({ params: Promise.resolve({ slug: 'recit' }) })
    );
    expect(redFilled(container)).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/\bbg-vert\b/);
    expect(screen.getByRole('link', { name: /Partager sur WhatsApp/ }).className).toContain(
      'border-ink'
    );
  });
});

describe('one section headline on /rejoindre, /securite and /confidentialite (#333)', () => {
  it('every section h2 shares the same type classes', () => {
    const headlines = new Set<string>();
    for (const page of [<RejoindrePage key="r" />, <SecuritePage key="s" />, <ConfidentialitePage key="c" />]) {
      const { container } = render(page);
      const h2s = Array.from(container.querySelectorAll('h2'));
      expect(h2s.length).toBeGreaterThan(0);
      for (const h2 of h2s) {
        for (const token of ['font-semiwide', 'uppercase', 'font-extrabold']) {
          expect(h2.className).toContain(token);
        }
        expect(h2.className).toContain('clamp(1.5rem,3vw,2.25rem)');
        headlines.add(h2.className.split(/\s+/).filter((c) => !c.startsWith('lg:')).sort().join(' '));
      }
      cleanup();
    }
    expect(headlines.size).toBe(1);
  });
});
