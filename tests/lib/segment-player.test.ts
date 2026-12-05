import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSegmentPlayer, validateSegments, type TimelineSegment } from '@/app/lib/motion/segment-player';

/** A <video> stand-in: currentTime is writable, play() advances nothing on its own. */
function fakeVideo(readyState = 1) {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    readyState,
    currentTime: 0,
    playbackRate: 1,
    error: null,
    pause: vi.fn(),
    play: vi.fn(() => Promise.resolve()),
    addEventListener: vi.fn((type: string, fn: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: EventListener) => listeners.get(type)?.delete(fn)),
    emit(type: string) {
      listeners.get(type)?.forEach((fn) => fn(new Event(type)));
    },
  };
}

const fd = 1 / 30;
const segments: TimelineSegment[] = [
  { id: 'a->b', from: 'a', to: 'b', start: 0, hold: 20 * fd, endExclusive: 21 * fd, curve: { type: 'constant', rate: 1.3 } },
  { id: 'b->c', from: 'b', to: 'c', start: 21 * fd, hold: 40 * fd, endExclusive: 41 * fd, curve: { type: 'constant', rate: 1.3 } },
];
const states = [
  { id: 'a', hold: 0 },
  { id: 'b', hold: 20 * fd },
  { id: 'c', hold: 40 * fd },
];

describe('segment player (oil-motion controller)', () => {
  let rafQueue: FrameRequestCallback[];
  beforeEach(() => {
    rafQueue = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => rafQueue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('refuses inverted or overlapping segments', () => {
    expect(() => validateSegments([])).toThrow(/empty/);
    expect(() => validateSegments([{ start: 1, hold: 0.5, endExclusive: 2 }])).toThrow(/start <= hold/);
    expect(() =>
      validateSegments([
        { start: 0, hold: 1, endExclusive: 2 },
        { start: 1.5, hold: 2.5, endExclusive: 3 },
      ])
    ).toThrow(/overlaps/);
  });

  it('refuses states out of order with the segments', () => {
    const video = fakeVideo();
    expect(() =>
      createSegmentPlayer({ video: video as unknown as HTMLVideoElement, segments, states: [states[0], states[2], states[1]], frameDuration: fd })
    ).toThrow();
  });

  it('seeks the initial state, and under reduced motion jumps straight to the target hold', () => {
    const video = fakeVideo();
    const onStateChange = vi.fn();
    const player = createSegmentPlayer({
      video: video as unknown as HTMLVideoElement,
      segments,
      states,
      frameDuration: fd,
      initialState: 'b',
      reducedMotion: true,
      onStateChange,
    });
    expect(video.currentTime).toBeCloseTo(20 * fd);
    player.goTo('c');
    expect(video.play).not.toHaveBeenCalled();
    expect(video.currentTime).toBeCloseTo(40 * fd);
    expect(onStateChange).toHaveBeenLastCalledWith(2);
    expect(player.getState()).toMatchObject({ currentStateId: 'c', playing: false });
    expect(() => player.goTo('nope')).toThrow(/unknown timeline state id/);
  });

  it('plays forward with the segment rate and stops exactly on the hold', async () => {
    const video = fakeVideo();
    const onStateChange = vi.fn();
    const player = createSegmentPlayer({ video: video as unknown as HTMLVideoElement, segments, states, frameDuration: fd, onStateChange });
    player.goTo('c');
    expect(video.play).toHaveBeenCalled();
    expect(video.playbackRate).toBeCloseTo(1.3);
    await Promise.resolve();
    expect(player.getState().playing).toBe(true);
    // The video reaches the target; the next frame settles on the hold.
    video.currentTime = 40 * fd - 0.001;
    rafQueue.shift()!(16);
    expect(video.pause).toHaveBeenCalled();
    expect(video.currentTime).toBeCloseTo(40 * fd);
    expect(onStateChange).toHaveBeenLastCalledWith(2);
  });

  it('settles on the last state when the media ends before the final frame callback', async () => {
    const video = fakeVideo();
    const onStateChange = vi.fn();
    const player = createSegmentPlayer({ video: video as unknown as HTMLVideoElement, segments, states, frameDuration: fd, onStateChange });
    player.goTo('c');
    await Promise.resolve();
    video.currentTime = 41 * fd; // the end of the media, one frame past the hold
    video.emit('ended');
    expect(video.currentTime).toBeCloseTo(40 * fd);
    expect(onStateChange).toHaveBeenLastCalledWith(2);
    expect(player.getState().playing).toBe(false);
  });

  it('undresses backward by stepping currentTime, never with a negative rate', () => {
    const video = fakeVideo();
    const player = createSegmentPlayer({ video: video as unknown as HTMLVideoElement, segments, states, frameDuration: fd, initialState: 'c' });
    player.goTo('a');
    expect(video.play).not.toHaveBeenCalled();
    rafQueue.shift()!(0);
    const t1 = video.currentTime;
    expect(t1).toBeLessThan(40 * fd);
    rafQueue.shift()!(1000 / 60);
    expect(video.currentTime).toBeLessThan(t1);
    expect(video.playbackRate).toBeGreaterThan(0);
    player.destroy();
    expect(player.getState().playing).toBe(false);
  });

  it('waits for metadata before seeking an unloaded video', () => {
    const video = fakeVideo(0);
    video.currentTime = 5;
    createSegmentPlayer({ video: video as unknown as HTMLVideoElement, segments, states, frameDuration: fd, initialState: 'b' });
    expect(video.currentTime).toBe(5);
    video.emit('loadedmetadata');
    expect(video.currentTime).toBeCloseTo(20 * fd);
  });
});
