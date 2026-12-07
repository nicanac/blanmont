/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignalDemo, signalDemoSources } from '@/app/securite/SignalDemo';
import SignalLexicon from '@/app/securite/SignalLexicon';
import { SIGNALS } from '@/app/securite/data';
import timeline from '@/public/motion/signal-demos/timeline.json';

let reduced = false;
let canPlay = 'maybe';
const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();

beforeEach(() => {
  reduced = false;
  canPlay = 'maybe';
  play.mockClear();
  pause.mockClear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: reduced && query.includes('reduce'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      disconnect(): void {}
      unobserve(): void {}
    }
  );
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(
    () => canPlay as CanPlayTypeResult
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.classList.remove('dark');
});

describe('signalDemoSources', () => {
  it('picks the theme and the size from the pixel ratio', () => {
    expect(signalDemoSources('trou', 'day', 1)).toEqual({
      video: '/motion/signal-demos/trou-day-lo.mp4',
      poster: '/motion/signal-demos/trou-day.webp',
    });
    expect(signalDemoSources('trou', 'night', 2).video).toBe(
      '/motion/signal-demos/trou-night-hi.mp4'
    );
  });

  it('has a baked clip and a poster for every signal', () => {
    for (const s of SIGNALS) expect(timeline).toHaveProperty(s.id);
  });
});

describe('SignalDemo', () => {
  it('plays the muted loop at once and pauses it on request', async () => {
    const user = userEvent.setup();
    const { container } = render(<SignalDemo id="trou" label="Trou : le geste" />);
    const video = container.querySelector('video')!;
    expect(video).toHaveAttribute('src', '/motion/signal-demos/trou-day-lo.mp4');
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('loop');
    expect(video).toHaveAttribute('poster', '/motion/signal-demos/trou-day.webp');
    expect(play).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Mettre l’animation en pause' }));
    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Lire l’animation' })).toBeInTheDocument();
  });

  it('follows the night sheet', () => {
    document.documentElement.classList.add('dark');
    const { container } = render(<SignalDemo id="relais" label="Relais" />);
    expect(container.querySelector('video')).toHaveAttribute(
      'src',
      '/motion/signal-demos/relais-night-lo.mp4'
    );
  });

  it('shows the still under reduced motion', () => {
    reduced = true;
    const { container } = render(<SignalDemo id="file" label="En file : le geste" />);
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('img', { name: 'En file : le geste' })).toHaveAttribute(
      'src',
      '/motion/signal-demos/file-day.webp'
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('falls back to the still when the browser cannot play MP4 or the clip fails', () => {
    canPlay = '';
    const { unmount } = render(<SignalDemo id="trou" label="Trou" />);
    expect(screen.getByRole('img', { name: 'Trou' })).toBeInTheDocument();
    unmount();

    canPlay = 'maybe';
    const { container } = render(<SignalDemo id="trou" label="Trou" />);
    fireEvent.error(container.querySelector('video')!);
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('img', { name: 'Trou' })).toBeInTheDocument();
  });

  it('stays on the poster frame when autoplay is refused', async () => {
    play.mockImplementationOnce(() =>
      Promise.reject(new DOMException('blocked', 'NotAllowedError'))
    );
    render(<SignalDemo id="trou" label="Trou" />);
    expect(await screen.findByRole('button', { name: 'Lire l’animation' })).toBeInTheDocument();
  });
});

describe('SignalLexicon demos', () => {
  it('opens one demo at a time from its row', async () => {
    const user = userEvent.setup();
    const { container } = render(<SignalLexicon />);
    const rows = screen.getAllByRole('listitem');
    const first = within(rows[0]).getByRole('button', { name: 'Voir la démo' });
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('video')).toBeNull();

    await user.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveTextContent('Masquer la démo');
    expect(document.getElementById(first.getAttribute('aria-controls')!)).toContainElement(
      container.querySelector('video')
    );
    expect(container.querySelector('video')).toHaveAttribute(
      'src',
      `/motion/signal-demos/${SIGNALS[0].id}-day-lo.mp4`
    );

    // Opening another row closes the first: a single clip plays.
    await user.click(within(rows[1]).getByRole('button', { name: 'Voir la démo' }));
    expect(container.querySelectorAll('video')).toHaveLength(1);
    expect(first).toHaveAttribute('aria-expanded', 'false');

    await user.click(within(rows[1]).getByRole('button', { name: 'Masquer la démo' }));
    expect(container.querySelector('video')).toBeNull();
  });
});
