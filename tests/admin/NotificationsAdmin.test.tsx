/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import NotificationsAdmin from '@/app/admin/notifications/components/NotificationsAdmin';

vi.mock('@/app/actions/push', () => ({ sendAdminPushAction: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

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

describe('NotificationsAdmin sent and planned notifications (#515)', () => {
  const recipients = [{ memberId: 'm1', name: 'Julie Martin', devices: 1, topics: ['message' as const] }];

  it('lists the planned automatic push and the logged sends, with status, author and delivery', () => {
    render(
      <NotificationsAdmin
        {...base}
        recipients={recipients}
        notifications={[
          { id: 'p', status: 'planned', at: '2026-12-14T06:00:00Z', when: 'lun. 14 déc. 2026, 07:00', topic: 'sondage', title: 'Nouveau sondage', body: 'Sondage du week-end du 19 décembre, créé automatiquement.', url: '/sondage', by: 'Automatique', recipients: 4 },
          { id: 'a', status: 'sent', at: '2026-12-05T09:00:00Z', when: 'sam. 5 déc. 2026, 10:00', topic: 'message', title: 'Sortie annulée', body: 'Pluie', url: '/calendrier', by: 'Nico', recipients: 4, sent: 3, failed: 1, removed: 0 },
          { id: 'b', status: 'test', at: '2026-12-04T09:00:00Z', when: 'ven. 4 déc. 2026, 10:00', topic: 'message', title: 'Essai', body: 'x', url: '/', by: 'Nico', recipients: 1, sent: 1, failed: 0, removed: 0 },
          { id: 'c', status: 'sent', at: '2026-12-03T09:00:00Z', when: 'jeu. 3 déc. 2026, 10:00', topic: 'trace', title: 'Nouvelle trace', body: 'Boucle', url: '/traces/t1', by: 'Automatique', recipients: 2, sent: 0, failed: 2, removed: 0 },
        ]}
      />
    );

    const table = screen.getByRole('table', { name: 'Notifications envoyées et planifiées' });
    const planned = within(table).getByRole('row', { name: /14 déc/ });
    expect(within(planned).getByText('Planifiée')).toBeInTheDocument();
    expect(within(planned).getByText('Nouveau sondage', { selector: 'td' })).toBeInTheDocument();
    expect(within(planned).getByText('4 appareils abonnés aujourd’hui')).toBeInTheDocument();
    expect(within(planned).getByRole('rowheader').querySelector('time')).toHaveAttribute('dateTime', '2026-12-14T06:00:00Z');

    const sent = within(table).getByRole('row', { name: /sam. 5 déc/ });
    expect(within(sent).getByText('Envoyée')).toBeInTheDocument();
    expect(within(sent).getByText('Nico')).toBeInTheDocument();
    expect(within(sent).getByText('3 / 4 · 1 en échec')).toBeInTheDocument();

    expect(within(within(table).getByRole('row', { name: /ven. 4 déc/ })).getByText('Test')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /jeu. 3 déc/ })).getByText('Échec')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Notifications envoyées et planifiées' })).toHaveAttribute('tabindex', '0');
  });

  it('says so when nothing was sent or planned', () => {
    render(<NotificationsAdmin {...base} recipients={recipients} notifications={[]} />);
    expect(screen.getByText(/Aucun envoi pour l’instant/)).toBeInTheDocument();
  });
});
