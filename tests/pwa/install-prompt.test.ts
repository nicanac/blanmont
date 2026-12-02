import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canInstallApp,
  installMode,
  isIosDevice,
  promptInstall,
  resetInstallPromptForTests,
  startInstallPromptCapture,
  subscribeInstallPrompt,
} from '@/app/lib/pwa/install-prompt';

/** Install-button state (docs/pwa.md): one-tap install, iPhone how-to, or nothing. */

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 16; SM-F966B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';

function fakeWindow({
  standalone = false,
  install,
  userAgent = ANDROID_UA,
  maxTouchPoints = 5,
  related,
  iosStandalone,
}: {
  standalone?: boolean;
  install?: () => Promise<unknown>;
  userAgent?: string;
  maxTouchPoints?: number;
  related?: () => Promise<Array<{ platform: string }>>;
  iosStandalone?: boolean;
} = {}) {
  const target = new EventTarget();
  const navigator: Record<string, unknown> = { userAgent, maxTouchPoints };
  if (install) navigator.install = install;
  if (related) navigator.getInstalledRelatedApps = related;
  if (iosStandalone !== undefined) navigator.standalone = iosStandalone;
  return Object.assign(target, {
    navigator,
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
    expect(installMode()).toBeNull();
    expect(canInstallApp()).toBe(false);
  });

  it('offers installation once Chrome says the app is installable, and keeps its mini-infobar away', () => {
    const win = fakeWindow();
    const listener = vi.fn();
    subscribeInstallPrompt(listener);
    startInstallPromptCapture(win);
    expect(installMode()).toBeNull();
    const event = installPromptEvent('accepted');
    win.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(installMode()).toBe('prompt');
    expect(listener).toHaveBeenCalled();
  });

  it('uses the single-use prompt once; a dismissed prompt hides the button until Chrome offers again', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    const event = installPromptEvent('dismissed');
    win.dispatchEvent(event);
    await expect(promptInstall(win)).resolves.toBe('dismissed');
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(installMode()).toBeNull();
    await expect(promptInstall(win)).resolves.toBe('unavailable');
    win.dispatchEvent(installPromptEvent('accepted'));
    expect(installMode()).toBe('prompt');
  });

  it('hides the button once installed, even if Chrome offers again', async () => {
    const win = fakeWindow();
    startInstallPromptCapture(win);
    win.dispatchEvent(installPromptEvent('accepted'));
    await expect(promptInstall(win)).resolves.toBe('accepted');
    win.dispatchEvent(installPromptEvent('accepted'));
    expect(installMode()).toBeNull();

    resetInstallPromptForTests();
    const other = fakeWindow();
    startInstallPromptCapture(other);
    other.dispatchEvent(installPromptEvent('accepted'));
    other.dispatchEvent(new Event('appinstalled'));
    expect(installMode()).toBeNull();
  });

  it('offers nothing when already running as the installed app', () => {
    const installed = fakeWindow({ standalone: true, install: async () => {} });
    startInstallPromptCapture(installed);
    installed.dispatchEvent(installPromptEvent('accepted'));
    expect(installMode()).toBeNull();

    resetInstallPromptForTests();
    startInstallPromptCapture(fakeWindow({ userAgent: IPHONE_UA, iosStandalone: true }));
    expect(installMode()).toBeNull();
  });

  it('prefers navigator.install() where the browser has it', async () => {
    const install = vi.fn(async () => {});
    const win = fakeWindow({ install });
    startInstallPromptCapture(win);
    expect(installMode()).toBe('prompt');
    install.mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'));
    await expect(promptInstall(win)).resolves.toBe('dismissed');
    install.mockRejectedValueOnce(new DOMException('no manifest id', 'DataError'));
    await expect(promptInstall(win)).resolves.toBe('unavailable');
    expect(installMode()).toBe('prompt');
    await expect(promptInstall(win)).resolves.toBe('accepted');
    expect(install).toHaveBeenCalledTimes(3);
    expect(installMode()).toBeNull();
  });

  it('hides the button when Chromium reports the app as installed on the device', async () => {
    const related = vi.fn(async () => [{ platform: 'webapp' }]);
    const listener = vi.fn();
    subscribeInstallPrompt(listener);
    startInstallPromptCapture(fakeWindow({ install: async () => {}, related }));
    expect(installMode()).toBe('prompt');
    await vi.waitFor(() => expect(installMode()).toBeNull());
    expect(listener).toHaveBeenCalled();
  });

  it('keeps the button when Chromium finds no installed app, or the check fails', async () => {
    startInstallPromptCapture(fakeWindow({ install: async () => {}, related: async () => [] }));
    await Promise.resolve();
    expect(installMode()).toBe('prompt');

    resetInstallPromptForTests();
    startInstallPromptCapture(
      fakeWindow({ install: async () => {}, related: async () => Promise.reject(new Error('blocked')) }),
    );
    await Promise.resolve();
    expect(installMode()).toBe('prompt');
  });

  it('on iPhone and iPad, with no install API, offers the how-to sheet', () => {
    startInstallPromptCapture(fakeWindow({ userAgent: IPHONE_UA }));
    expect(installMode()).toBe('ios');
    expect(canInstallApp()).toBe(false);

    resetInstallPromptForTests();
    startInstallPromptCapture(fakeWindow({ userAgent: IPAD_UA, maxTouchPoints: 5 }));
    expect(installMode()).toBe('ios');
  });

  it('offers nothing on a browser that cannot install (Firefox desktop)', () => {
    startInstallPromptCapture(fakeWindow({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0', maxTouchPoints: 0 }));
    expect(installMode()).toBeNull();
  });
});

describe('isIosDevice', () => {
  it.each([
    [IPHONE_UA, 5, true],
    [IPAD_UA, 5, true],
    [IPAD_UA, 0, false], // a real Mac
    [ANDROID_UA, 5, false],
  ])('%s with %i touch points → %s', (userAgent, maxTouchPoints, expected) => {
    expect(isIosDevice({ userAgent, maxTouchPoints })).toBe(expected);
  });
});
