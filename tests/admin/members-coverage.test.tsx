// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { membersCoverage, cotisationSegments } from '@/app/admin/members/cotisation-split';
import MembersCoverageBar from '@/app/admin/members/components/MembersCoverageBar';

// The fixtures are paid for 2026: read them in 2026, whatever the day the suite runs.
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T10:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const members = [
  { cotisation2026Status: 'paid', iceContactPhone: '+32 470', badge: { epoch: 1 }, tagEpoch: 1 },
  { cotisation2026Status: 'paid', iceContactPhone: '', badge: { epoch: 0 }, tagEpoch: 1 },
  { cotisation2026Status: 'pending', iceContactPhone: '+32 471' },
  { cotisation2026Status: undefined },
  { cotisation2026Status: 'exempt', badge: {} },
  { cotisation2026Status: 'honorary' },
];

describe('membersCoverage', () => {
  it('puts every member in one cotisation share and counts ICE and live badges', () => {
    const c = membersCoverage(members);
    expect(c).toEqual({ total: 6, paid: 2, pending: 2, honorary: 1, exempt: 1, withIce: 2, withBadge: 2 });
    expect(c.paid + c.pending + c.honorary + c.exempt).toBe(c.total);
  });

  it('labels the shares in French, settled first, still to pay last', () => {
    expect(cotisationSegments(membersCoverage(members)).map((s) => s.label)).toEqual([
      'À jour',
      'Membre d’honneur',
      'Non affilié',
      'En attente',
    ]);
  });
});

describe('MembersCoverageBar', () => {
  it('reads the cotisation split and the ICE / NFC coverage', () => {
    render(<MembersCoverageBar coverage={membersCoverage(members)} />);
    expect(
      screen.getByRole('img', {
        name: 'Cotisations : À jour 2 (33 %), Membre d’honneur 1 (17 %), Non affilié 1 (17 %), En attente 2 (33 %)',
      })
    ).toBeInTheDocument();
    const ice = screen.getByRole('progressbar', { name: 'Contacts ICE' });
    expect(ice).toHaveAttribute('aria-valuetext', '2 sur 6 membres');
    expect(screen.getByRole('progressbar', { name: 'Badges NFC' })).toHaveAttribute('aria-valuenow', '2');
  });

  it('draws nothing for an empty directory', () => {
    const { container } = render(<MembersCoverageBar coverage={membersCoverage([])} />);
    expect(container.firstChild).toBeNull();
  });
});
