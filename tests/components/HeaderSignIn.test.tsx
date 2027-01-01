/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import Navbar from '@/app/components/layout/Navbar';

const state = vi.hoisted(() => ({ path: '/sondage', isAuthenticated: false, isLoading: false }));

vi.mock('next/navigation', () => ({ usePathname: () => state.path }));
vi.mock('@/app/components/layout/ThemeToggle', () => ({ default: () => null }));
vi.mock('@/app/admin/acces/actions', () => ({ getMyAdminAccessAction: vi.fn().mockResolvedValue(null) }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({
    user: state.isAuthenticated ? { id: 'u1', name: 'Ana Test', role: ['Member'] } : null,
    logout: vi.fn(),
    isAuthenticated: state.isAuthenticated,
    isAdmin: false,
    isLoading: state.isLoading,
  }),
}));

/** The phone bar: the block hidden on desktop. */
const phoneBar = (): HTMLElement => document.querySelector('nav .xl\\:hidden') as HTMLElement;
const signIn = (): HTMLAnchorElement | undefined =>
  [...phoneBar().querySelectorAll('a')].find((a) => a.textContent === 'Se connecter');

describe('« Se connecter » in the phone header', () => {
  beforeEach(() => Object.assign(state, { path: '/sondage', isAuthenticated: false, isLoading: false }));

  it('leads a visitor to the login and back to the page they were reading', () => {
    render(<Navbar />);
    expect(signIn()).toHaveAttribute('href', '/login?redirect=%2Fsondage');
  });

  it('never shows to a member, nor while the session is still being read', () => {
    state.isLoading = true;
    const { rerender } = render(<Navbar />);
    expect(signIn()).toBeUndefined();
    Object.assign(state, { isLoading: false, isAuthenticated: true });
    rerender(<Navbar />);
    expect(signIn()).toBeUndefined();
  });

  it('is absent from the login page', () => {
    state.path = '/login';
    render(<Navbar />);
    expect(signIn()).toBeUndefined();
  });
});
