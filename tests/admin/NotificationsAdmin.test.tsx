/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import NotificationsAdmin from '@/app/admin/notifications/components/NotificationsAdmin';

vi.mock('@/app/actions/push', () => ({ sendAdminPushAction: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base = { configured: true, devices: 3, members: 2, messageDevices: 3 };

describe('NotificationsAdmin recipients (#470)', () => {
  it('lists which members receive notifications, with devices and topics', () => {
    render(
      <NotificationsAdmin
        {...base}
        recipients={[
          { memberId: 'm1', name: 'Julie Martin', devices: 2, topics: ['message', 'sondage'] },
          { memberId: 'm2', name: 'Paul Durand', devices: 1, topics: [] },
        ]}
      />
    );

    const table = screen.getByRole('table', { name: /reçoivent les notifications/i });
    const julie = within(table).getByRole('row', { name: /Julie Martin/ });
    expect(within(julie).getByText('Messages du club · Nouveau sondage')).toBeInTheDocument();
    expect(within(julie).getByText('2')).toBeInTheDocument();
    expect(
      within(within(table).getByRole('row', { name: /Paul Durand/ })).getByText('—')
    ).toBeInTheDocument();
  });

  it('says so when nobody has turned notifications on', () => {
    render(
      <NotificationsAdmin {...base} devices={0} members={0} messageDevices={0} recipients={[]} />
    );
    expect(screen.getByText('Personne n’a encore activé les notifications.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
