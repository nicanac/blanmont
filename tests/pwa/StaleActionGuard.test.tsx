/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A tab opened before a deploy calls Server Action ids the new server no longer has (docs/pwa.md). */

const toast = Object.assign(vi.fn(), { warning: vi.fn(), dismiss: vi.fn() });
vi.mock('sonner', () => ({ toast }));

const { default: StaleActionGuard } = await import('@/app/components/pwa/StaleActionGuard');
const { isStaleActionError, UPDATE_TOAST_ID } = await import('@/app/lib/stale-action');

const originalFetch = window.fetch;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  window.fetch = originalFetch;
});

function stubFetch(headers: Record<string, string>) {
  const fetchMock = vi.fn(async () => new Response('x', { status: 404, headers }));
  window.fetch = fetchMock as unknown as typeof window.fetch;
  return fetchMock;
}

describe('StaleActionGuard', () => {
  it('offers the reload when the server marks a Server Action id as unknown', async () => {
    const fetchMock = stubFetch({ 'x-nextjs-action-not-found': '1' });
    render(<StaleActionGuard />);

    const res = await window.fetch('/profile', { method: 'POST', headers: { 'Next-Action': 'abc' } });

    expect(res.status).toBe(404); // the response goes through untouched
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(toast.warning).toHaveBeenCalledOnce();
    const [message, options] = toast.warning.mock.calls[0];
    expect(message).toContain('Rechargez la page');
    expect(options).toMatchObject({ id: UPDATE_TOAST_ID, duration: Infinity });
    expect(options.action.label).toBe('Recharger');
  });

  it('ignores every other response', async () => {
    stubFetch({});
    render(<StaleActionGuard />);
    await window.fetch('/api/version');
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('restores the original fetch on unmount', () => {
    stubFetch({});
    const before = window.fetch;
    const { unmount } = render(<StaleActionGuard />);
    expect(window.fetch).not.toBe(before);
    unmount();
    expect(window.fetch).toBe(before);
  });
});

describe('isStaleActionError', () => {
  it('recognises the error Next throws for an unknown Server Action', () => {
    const err = new Error(
      'Server Action "40cfe22f0b1a" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action',
    );
    expect(isStaleActionError(err)).toBe(true);
  });

  it('does not take an ordinary failure for it', () => {
    expect(isStaleActionError(new Error('Numéro de téléphone invalide'))).toBe(false);
    expect(isStaleActionError('Server Action "x" was not found on the server')).toBe(false);
    expect(isStaleActionError(null)).toBe(false);
  });
});
