import { afterEach, describe, expect, it, vi } from 'vitest';
import { chromeIntentUrl, isAndroidNonChromeBrowser, isWebNfcSupported } from '@/app/lib/web-nfc';

// Real user agents: the one of the #618 report, Chrome on Android, an iPhone.
const SAMSUNG =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/31.0 Chrome/148.0.0.0 Mobile Safari/537.36';
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
const EDGE_ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36 EdgA/158.0.0.0';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

class FakeReader {}

const browser = (userAgent: string, withReader = true): void => {
  vi.stubGlobal('window', { isSecureContext: true, ...(withReader ? { NDEFReader: FakeReader } : {}) });
  vi.stubGlobal('navigator', { userAgent });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isAndroidNonChromeBrowser', () => {
  it('spots Samsung Internet and other Chromium browsers on Android', () => {
    expect(isAndroidNonChromeBrowser(SAMSUNG)).toBe(true);
    expect(isAndroidNonChromeBrowser(EDGE_ANDROID)).toBe(true);
  });

  it('leaves Chrome on Android and the iPhone alone', () => {
    expect(isAndroidNonChromeBrowser(CHROME_ANDROID)).toBe(false);
    expect(isAndroidNonChromeBrowser(IPHONE)).toBe(false);
  });
});

describe('isWebNfcSupported', () => {
  it('is true on Chrome Android with NDEFReader', () => {
    browser(CHROME_ANDROID);
    expect(isWebNfcSupported()).toBe(true);
  });

  it('is false on Samsung Internet even though it exposes NDEFReader (#618)', () => {
    browser(SAMSUNG);
    expect(isWebNfcSupported()).toBe(false);
  });

  it('is false without NDEFReader', () => {
    browser(IPHONE, false);
    expect(isWebNfcSupported()).toBe(false);
  });
});

describe('chromeIntentUrl', () => {
  it('opens the same page, query included, in Chrome', () => {
    expect(chromeIntentUrl('https://blanmont.vercel.app/admin/members/m1/edit?x=1')).toBe(
      'intent://blanmont.vercel.app/admin/members/m1/edit?x=1#Intent;scheme=https;package=com.android.chrome;end'
    );
  });

  it('refuses what is not an http(s) link', () => {
    expect(chromeIntentUrl('javascript:alert(1)')).toBeNull();
    expect(chromeIntentUrl('not a url')).toBeNull();
  });
});
