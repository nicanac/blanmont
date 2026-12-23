/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('@/app/lib/firebase/group-settings', async () => {
  const { DEFAULT_GROUP_SETTINGS } = await import('@/app/constants/groups');
  return { getCachedGroupSettings: vi.fn(async () => DEFAULT_GROUP_SETTINGS) };
});
vi.mock('@/app/lib/firebase', () => ({
  getMembers: vi.fn(async () => []),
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
vi.mock('@/app/rejoindre/saturdays', () => ({ loadTrialSaturdays: async () => [] }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// The /securite islands read these browser APIs on mount; jsdom has neither.
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('/rejoindre hero action and form submit share lettering, shade and no glow', async () => {
    const { container } = render(
      <>
        {await RejoindrePage()}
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

  it('/rejoindre hero also links to the affiliation bulletin, as an outline button', async () => {
    render(await RejoindrePage());
    const links = screen.getAllByRole('link', { name: /Bulletin d'affiliation/ });
    // Hero action first, the FAQ block keeps its own link further down.
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(links[0].getAttribute('href')).toBe('/affiliation');
    expect(links[0].className).toContain('font-narrow');
    expect(links[0].className.split(/\s+/)).not.toContain('bg-brand');
  });
});

/** Controls filled with Route Red (the token, not bg-brand-tint or hover variants). */
function redFilled(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('a, button')).filter((el) =>
    el.className.split(/\s+/).includes('bg-brand')
  );
}

describe('one red-filled control per view (#326)', () => {
  it('/rejoindre: the selected form options are ink, only the actions are red', async () => {
    const { container } = render(
      <>
        {await RejoindrePage()}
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
    // The big call button of the crash chapter; the 112 shortcut in the chapter bar is outlined.
    expect(red[0]).toHaveAttribute('href', 'tel:112');
    expect(red[0].closest('#chute')).not.toBeNull();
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

  it("article: the body fills the header's container, text and share box on its 8 + 4 columns (#415)", async () => {
    const { container } = render(
      await BlogPostPage({ params: Promise.resolve({ slug: 'recit' }) })
    );
    const article = container.querySelector('article')!;
    // Same container as the SheetHeader cartouche, no narrower reading column.
    expect(article).toHaveClass('max-w-7xl');
    expect(article).not.toHaveClass('max-w-4xl');
    const prose = article.querySelector('.prose')!;
    expect(prose).toHaveClass('lg:col-span-8');
    expect(prose.className).not.toMatch(/max-w-\[/);
    const footer = article.querySelector('footer')!;
    expect(footer).toHaveClass('lg:col-span-4');
    expect(prose.parentElement).toBe(footer.parentElement);
    expect(prose.parentElement).toHaveClass('lg:grid-cols-12');
  });
});

describe('one section headline on /rejoindre, /securite and /confidentialite (#333)', () => {
  it('every section h2 shares the same type classes', async () => {
    const headlines = new Set<string>();
    for (const page of [await RejoindrePage(), <SecuritePage key="s" />, <ConfidentialitePage key="c" />]) {
      const { container } = render(page);
      const h2s = Array.from(container.querySelectorAll('h2'));
      expect(h2s.length).toBeGreaterThan(0);
      for (const h2 of h2s) {
        for (const token of ['font-semiwide', 'uppercase', 'font-extrabold']) {
          expect(h2.className).toContain(token);
        }
        expect(h2.className).toContain('clamp(1.5rem,3vw,2.25rem)');
        // Ink follows the ground (the crash chapter is a night sheet): compare the type, not the colour.
        const type = h2.className.split(/\s+/).filter((c) => !c.startsWith('lg:') && !/^(dark:)?text-(ink|snow)$/.test(c));
        headlines.add(type.sort().join(' '));
      }
      cleanup();
    }
    expect(headlines.size).toBe(1);
  });
});

describe('public French copy (#316)', () => {
  it('/rejoindre and /confidentialite carry no exclamation mark and no Title Case labels', async () => {
    for (const page of [await RejoindrePage(), <ConfidentialitePage key="c" />]) {
      const { container } = render(page);
      expect(container.textContent).not.toContain('!');
      cleanup();
    }
    render(<ConfidentialitePage />);
    expect(screen.getByText('Rétention de la télémétrie')).toBeInTheDocument();
    expect(screen.getByText('90 jours')).toBeInTheDocument();
    expect(screen.getAllByText('6 mois').length).toBeGreaterThan(0);
    // The margin names the sheet, and IGN is no privacy standard.
    expect(document.body.textContent).toContain('RGPD · Blanmont');
    expect(document.body.textContent).not.toMatch(/Feuille RGPD|normes IGN/);
  });

  it('/rejoindre says the trial-ride count from the shared constant', async () => {
    const { container } = render(await RejoindrePage());
    const text = pageText(container);
    expect(text).toContain(`${TRIAL_RIDES_COUNT} sorties d'essai gratuites`);
    // The steps are the home page's join path (one source, JoinWaypoints).
    expect(text).toContain('Vous décidez');
    expect(text).toContain(`Après ${TRIAL_RIDES_WORD} sorties d’essai gratuites`);
  });

  it('/securite headings are sentence case, with French numbers and units', () => {
    const { container } = render(<SecuritePage />);
    const text = pageText(container);
    expect(text).toContain('Les annonces du peloton');
    expect(text).toContain('En cas de chute');
    expect(text).toContain('4,5–5,5 bar');
    expect(text).toContain('30–50 cm');
    expect(text).not.toMatch(/Half-Wheeling|Signaux Vocaux|4\.5–5\.5/);
  });
});
