/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const replace = vi.fn();
const push = vi.fn();
let query = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(query),
}));

let auth: { isAuthenticated: boolean; isLoading: boolean; loginWithReason: () => Promise<unknown> };
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/app/actions', () => ({ requestAccountActivationAction: vi.fn() }));
vi.mock('../../app/actions', () => ({ requestAccountActivationAction: vi.fn() }));
vi.mock('../../app/components/carte/TerritoryMap', () => ({ default: () => null }));

import LoginPage from '@/app/login/page';

const login = { loginWithReason: vi.fn() };

describe('login page redirect (#273)', () => {
  beforeEach(() => {
    replace.mockClear();
    push.mockClear();
  });

  it('sends a signed-in visitor back to the redirect target', async () => {
    query = 'redirect=%2Fprofile';
    auth = { isAuthenticated: true, isLoading: false, ...login };
    render(<LoginPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/profile'));
  });

  it('navigates once the session is set after signing in (state change)', async () => {
    query = 'redirect=%2Fprofile';
    auth = { isAuthenticated: false, isLoading: false, ...login };
    const { rerender } = render(<LoginPage />);
    expect(replace).not.toHaveBeenCalled();

    auth = { isAuthenticated: true, isLoading: false, ...login };
    rerender(<LoginPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/profile'));
  });

  it('waits for the session check before redirecting', () => {
    query = 'redirect=%2Fprofile';
    auth = { isAuthenticated: false, isLoading: true, ...login };
    render(<LoginPage />);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(['https://evil.example', '//evil.example', '/\\evil.example'])(
    'ignores the unsafe redirect %s',
    async (value) => {
      query = `redirect=${encodeURIComponent(value)}`;
      auth = { isAuthenticated: true, isLoading: false, ...login };
      render(<LoginPage />);
      await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    }
  );

  it('goes home when no redirect is given', async () => {
    query = '';
    auth = { isAuthenticated: true, isLoading: false, ...login };
    render(<LoginPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
  });
});
