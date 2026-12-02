/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import InstallAppButton from '@/app/components/pwa/InstallAppButton';
import { resetInstallPromptForTests, startInstallPromptCapture } from '@/app/lib/pwa/install-prompt';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

/** « Installer l'app » (docs/pwa.md): absent unless the browser can install the app. */

function fakeWindow() {
  return Object.assign(new EventTarget(), {
    navigator: {},
    matchMedia: () => ({ matches: false, addEventListener: vi.fn() }),
  }) as unknown as Window;
}

function offerInstall(win: Window, outcome: 'accepted' | 'dismissed') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
  act(() => {
    win.dispatchEvent(event);
  });
  return event;
}

afterEach(() => {
  resetInstallPromptForTests();
  vi.clearAllMocks();
});

describe('InstallAppButton', () => {
  it.each(['footer', 'pass'] as const)('renders nothing in the %s while the browser offers no install', (variant) => {
    const { container } = render(<InstallAppButton variant={variant} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('appears in the footer with its separator once the app is installable', () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    const { container } = render(<InstallAppButton variant="footer" />);
    offerInstall(win, 'accepted');
    expect(screen.getByRole('button', { name: 'Installer l’app' })).toBeInTheDocument();
    expect(container).toHaveTextContent('·');
  });

  it('opens the browser dialog on click and confirms the installation', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    render(<InstallAppButton variant="pass" />);
    const event = offerInstall(win, 'accepted');
    fireEvent.click(screen.getByRole('button', { name: 'Installer l’app sur ce téléphone' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('L’app Blanmont est installée sur cet appareil.'));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says nothing when the member dismisses the dialog', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    render(<InstallAppButton variant="pass" />);
    const event = offerInstall(win, 'dismissed');
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(event.prompt).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
