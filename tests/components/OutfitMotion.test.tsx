/**
 * @vitest-environment jsdom
 */
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BodyZone } from '@/app/lib/ride-outfit';

const goTo = vi.fn();
const destroy = vi.fn();
const created: Array<Record<string, unknown>> = [];
vi.mock('@/app/lib/motion/segment-player', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/motion/segment-player')>();
  return {
    ...actual,
    createSegmentPlayer: vi.fn((options: Record<string, unknown>) => {
      created.push(options);
      return { goTo, destroy, step: vi.fn(), cancel: vi.fn(), getState: vi.fn() };
    }),
  };
});

import { OutfitMotion, BAND_STATE, OUTFIT_TIMELINE, outfitVideoSrc } from '@/app/components/outfit/OutfitMotion';
import { validateSegments } from '@/app/lib/motion/segment-player';

const coverage = { tete: 1, cou: 0, torse: 2, bras: 2, 'avant-bras': 2, mains: 1, cuisses: 1, genoux: 1, tibias: 1, pieds: 1 } as Record<BodyZone, number>;
const publicDir = path.resolve(__dirname, '..', '..', 'public');

function stubVideoSupport(answer: '' | 'maybe') {
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue(answer);
}

function loadVideo(video: HTMLVideoElement) {
  Object.defineProperty(video, 'readyState', { configurable: true, value: 2 });
  fireEvent(video, new Event('loadeddata'));
}

describe('OutfitMotion timeline contract', () => {
  it('chains the dressing states warmest to coldest, as the Motion Brief plans', () => {
    expect(OUTFIT_TIMELINE.states.map((s) => s.id)).toEqual(['base', 'ete', 'tempere', 'frais', 'froid', 'hiver']);
    expect(OUTFIT_TIMELINE.initialState).toBe('base');
    expect(() => validateSegments(OUTFIT_TIMELINE.segments)).not.toThrow();
    OUTFIT_TIMELINE.segments.forEach((seg, i) => {
      expect(seg.from).toBe(OUTFIT_TIMELINE.states[i].id);
      expect(seg.to).toBe(OUTFIT_TIMELINE.states[i + 1].id);
    });
  });

  it('maps every forecast band to a state of the video', () => {
    const ids = OUTFIT_TIMELINE.states.map((s) => s.id);
    Object.values(BAND_STATE).forEach((state) => expect(ids).toContain(state));
    expect(BAND_STATE.canicule).toBe('ete');
    expect(BAND_STATE.gel).toBe('hiver');
  });

  it('ships both themes in both sizes, plus the overlay geometry', () => {
    for (const theme of ['day', 'night'] as const) {
      for (const dpr of [1, 3]) {
        const file = path.join(publicDir, outfitVideoSrc(theme, dpr));
        expect(fs.existsSync(file), file).toBe(true);
        // A figure in a drawer: keep each file light.
        expect(fs.statSync(file).size).toBeLessThan(900 * 1024);
      }
    }
    expect(outfitVideoSrc('day', 2)).toBe('/motion/outfit-dress/day-lo.mp4');
    expect(outfitVideoSrc('night', 3)).toBe('/motion/outfit-dress/night-hi.mp4');
    expect(fs.existsSync(path.join(publicDir, 'motion/outfit-dress/rider.json'))).toBe(true);
  });
});

