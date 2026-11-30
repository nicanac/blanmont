/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const auth = vi.hoisted(() => ({
  value: { isAuthenticated: false, isLoading: false, logout: vi.fn() },
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth.value }));

import FooterSessionLink from '@/app/components/layout/FooterSessionLink';
import { footerNavigation } from '@/app/components/layout/navigation';

describe('FooterSessionLink (#301)', () => {
  beforeEach(() => {
    auth.value = { isAuthenticated: false, isLoading: false, logout: vi.fn() };
  });

  it('offers « Se connecter » to visitors', () => {
    render(<FooterSessionLink />);
    expect(screen.getByRole('link', { name: 'Se connecter' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByText('Se déconnecter')).toBeNull();
  });

  it('offers « Se déconnecter » (and no sign-in link) to signed-in members', () => {
    auth.value.isAuthenticated = true;
    render(<FooterSessionLink />);
    expect(screen.queryByRole('link', { name: 'Se connecter' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(auth.value.logout).toHaveBeenCalledTimes(1);
  });

  it('renders nothing while the session is loading', () => {
    auth.value.isLoading = true;
    const { container } = render(<FooterSessionLink />);
    expect(container.firstChild).toBeNull();
  });

  it('is requested by exactly one footer column, which no longer hard-codes /login', () => {
    expect(footerNavigation.filter((column) => column.sessionLink)).toHaveLength(1);
    const hrefs = footerNavigation.flatMap((column) => column.items.map((item) => item.href));
    expect(hrefs).not.toContain('/login');
  });
});
