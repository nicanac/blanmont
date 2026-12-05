// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminHeaderActions from '@/app/admin/components/AdminHeaderActions';
import DashboardTutorialButton from '@/app/admin/components/DashboardTutorialButton';

vi.mock('@/app/admin/components/tours/adminTours', () => ({
  useAdminTours: () => ({ startDashboardTour: vi.fn() }),
}));
vi.mock('@/app/admin/components/DashboardTutorialModal', () => ({ default: () => null }));

// The guide is a desktop tool: on phones its icon button only takes a slot of the action row.
describe('tutorial buttons on phones', () => {
  it('hides the page guide button below the sm breakpoint', () => {
    render(<AdminHeaderActions onOpenTutorial={() => {}} tutorialLabel="Guide de la page" />);
    expect(screen.getByRole('button', { name: 'Guide de la page' }).className).toContain('max-sm:hidden');
  });

  it('hides the dashboard guide button below the sm breakpoint', () => {
    render(<DashboardTutorialButton />);
    expect(
      screen.getByRole('button', { name: 'Ouvrir le guide du Quartier Général' }).className
    ).toContain('max-sm:hidden');
  });
});