describe('OutfitMotion', () => {
  beforeEach(() => {
    goTo.mockClear();
    destroy.mockClear();
    created.length = 0;
    document.documentElement.classList.remove('dark');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('falls back to the SVG map-legend figure when the browser cannot play MP4', () => {
    stubVideoSupport('');
    const { container } = render(<OutfitMotion band="frais" coverage={coverage} shell={[]} label="Tenue frais : maillot." />);
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('img', { name: 'Tenue frais : maillot.' }).tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText('Très isolant')).toBeInTheDocument();
  });

  it('dresses from base up to the band once the video has loaded', () => {
    stubVideoSupport('maybe');
    const { container } = render(<OutfitMotion band="frais" coverage={coverage} shell={[]} label="Tenue frais" />);
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/motion/outfit-dress/day-lo.mp4');
    expect(video.muted).toBe(true);
    expect(screen.getByRole('img', { name: 'Tenue frais' })).toContainElement(video);
    expect(created).toHaveLength(0);

    loadVideo(video);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ initialState: 'base', reducedMotion: false, states: OUTFIT_TIMELINE.states });
    expect(goTo).toHaveBeenLastCalledWith('frais');
  });

  it('re-dresses from the current frame when the band changes, without a new player', () => {
    stubVideoSupport('maybe');
    const { container, rerender } = render(<OutfitMotion band="frais" coverage={coverage} shell={[]} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    rerender(<OutfitMotion band="doux" coverage={coverage} shell={[]} label="Tenue" />);
    expect(goTo).toHaveBeenLastCalledWith('ete');
    expect(created).toHaveLength(1);
  });

  it('jumps straight to the band under reduced motion', () => {
    stubVideoSupport('maybe');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = render(<OutfitMotion band="gel" coverage={coverage} shell={[]} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    expect(created[0]).toMatchObject({ reducedMotion: true });
    expect(goTo).toHaveBeenLastCalledWith('hiver');
  });

  it('reloads the night bake on a theme switch and resumes on the settled state', async () => {
    stubVideoSupport('maybe');
    const { container } = render(<OutfitMotion band="froid" coverage={coverage} shell={[]} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    act(() => (created[0].onStateChange as (i: number) => void)(4));

    await act(async () => {
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/motion/outfit-dress/night-lo.mp4');
    expect(destroy).toHaveBeenCalled();
    loadVideo(video);
    expect(created[1]).toMatchObject({ initialState: 'froid' });
    expect(goTo).toHaveBeenLastCalledWith('froid');
  });

  it('plots the waterproof shell once dressed and names it in the caption', () => {
    stubVideoSupport('maybe');
    const { container } = render(<OutfitMotion band="frais" coverage={coverage} shell={['torse', 'bras']} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    const shell = container.querySelector('path[stroke-dasharray="3 2.4"]') as SVGPathElement;
    expect(shell.getAttribute('class')).toContain('opacity-0');
    act(() => (created[0].onStateChange as (i: number) => void)(3));
    expect(shell.getAttribute('class')).toContain('opacity-100');
    expect(screen.getByText('Imperméable par-dessus')).toBeInTheDocument();
  });

  it('falls back to the SVG figure when the video fails', () => {
    stubVideoSupport('maybe');
    const { container } = render(<OutfitMotion band="frais" coverage={coverage} shell={[]} label="Tenue frais" />);
    fireEvent(container.querySelector('video') as HTMLVideoElement, new Event('error'));
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('img', { name: 'Tenue frais' }).tagName.toLowerCase()).toBe('svg');
  });
});

describe('OutfitMotion ride-off', () => {
  let intersect: (visible: boolean) => void = () => {};

  beforeEach(() => {
    goTo.mockClear();
    created.length = 0;
    // Fakes requestAnimationFrame too: one frame every 16 ms on the fake clock.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
          intersect = (visible) => cb([{ isIntersecting: visible }]);
        }
        observe() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const rideScene = (container: HTMLElement) => container.querySelector('clipPath[id$="-wipe"]');
  const dressed = (index: number) => act(() => (created[0].onStateChange as (i: number) => void)(index));

  it('rides off once the rider is dressed and on screen, the shell then drawn on the side view', () => {
    stubVideoSupport('maybe');
    const { container } = render(<OutfitMotion band="frais" coverage={coverage} shell={['torse']} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    dressed(3);
    expect(rideScene(container)).toBeNull(); // not seen yet: waits
    act(() => intersect(true));
    expect(rideScene(container)).not.toBeNull();
    const frontShell = container.querySelector('path[stroke-dasharray="3 2.4"].stroke-hydro') as SVGPathElement;
    expect(frontShell.getAttribute('class')).toContain('opacity-0');
    act(() => vi.advanceTimersByTime(6000));
    expect(rideScene(container)).not.toBeNull(); // the last frame stays: stopped, foot down
  });

  it('wipes back to the front view before re-dressing for a comfort change', () => {
    stubVideoSupport('maybe');
    const { container, rerender } = render(<OutfitMotion band="frais" coverage={coverage} shell={[]} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    act(() => intersect(true));
    dressed(3);
    expect(rideScene(container)).not.toBeNull();
    goTo.mockClear();

    rerender(<OutfitMotion band="doux" coverage={coverage} shell={[]} label="Tenue" />);
    expect(goTo).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(rideScene(container)).toBeNull();
    expect(goTo).toHaveBeenLastCalledWith('ete');
    dressed(1);
    expect(rideScene(container)).not.toBeNull(); // rides again, in summer kit
  });

  it('never rides under reduced motion', () => {
    stubVideoSupport('maybe');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = render(<OutfitMotion band="gel" coverage={coverage} shell={[]} label="Tenue" />);
    loadVideo(container.querySelector('video') as HTMLVideoElement);
    act(() => intersect(true));
    dressed(5);
    expect(rideScene(container)).toBeNull();
  });
});
