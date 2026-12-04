/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminLayout from '@/app/admin/layout';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/retours' }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Julie' } }),
}));
vi.mock('@/app/admin/components/useMyAdminAccess', () => ({
  useMyAdminAccess: () => ({ all: true }),
}));
vi.mock('@/app/constants/admin-sections', () => ({ canOpenAdminPath: () => true }));
vi.mock('@/app/admin/components/AdminGuard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/app/admin/components/AdminTopbar', () => ({
  default: ({ isSidebarCollapsed }: { isSidebarCollapsed: boolean }) => (
    <div data-testid="topbar" data-collapsed={String(isSidebarCollapsed)} />
  ),
}));
vi.mock('@/app/admin/components/AdminHelpModal', () => ({ default: () => null }));
vi.mock('@/app/admin/components/AdminCommandPalette', () => ({ default: () => null }));

describe('Admin navigation rail (#466)', () => {
  beforeEach(() => localStorage.clear());

  it('starts collapsed to icons, opens on hover and closes when the pointer leaves', () => {
    render(<AdminLayout>page</AdminLayout>);
    const rail = screen.getByRole('complementary');

    expect(rail.className).toContain('md:w-[72px]');
    expect(screen.queryByText('Vue d’ensemble')).toBeNull();

    fireEvent.mouseEnter(rail);
    expect(rail.className).toContain('md:w-64');
    expect(screen.getByText(/Vue d.ensemble/i)).toBeInTheDocument();
    // The page does not shift: the content keeps the collapsed padding while the rail overlays it.
    expect(screen.getByTestId('topbar')).toHaveAttribute('data-collapsed', 'true');

    fireEvent.mouseLeave(rail);
    expect(rail.className).toContain('md:w-[72px]');
  });

  it('does not leave a stale item tooltip once the pointer has left the rail (#475)', () => {
    render(<AdminLayout>page</AdminLayout>);
    const rail = screen.getByRole('complementary');
    const link = rail.querySelector('nav a') as HTMLElement;
    const name = link.getAttribute('aria-label') as string;

    // Same pointer move: the rail opens (peek) and the item reports its hover with the still-collapsed closure.
    act(() => {
      fireEvent.mouseEnter(rail);
      fireEvent.mouseEnter(link);
    });
    fireEvent.mouseLeave(link); // ignored by the item once the rail is open
    fireEvent.mouseLeave(rail);

    expect(rail.className).toContain('md:w-[72px]');
    expect(screen.queryByText(name)).toBeNull();
  });

  it('stays open when the user pinned it open', async () => {
    localStorage.setItem('cc_admin_sidebar_collapsed', 'false');
    render(<AdminLayout>page</AdminLayout>);
    await vi.waitFor(() =>
      expect(screen.getByRole('complementary').className).toContain('md:w-64')
    );
  });
});
