/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/lib/auth/session', () => ({
  getSessionUser: vi.fn(async () => ({ id: 'm1', name: 'Membre', role: ['Member'], isAdmin: false })),
}));
vi.mock('@/app/lib/feedback/access', () => ({ isFeedbackReviewer: () => false }));
vi.mock('@/app/components/feedback/reports/ReportsBoard', () => ({ default: () => <p>board</p> }));

import RetoursPage from '@/app/retours/page';

describe('/retours for a member', () => {
  it('explains the refusal under the usual page header', async () => {
    render(await RetoursPage());
    expect(screen.getByRole('heading', { level: 1, name: 'Accès réservé' })).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Retours/)).toBeInTheDocument();
    expect(screen.queryByText('board')).not.toBeInTheDocument();
  });
});
