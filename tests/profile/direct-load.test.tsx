/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// #273: a signed-in member who loads /profile directly (bookmark, F5) must not be bounced to /login
// while AuthProvider is still checking the server session cookie.

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(),
}));

type AuthState = {
  user: { id: string; name: string; role?: string } | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  updateUser: () => void;
};
let auth: AuthState;
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => auth }));

vi.mock('@/app/actions', () => ({
  updateProfilePhotoAction: vi.fn(),
  getMemberProfileAction: vi.fn().mockResolvedValue(null),
  updateMemberEmergencyAction: vi.fn(),
}));
vi.mock('@/app/context/GroupLabelsContext', () => ({
  useGroupLabels: () => ({ fullName: (g: string) => g }),
}));
vi.mock('react-easy-crop', () => ({ default: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), warning: vi.fn() } }));

import ProfilePage from '@/app/profile/page';

const member = { id: 'm1', name: 'Jean Dupont', role: 'member' };

describe('/profile direct load (#273)', () => {
  beforeEach(() => {
    replace.mockClear();
    push.mockClear();
  });

  it('does not redirect while the session check is running, then shows the profile', async () => {
    auth = { user: null, isAuthenticated: false, isLoading: true, updateUser: vi.fn() };
    const { rerender } = render(<ProfilePage />);

    expect(screen.getByRole('status', { name: /vérification de votre session/i })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    // Session cookie verified: the member is loaded.
    auth = { user: member, isAuthenticated: true, isLoading: false, updateUser: vi.fn() };
    rerender(<ProfilePage />);

    await waitFor(() => expect(screen.getByText('Mon profil membre')).toBeTruthy());
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('sends a visitor to /login with the redirect back to /profile once the check is over', async () => {
    auth = { user: null, isAuthenticated: false, isLoading: true, updateUser: vi.fn() };
    const { rerender } = render(<ProfilePage />);
    expect(replace).not.toHaveBeenCalled();

    auth = { user: null, isAuthenticated: false, isLoading: false, updateUser: vi.fn() };
    rerender(<ProfilePage />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?redirect=%2Fprofile'));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Mon profil membre')).toBeNull();
  });
});
