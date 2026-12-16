/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import WindField from '@/app/components/carte/WindField';

/** jsdom has no canvas: a 2D context that only records nothing. */
function fakeContext(): Partial<CanvasRenderingContext2D> {
  const noop = (): void => {};
  return {
    setTransform: noop,
    clearRect: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
  };
}

let raf: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fakeContext() as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  );
  raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WindField start delay (route sheet: streaks after the route draw-in)', () => {
  it('starts streaming at once without a delay', () => {
    render(<WindField fromDeg={90} speedKmh={20} />);
    expect(raf).toHaveBeenCalled();
  });

  it('waits for the delay before the first frame, so one thing moves at a time on load', () => {
    render(<WindField fromDeg={90} speedKmh={20} startDelayMs={1600} />);
    expect(raf).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1599);
    expect(raf).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(raf).toHaveBeenCalledTimes(1);
  });

  it('never starts when it leaves the page before the delay is over', () => {
    const { unmount } = render(<WindField fromDeg={90} speedKmh={20} startDelayMs={1600} />);
    unmount();
    vi.advanceTimersByTime(2000);
    expect(raf).not.toHaveBeenCalled();
  });
});
