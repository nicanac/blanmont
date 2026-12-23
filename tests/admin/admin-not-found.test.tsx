/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AdminNotFound from '@/app/admin/not-found';

describe('unknown back-office page', () => {
  it('says so with a way back to the dashboard', () => {
    render(<AdminNotFound />);
    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Retour au tableau de bord/ })).toHaveAttribute('href', '/admin');
  });
});
