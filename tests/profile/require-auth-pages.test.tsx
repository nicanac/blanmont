/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// #273 follow-up: /admin/add-trace waits for the session check before redirecting, and
// /profile/pass sends a visitor to /login with a redirect back to the pass.

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => '/admin/add-trace',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

type AuthState = {
  user: { id: string; name: string } | null;
  isAuthenticated: boolean;
  isLoading: boolean;
};
let auth: AuthState;
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/app/actions', () => ({
  getMemberProfileAction: vi.fn().mockResolvedValue(null),
  updateMemberEmergencyAction: vi.fn(),
}));
vi.mock('@/app/context/GroupLabelsContext', () => ({
  useGroupLabels: () => ({ fullName: (g: string) => g }),
}));
vi.mock('@/app/lib/qrcode', () => ({
  generateQrCodeSvg: vi.fn().mockResolvedValue(''),
  generateQrCodeDataUrl: vi.fn().mockResolvedValue(''),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../app/features/admin/components/AddTraceFlow', () => ({
  default: () => <div>Formulaire parcours</div>,
}));

import AddTracePage from '@/app/admin/add-trace/page';
import MemberPassClient from '@/app/profile/pass/MemberPassClient';

const member = { id: 'm1', name: 'Jean Dupont' };

describe('/admin/add-trace direct load', () => {
  beforeEach(() => {
    replace.mockClear();
    push.mockClear();
  });

  it('does not redirect while the session is loading, then shows the form', async () => {
    auth = { user: null, isAuthenticated: false, isLoading: true };
    const { rerender } = render(<AddTracePage />);
    expect(screen.getByRole('status', { name: /vérification de votre session/i })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    auth = { user: member, isAuthenticated: true, isLoading: false };
    rerender(<AddTracePage />);
    await waitFor(() => expect(screen.getByText('Formulaire parcours')).toBeTruthy());
    expect(replace).not.toHaveBeenCalled();
  });

  it('sends a visitor to /login with the redirect back once the check is over', async () => {
    auth = { user: null, isAuthenticated: false, isLoading: false };
    render(<AddTracePage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?redirect=%2Fadmin%2Fadd-trace'));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Formulaire parcours')).toBeNull();
  });
});

describe('/profile/pass visitor redirect', () => {
  beforeEach(() => {
    replace.mockClear();
    push.mockClear();
    localStorage.clear();
  });

  it('does not redirect while the session is loading', () => {
    auth = { user: null, isAuthenticated: false, isLoading: true };
    render(<MemberPassClient />);
    expect(replace).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('sends a visitor to /login with the redirect back to the pass', async () => {
    auth = { user: null, isAuthenticated: false, isLoading: false };
    render(<MemberPassClient />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?redirect=%2Fprofile%2Fpass'));
    expect(push).not.toHaveBeenCalled();
  });
});
