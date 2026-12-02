/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import InstallAppButton from '@/app/components/pwa/InstallAppButton';
import { resetInstallPromptForTests, startInstallPromptCapture } from '@/app/lib/pwa/install-prompt';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

/** « Installer l'app » (docs/pwa.md): absent unless there is something to offer. */

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';

beforeAll(() => {
  // jsdom has no modal dialogs: enough of showModal()/close() for the sheet.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

function fakeWindow(userAgent = 'Mozilla/5.0 (Linux; Android 16) Chrome/158.0 Mobile') {
  return Object.assign(new EventTarget(), {
    navigator: { userAgent, maxTouchPoints: 5 },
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
  it.each(['nav', 'footer', 'pass'] as const)('renders nothing in the %s while there is nothing to offer', (variant) => {
    const { container } = render(<InstallAppButton variant={variant} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('nav: an icon button named « Installer l’app » once the app is installable', () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    render(<InstallAppButton variant="nav" />);
    offerInstall(win, 'accepted');
    const button = screen.getByRole('button', { name: 'Installer l’app' });
    expect(button).toHaveAttribute('title', 'Installer l’app');
  });

  it('footer: appears with its separator once the app is installable', () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    const { container } = render(<InstallAppButton variant="footer" />);
    offerInstall(win, 'accepted');
    expect(screen.getByRole('button', { name: 'Installer l’app' })).toBeInTheDocument();
    expect(container).toHaveTextContent('·');
  });

  it('opens the browser dialog on click, confirms, then disappears', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    render(<InstallAppButton variant="nav" />);
    const event = offerInstall(win, 'accepted');
    fireEvent.click(screen.getByRole('button', { name: 'Installer l’app' }));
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

  it('iPhone: the nav button opens the « Sur l’écran d’accueil » how-to, closed by « Compris »', () => {
    startInstallPromptCapture(fakeWindow(IPHONE_UA));
    render(<InstallAppButton variant="nav" />);
    fireEvent.click(screen.getByRole('button', { name: 'Installer l’app' }));
    const sheet = screen.getByRole('dialog', { name: 'Installer l’app Blanmont' });
    expect(sheet).toHaveAttribute('open');
    expect(sheet).toHaveAttribute('closedby', 'any');
    expect(sheet).toHaveTextContent('Partager');
    expect(sheet).toHaveTextContent('« Sur l’écran d’accueil »');
    expect(screen.getByRole('button', { name: 'Compris' })).toHaveAttribute('type', 'submit');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('iPhone: the pass tip adds no button (its text already explains the share sheet)', () => {
    startInstallPromptCapture(fakeWindow(IPHONE_UA));
    const { container } = render(<InstallAppButton variant="pass" />);
    expect(container).toBeEmptyDOMElement();
  });
});
