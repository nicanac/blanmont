/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const m = vi.hoisted(() => ({
  save: vi.fn(),
  remove: vi.fn(),
  topics: vi.fn(),
  client: {
    pushSupported: vi.fn(),
    needsIosInstall: vi.fn(),
    currentSubscription: vi.fn(),
    subscribeDevice: vi.fn(),
    unsubscribeDevice: vi.fn(),
  },
}));
vi.mock('@/app/actions/push', () => ({
  savePushSubscriptionAction: m.save,
  removePushSubscriptionAction: m.remove,
  getPushTopicsAction: m.topics,
}));
vi.mock('@/app/lib/push/client', () => m.client);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import PushSettings from '@/app/components/pwa/PushSettings';

const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  toJSON: () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    keys: { p256dh: 'p', auth: 'a' },
  }),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '1');
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub');
  vi.stubGlobal('Notification', { permission: 'default' });
  m.client.needsIosInstall.mockReturnValue(false);
  m.client.pushSupported.mockReturnValue(true);
  m.client.currentSubscription.mockResolvedValue(null);
  m.save.mockResolvedValue({ success: true });
});
afterEach(() => vi.unstubAllGlobals());

describe('PushSettings', () => {
  it('renders nothing while push is off', () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', '');
    const { container } = render(<PushSettings />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells an iPhone user in Safari to install the app first', async () => {
    m.client.needsIosInstall.mockReturnValue(true);
    render(<PushSettings />);
    expect(await screen.findByText(/Sur l’écran d’accueil/)).toBeInTheDocument();
  });

  it('explains how to unblock a refused permission', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' });
    render(<PushSettings />);
    expect(await screen.findByText(/bloquées pour ce site/)).toBeInTheDocument();
  });

  it('opts the device in with the chosen topics', async () => {
    m.client.subscribeDevice.mockResolvedValue(subscription);
    render(<PushSettings />);
    await userEvent.click(await screen.findByRole('switch', { name: /Nouvelle trace/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Activer sur cet appareil' }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        endpoint: subscription.endpoint,
        keys: { p256dh: 'p', auth: 'a' },
        topics: ['message', 'sondage', 'avis', 'prive'],
      })
    );
    expect(await screen.findByRole('button', { name: 'Désactiver' })).toBeInTheDocument();
  });

  it('shows a refused prompt as blocked and saves nothing', async () => {
    m.client.subscribeDevice.mockResolvedValue(null);
    render(<PushSettings />);
    await userEvent.click(await screen.findByRole('button', { name: 'Activer sur cet appareil' }));
    expect(await screen.findByText(/bloquées pour ce site/)).toBeInTheDocument();
    expect(m.save).not.toHaveBeenCalled();
  });

  it('loads the topics saved for this device and turns it off', async () => {
    m.client.currentSubscription.mockResolvedValue(subscription);
    m.topics.mockResolvedValue(['trace']);
    m.client.unsubscribeDevice.mockResolvedValue(subscription.endpoint);
    render(<PushSettings />);
    expect(await screen.findByRole('switch', { name: /Nouvelle trace/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Nouveau sondage/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Désactiver' }));
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith(subscription.endpoint));
    expect(
      await screen.findByRole('button', { name: 'Activer sur cet appareil' })
    ).toBeInTheDocument();
  });
});
