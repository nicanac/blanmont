/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAPTERS,
  CHECKLIST_TOTAL,
  SIGNALS,
  buildQuiz,
  checklistStorageKey,
  groupRegime,
} from '@/app/securite/data';
import GroupSizeSimulator, { layoutFormation } from '@/app/securite/GroupSizeSimulator';
import { pacelinePositions } from '@/app/securite/PacelineLoop';
import PacelineLoop from '@/app/securite/PacelineLoop';
import SignalLexicon from '@/app/securite/SignalLexicon';
import RideChecklist, { parseTicks } from '@/app/securite/RideChecklist';
import ChapterNav from '@/app/securite/ChapterNav';
import { formatDecimal } from '@/app/securite/LocateMe';
import HalfWheelExplainer, { HALF_WHEEL_STEPS } from '@/app/securite/HalfWheelExplainer';

// The cartouche draws the territory map: replaced by its title for the page test.
vi.mock('@/app/components/carte/SheetHeader', () => ({
  SheetHeader: ({ title, actions }: { title: React.ReactNode; actions?: React.ReactNode }) => (
    <header>
      <h1>{title}</h1>
      {actions}
    </header>
  ),
}));

/** Seeded random, so the quiz order is reproducible. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

let observers: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];

beforeEach(() => {
  observers = [];
  class IO {
    targets: Element[] = [];
    constructor(public callback: IntersectionObserverCallback) {
      observers.push(this);
    }
    observe(el: Element): void {
      this.targets.push(el);
    }
    disconnect(): void {}
    unobserve(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }
  vi.stubGlobal('IntersectionObserver', IO);
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function intersect(target: Element): void {
  const observer = observers.find((o) => o.targets.includes(target));
  act(() => {
    observer?.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], observer as never);
  });
}

describe('art. 43bis regime', () => {
  it('switches at 15, 51 and 151 riders', () => {
    expect(groupRegime(14).regime).toBe('individuel');
    expect(groupRegime(15).regime).toBe('groupe');
    expect(groupRegime(50).regime).toBe('groupe');
    expect(groupRegime(51).regime).toBe('groupe-encadre');
    expect(groupRegime(150).regime).toBe('groupe-encadre');
    expect(groupRegime(151).regime).toBe('hors-cadre');
  });

  it('makes road captains optional up to 50 and mandatory from 51', () => {
    expect(groupRegime(30).rules.join(' ')).toMatch(/pas obligatoires/);
    expect(groupRegime(80).rules.join(' ')).toMatch(/obligatoires/);
    expect(groupRegime(80).rules.join(' ')).toMatch(/30 m/);
  });

  it('lays out one mark per rider, with escorts and a split where the code asks', () => {
    const small = layoutFormation(8, 'individuel');
    expect(small.riders).toHaveLength(8);
    expect(small.riders.every((r) => r.y === small.riders[0].y)).toBe(true);

    const group = layoutFormation(24, 'groupe');
    expect(group.riders).toHaveLength(24);
    expect(group.riders.filter((r) => r.captain)).toHaveLength(2);
    expect(group.escorts).toHaveLength(0);

    const escorted = layoutFormation(80, 'groupe-encadre');
    expect(escorted.escorts).toHaveLength(2);

    const split = layoutFormation(160, 'hors-cadre');
    expect(split.riders).toHaveLength(160);
    expect(split.split).not.toBeNull();
    // Every rider stays on the plan.
    expect(Math.min(...split.riders.map((r) => r.x))).toBeGreaterThan(0);
  });

  it('draws a head and a tail captain for odd group sizes too', () => {
    for (const [size, regime] of [[25, 'groupe'], [51, 'groupe-encadre'], [79, 'groupe-encadre']] as const) {
      const captains = layoutFormation(size, regime).riders.filter((r) => r.captain);
      expect(captains, `${size}`).toHaveLength(2);
    }
    // Split 155 = 78 + 77: each group keeps its two captains.
    expect(layoutFormation(155, 'hors-cadre').riders.filter((r) => r.captain)).toHaveLength(4);
  });
});

describe('GroupSizeSimulator', () => {
  it('updates the rules when the size changes', () => {
    render(<GroupSizeSimulator />);
    const slider = screen.getByLabelText('Taille du groupe');
    expect(screen.getByText('Groupe, art. 43bis §2')).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: '90' } });
    expect(screen.getByText('Groupe encadré, art. 43bis §3')).toBeInTheDocument();
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('90 cyclistes');

    fireEvent.click(screen.getByRole('button', { name: '8' }));
    expect(screen.getByText('Règles du cycliste seul')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '8' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('HalfWheelExplainer', () => {
  it('follows the step crossing the viewport', () => {
    render(<HalfWheelExplainer />);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Étape 1 sur 4/);

    const contact = screen.getByText(HALF_WHEEL_STEPS[3].title).closest('li') as HTMLElement;
    intersect(contact);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Étape 4 sur 4 : Le contact/);
    expect(contact).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Chute')).toBeInTheDocument();
  });

  it('settles on the last step above the reading line after a jump', () => {
    render(<HalfWheelExplainer />);
    vi.stubGlobal('innerHeight', 1000);
    const items = screen.getAllByRole('listitem');
    // Steps 1 to 3 are above the line at 650 px, step 4 and the rule below it.
    [100, 300, 600, 900, 1200].forEach((top, i) => {
      vi.spyOn(items[i], 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
    });
    intersect(items[4]);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Étape 3 sur 4 : Il évite un trou/);
  });
});

describe('paceline', () => {
  it('hands the front to the next rider every four beats, without a jump', () => {
    const leader = (tick: number): string | undefined =>
      Object.entries(pacelinePositions(tick)).find(([, p]) => p.pulling)?.[0];
    expect(leader(0)).toBe('A');
    expect(leader(4)).toBe('B');
    expect(leader(20)).toBe('A');

    const end = pacelinePositions(3);
    const next = pacelinePositions(4);
    for (const rider of Object.keys(end)) {
      expect({ x: next[rider].x, y: next[rider].y }).toEqual({ x: end[rider].x, y: end[rider].y });
    }
  });

  it('steps by hand and can be paused', async () => {
    const user = userEvent.setup();
    render(<PacelineLoop />);
    // The label says the action; no aria-pressed on top of it, or a reader hears « Pause, pressed ».
    expect(screen.getByRole('button', { name: /Pause/ })).not.toHaveAttribute('aria-pressed');

    await user.click(screen.getByRole('button', { name: /Glisser dans le vent/ }));
    expect(screen.getByRole('img')).toHaveAccessibleName(/Temps 3 sur 4/);
    // Choosing a beat stops the autoplay.
    expect(screen.getByRole('button', { name: /Lecture/ })).toBeInTheDocument();
  });
});

describe('signals', () => {
  it('builds a quiz with each signal once and three distinct options', () => {
    const quiz = buildQuiz(seeded(7));
    expect(quiz).toHaveLength(SIGNALS.length);
    expect(new Set(quiz.map((q) => q.signal.id)).size).toBe(SIGNALS.length);
    for (const q of quiz) {
      const ids = q.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(3);
      expect(ids).toContain(q.signal.id);
    }
  });

  it('filters the legend by category', async () => {
    const user = userEvent.setup();
    render(<SignalLexicon />);
    expect(screen.getAllByRole('listitem')).toHaveLength(SIGNALS.length);

    await user.click(screen.getByRole('button', { name: /Trafic/ }));
    const trafic = SIGNALS.filter((s) => s.category === 'trafic').length;
    expect(screen.getAllByRole('listitem')).toHaveLength(trafic);
    expect(screen.getByRole('button', { name: /Trafic/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('runs the self-test with the keyboard and keeps the score', async () => {
    const user = userEvent.setup();
    render(<SignalLexicon />);
    await user.click(screen.getByRole('tab', { name: 'S’entraîner' }));
    expect(screen.getByRole('tab', { name: 'S’entraîner' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(`Question 1/${SIGNALS.length}`)).toBeInTheDocument();

    // Answer every question with the right option.
    for (let i = 0; i < SIGNALS.length; i += 1) {
      const title = screen.getByText((_, el) => el?.tagName === 'P' && SIGNALS.some((s) => s.title === el.textContent));
      const signal = SIGNALS.find((s) => s.title === title.textContent)!;
      const options = within(screen.getByRole('group', { name: /Que criez-vous/ })).getAllByRole('button');
      const index = options.findIndex((b) => b.textContent?.includes(signal.calls[0]));
      await user.keyboard(String(index + 1));
      expect(screen.getByText(/^Exact\./)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Suivante|Voir le score/ }));
    }
    expect(screen.getByText(`${SIGNALS.length}/${SIGNALS.length}`)).toBeInTheDocument();
    expect(screen.getByText(/Sans faute/)).toBeInTheDocument();
  });

  it('ignores digit keys with a modifier or from outside the block', async () => {
    const user = userEvent.setup();
    render(
      <>
        <a href="#ailleurs">Ailleurs</a>
        <SignalLexicon />
      </>
    );
    await user.click(screen.getByRole('tab', { name: 'S’entraîner' }));
    // Ctrl+1 switches browser tabs: it must not answer.
    await user.keyboard('{Control>}1{/Control}');
    expect(screen.queryByRole('button', { name: /Suivante/ })).toBeNull();
    // Focus elsewhere on the page: no answer either.
    screen.getByRole('link', { name: 'Ailleurs' }).focus();
    await user.keyboard('1');
    expect(screen.queryByRole('button', { name: /Suivante/ })).toBeNull();
    // Back in the block, the key answers.
    screen.getByRole('tab', { name: 'S’entraîner' }).focus();
    await user.keyboard('1');
    expect(screen.getByRole('button', { name: /Suivante|Voir le score/ })).toBeInTheDocument();
  });
});

describe('RideChecklist', () => {
  it('keys the ticks by the Brussels day', () => {
    // 23:30 UTC on 7 December is already 8 December in Brussels.
    expect(checklistStorageKey(new Date('2026-12-07T23:30:00Z'))).toBe('blanmont:securite:checklist:2026-12-08');
    expect(parseTicks('not json')).toEqual([]);
    // Only ids the list still has, once each.
    expect(parseTicks('["casque",1,"freins","renamed","casque"]')).toEqual(['casque', 'freins']);
  });

  it('persists ticks and resets them', async () => {
    const user = userEvent.setup();
    render(<RideChecklist />);
    expect(screen.getByText(`${CHECKLIST_TOTAL} points à vérifier`)).toBeInTheDocument();

    await user.click(screen.getByLabelText(/Casque/));
    expect(screen.getByLabelText(/Casque/)).toBeChecked();
    expect(screen.getByText(`${CHECKLIST_TOTAL - 1} points à vérifier`)).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(checklistStorageKey()) ?? '[]')).toEqual(['casque']);

    await user.click(screen.getByRole('button', { name: /Tout décocher/ }));
    expect(screen.getByLabelText(/Casque/)).not.toBeChecked();
  });

  it('keeps only the list of the day in storage', () => {
    window.localStorage.setItem('blanmont:securite:checklist:2020-01-01', '["casque"]');
    window.localStorage.setItem('autre:cle', 'garde');
    render(<RideChecklist />);
    expect(screen.getByLabelText(/Casque/)).not.toBeChecked();
    fireEvent.click(screen.getByLabelText(/Freins/));
    expect(window.localStorage.getItem('blanmont:securite:checklist:2020-01-01')).toBeNull();
    expect(window.localStorage.getItem('autre:cle')).toBe('garde');
  });

  it('starts a blank list after midnight in a tab left open, storage refused', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T22:50:00Z')); // 23:50 in Brussels
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      render(<RideChecklist />);
      fireEvent.click(screen.getByLabelText(/Casque/));
      expect(screen.getByLabelText(/Casque/)).toBeChecked();

      vi.setSystemTime(new Date('2026-12-07T23:10:00Z')); // 00:10 the next day
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.getByLabelText(/Casque/)).not.toBeChecked();
    } finally {
      setItem.mockRestore();
      vi.useRealTimers();
    }
  });
});

describe('ChapterNav and helpers', () => {
  it('lists every chapter and keeps 112 one tap away', () => {
    render(<ChapterNav />);
    const nav = screen.getByRole('navigation', { name: 'Chapitres de la charte' });
    for (const chapter of CHAPTERS) {
      expect(within(nav).getByRole('link', { name: new RegExp(chapter.label) })).toHaveAttribute('href', `#${chapter.id}`);
    }
    expect(within(nav).getByRole('link', { name: 'Appeler le 112' })).toHaveAttribute('href', 'tel:112');
  });

  it('marks the chapter in view as the current location', () => {
    document.body.insertAdjacentHTML('beforeend', '<section id="signaux"></section>');
    render(<ChapterNav />);
    intersect(document.getElementById('signaux')!);
    expect(screen.getByRole('link', { name: /Signaux/ })).toHaveAttribute('aria-current', 'location');
    document.getElementById('signaux')?.remove();
  });

  it('formats a position for the 112 operator', () => {
    expect(formatDecimal(50.623123, 4.642311)).toBe('50,62312° N, 4,64231° E');
  });
});

describe('page', () => {
  it('renders the six chapters in order with one h1', async () => {
    const { default: SecuritePage } = await import('@/app/securite/page');
    render(<SecuritePage />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      'Ce que dit le code',
      'La roue croisée',
      'Les annonces du peloton',
      'Le relais en quatre temps',
      'En cas de chute',
      'Avant le départ',
    ]);
    for (const chapter of CHAPTERS) expect(document.getElementById(chapter.id)).not.toBeNull();
    expect(screen.getAllByRole('link', { name: /112/ }).some((a) => a.getAttribute('href') === 'tel:112')).toBe(true);
  });
});
