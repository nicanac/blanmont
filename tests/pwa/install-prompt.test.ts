import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canInstallApp,
  promptInstall,
  resetInstallPromptForTests,
  startInstallPromptCapture,
  subscribeInstallPrompt,
} from '@/app/lib/pwa/install-prompt';

/** Install-button state (docs/pwa.md): beforeinstallprompt and the Web Install API. */

function fakeWindow({ standalone = false, install }: { standalone?: boolean; install?: () => Promise<unknown> } = {}) {
  const target = new EventTarget();
  return Object.assign(target, {
    navigator: install ? { install } : {},
    matchMedia: () => ({ matches: standalone, addEventListener: vi.fn() }),
  }) as unknown as Window;
}

function installPromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  return Object.assign(event, {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
}

afterEach(() => {
  resetInstallPromptForTests();
});

describe('install prompt capture', () => {
  it('offers nothing until capture starts (PWA flag off)', () => {
    expect(canInstallApp()).toBe(false);
  });

  it('offers installation once Chrome says the app is installable, and keeps its mini-infobar away', () => {
    const win = fakeWindow();
    const listener = vi.fn();
    subscribeInstallPrompt(listener);
    startInstallPromptCapture(win);
    expect(canInstallApp()).toBe(false);
    const event = installPromptEvent('accepted');
    win.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(canInstallApp()).toBe(true);
    expect(listener).toHaveBeenCalled();
  });

  it('uses the single-use prompt once, then hides the button', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    const event = installPromptEvent('dismissed');
    win.dispatchEvent(event);
    await expect(promptInstall(win)).resolves.toBe('dismissed');
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(canInstallApp()).toBe(false);
    await expect(promptInstall(win)).resolves.toBe('unavailable');
  });

  it('hides the button once installed or when already running as the installed app', () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    win.dispatchEvent(installPromptEvent('accepted'));
    win.dispatchEvent(new Event('appinstalled'));
    expect(canInstallApp()).toBe(false);

    resetInstallPromptForTests();
    const installed = fakeWindow({ standalone: true });
    startInstallPromptCapture(installed);
    installed.dispatchEvent(installPromptEvent('accepted'));
    expect(canInstallApp()).toBe(false);
  });

  it('prefers navigator.install() where the browser has it', async () => {
    const install = vi.fn(async () => {});
    const win = fakeWindow({ install });
    startInstallPromptCapture(win);
    expect(canInstallApp()).toBe(true);
    await expect(promptInstall(win)).resolves.toBe('accepted');
    expect(install).toHaveBeenCalledOnce();

    install.mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'));
    await expect(promptInstall(win)).resolves.toBe('dismissed');
    install.mockRejectedValueOnce(new DOMException('no manifest id', 'DataError'));
    await expect(promptInstall(win)).resolves.toBe('unavailable');
  });
});
