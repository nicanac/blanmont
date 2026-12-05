// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useWakeLock } from '@/app/hooks/useWakeLock';

function installWakeLock(request: () => Promise<{ released: boolean; release: () => Promise<void> }>): void {
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
}

afterEach(() => {
  // @ts-expect-error test cleanup of the stubbed API
  delete navigator.wakeLock;
  vi.restoreAllMocks();
});

describe('useWakeLock', () => {
  it('holds a screen lock while active and releases it when it stops', async () => {
    const sentinel = { released: false, release: vi.fn(async () => { sentinel.released = true; }) };
    const request = vi.fn(async () => sentinel);
    installWakeLock(request);

    const { result, rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } });
    await waitFor(() => expect(result.current).toBe(true));
    expect(request).toHaveBeenCalledWith('screen');

    rerender({ on: false });
    expect(sentinel.release).toHaveBeenCalled();
    expect(result.current).toBe(false);
  });

  it('takes the lock again when the page comes back after the browser dropped it', async () => {
    const sentinels: { released: boolean; release: () => Promise<void> }[] = [];
    const request = vi.fn(async () => {
      const s = { released: false, release: async () => { s.released = true; } };
      sentinels.push(s);
      return s;
    });
    installWakeLock(request);
    renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    sentinels[0].released = true; // the browser releases it when the page is hidden
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  it('stays silent where the API is missing or refused', async () => {
    const { result } = renderHook(() => useWakeLock(true));
    expect(result.current).toBe(false);

    installWakeLock(vi.fn(async () => { throw new Error('NotAllowedError'); }));
    const refused = renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(refused.result.current).toBe(false);
  });
});
