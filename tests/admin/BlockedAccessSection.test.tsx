// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BlockedAccessSection from '@/app/admin/components/dashboard/sections/BlockedAccessSection';

describe('BlockedAccessSection (QG)', () => {
  it('names the member, says what they tried and leads to the page that gives a password', () => {
    render(
      <BlockedAccessSection
        members={[{ id: 'm1', name: 'Ana Test', requests: 2, failures: 1, lastTryAt: '2026-06-10T07:00:00.000Z' }]}
      />
    );
    expect(screen.getByRole('heading', { name: 'Bloqués à la connexion' })).toBeInTheDocument();
    expect(screen.getByText(/2 liens demandés · 1 connexion refusée · dernier essai le 10 juin/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Donner un mot de passe à Ana Test' })).toHaveAttribute(
      'href',
      '/admin/members/m1/reset-password'
    );
  });
});
