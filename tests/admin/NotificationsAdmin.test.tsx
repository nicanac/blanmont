/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import NotificationsAdmin from '@/app/admin/notifications/components/NotificationsAdmin';
import type { PushNotificationRecord } from '@/app/lib/push/history';

const mockSendAdminPushAction = vi.fn();
vi.mock('@/app/actions/push', () => ({
  sendAdminPushAction: (...args: unknown[]) => mockSendAdminPushAction(...args),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base = { configured: true, devices: 3, members: 2, messageDevices: 3 };

const sampleHistory: PushNotificationRecord[] = [
  {
    id: 'scheduled-weekend-poll-2026-12-19',
    topic: 'sondage',
    title: 'Nouveau sondage du week-end',
    body: 'Sondage du week-end du 19 décembre, créé automatiquement.',
    url: '/sondage',
    status: 'scheduled',
    kind: 'scheduled',
    at: '2026-12-14T06:00:00.000Z',
    recipients: 5,
    sent: 0,
    failed: 0,
    removed: 0,
    actor: 'Automatique',
    schedule: 'Chaque lundi · 06h00 UTC',
  },
  {
    id: 'p-manual',
    topic: 'message',
    title: 'Sortie annulée',
    body: 'Verglas annoncé demain matin.',
    url: '/calendrier',
    status: 'sent',
    kind: 'manual',
    at: '2026-12-06T18:00:00.000Z',
    recipients: 3,
    sent: 3,
    failed: 0,
    removed: 0,
    actor: 'Nicolas',
  },
  {
    id: 'p-test',
    topic: 'message',
    title: 'Test appareil',
    body: 'Vérification push',
    url: '/',
    status: 'sent',
    kind: 'test',
    at: '2026-12-05T12:00:00.000Z',
    recipients: 1,
    sent: 1,
    failed: 0,
    removed: 0,
    actor: 'Nicolas',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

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

describe('NotificationsAdmin sent and scheduled table (#515)', () => {
  it('lists sent, test, and scheduled notifications and filters them by status', () => {
    render(<NotificationsAdmin {...base} recipients={[]} notifications={sampleHistory} />);

    const table = screen.getByRole('table', { name: /notifications envoyées et programmées/i });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByText('Nouveau sondage du week-end')).toBeInTheDocument();
    expect(within(table).getByText('Chaque lundi · 06h00 UTC')).toBeInTheDocument();
    expect(within(table).getByText('Sortie annulée')).toBeInTheDocument();
    expect(within(table).getByText('3 / 3')).toBeInTheDocument();

    const filterGroup = screen.getByRole('group', { name: 'Filtrer les notifications' });
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Programmées 1' }));
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('Nouveau sondage du week-end')).toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Envoyées 1' }));
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('Sortie annulée')).toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Tests 1' }));
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('Test appareil')).toBeInTheDocument();
  });

  it('shows « Sans envoi » when the upcoming weekend poll already exists', () => {
    const skipped: PushNotificationRecord = {
      ...sampleHistory[0],
      status: 'skipped',
      body: 'Le sondage du week-end du 19 décembre existe déjà : rien ne partira.',
    };
    render(<NotificationsAdmin {...base} recipients={[]} notifications={[skipped]} />);
    const table = screen.getByRole('table', { name: /notifications envoyées et programmées/i });
    expect(within(table).getByText('Sans envoi')).toBeInTheDocument();
    expect(within(table).getByText(/existe déjà : rien ne partira/i)).toBeInTheDocument();
  });

  it('adds a newly sent test notification to the history table immediately', async () => {
    const newRecord: PushNotificationRecord = {
      id: 'p-live',
      topic: 'message',
      title: 'Nouveau test live',
      body: 'Message instantané',
      url: '/calendrier',
      status: 'sent',
      kind: 'test',
      at: '2026-12-07T08:00:00.000Z',
      recipients: 1,
      sent: 1,
      failed: 0,
      removed: 0,
      actor: 'Nicolas',
    };
    mockSendAdminPushAction.mockResolvedValue({
      success: true,
      result: { recipients: 1, sent: 1, removed: 0, failed: 0 },
      notification: newRecord,
    });

    render(<NotificationsAdmin {...base} recipients={[]} notifications={[sampleHistory[0]]} />);
    fireEvent.change(screen.getByLabelText(/titre/i), { target: { value: 'Nouveau test live' } });
    fireEvent.change(screen.getByLabelText(/message/i), { target: { value: 'Message instantané' } });
    fireEvent.click(screen.getByRole('button', { name: /m’envoyer un test/i }));

    await waitFor(() => {
      const table = screen.getByRole('table', { name: /notifications envoyées et programmées/i });
      expect(within(table).getByText('Nouveau test live')).toBeInTheDocument();
    });
  });
});
