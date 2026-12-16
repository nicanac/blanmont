import { parsePointageTagUrl, tagFromNdefRecords, type NdefRecordLike } from './pointage-tag';

/**
 * Web NFC (`NDEFReader`), the part this app uses. Chrome on Android only, over HTTPS, and only
 * tags: a phone cannot act as a tag, and iOS has no Web NFC (an iPhone XS or later still opens a
 * tag's URL by itself). The DOM lib has no NFC types, so they are declared here.
 */

interface NdefReadingEvent extends Event {
  serialNumber: string;
  message: { records: ReadonlyArray<NdefRecordLike> };
}

interface NdefReaderInstance extends EventTarget {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(
    message: { records: Array<{ recordType: string; data: string }> },
    options?: { overwrite?: boolean; signal?: AbortSignal }
  ): Promise<void>;
  onreading: ((event: NdefReadingEvent) => void) | null;
  onreadingerror: ((event: Event) => void) | null;
}

type NdefReaderConstructor = new () => NdefReaderInstance;

function readerConstructor(): NdefReaderConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { NDEFReader?: NdefReaderConstructor }).NDEFReader;
  return typeof ctor === 'function' ? ctor : null;
}

/**
 * Android browsers built on Chromium that expose `NDEFReader` but never reach the tag: the write
 * waits forever (Samsung Internet, #618). Only Chrome itself writes tags.
 */
const NON_CHROME_ANDROID_BROWSER = /SamsungBrowser|EdgA|OPR\/|OPX\/|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|Vivaldi|DuckDuckGo/;

function userAgent(): string {
  return typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
}

/** An Android browser other than Chrome: it cannot write tags, Chrome on the same phone can. */
export function isAndroidNonChromeBrowser(ua: string = userAgent()): boolean {
  return /Android/.test(ua) && NON_CHROME_ANDROID_BROWSER.test(ua);
}

/** Web NFC is there, the page may use it (secure context) and the browser really reaches tags. */
export function isWebNfcSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    readerConstructor() !== null &&
    !isAndroidNonChromeBrowser()
  );
}

/**
 * Android link that opens `href` in Chrome from another browser (an intent URL). `null` for a
 * link that is not http(s).
 */
export function chromeIntentUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const scheme = url.protocol.slice(0, -1);
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${scheme};package=com.android.chrome;end`;
}

/** Why a Web NFC call failed, in the words shown to the user. */
export function nfcErrorMessage(error: unknown): string {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return 'Accès au NFC refusé. Autorisez le NFC pour ce site dans les réglages de Chrome.';
    case 'NotSupportedError':
      return 'NFC indisponible. Activez le NFC dans les réglages du téléphone.';
    case 'NotReadableError':
      return 'Étiquette illisible. Approchez-la du dos du téléphone, sans bouger.';
    case 'NetworkError':
      return 'Écriture impossible. L’étiquette est peut-être protégée en écriture ou trop petite.';
    case 'AbortError':
      return 'Opération annulée.';
    default:
      return 'Le NFC a échoué. Réessayez, ou utilisez le QR code.';
  }
}

/**
 * Starts a continuous scan: `onReading` runs for every tag tapped until `signal` aborts.
 * Resolves once the scan is running (the permission prompt, if any, has been answered).
 * Rejects with the Web NFC error when it cannot start.
 */
export async function startNfcScan(
  handlers: {
    onReading: (records: ReadonlyArray<NdefRecordLike>) => void;
    onUnreadable: () => void;
  },
  signal: AbortSignal
): Promise<void> {
  const Reader = readerConstructor();
  if (!Reader) throw new DOMException('Web NFC unavailable', 'NotSupportedError');
  const reader = new Reader();
  reader.onreading = (event) => handlers.onReading(event.message.records);
  reader.onreadingerror = () => handlers.onUnreadable();
  await reader.scan({ signal });
}

/**
 * Right after a write the tag is still against the phone: reads it back and says whether it holds the
 * same member and signature as `url`. False when it reads something else, cannot be read, or nothing
 * is read within `timeoutMs` (some phones need the tag moved away and back before a scan sees it).
 */
export async function verifyNfcUrl(url: string, timeoutMs = 4000): Promise<boolean> {
  const Reader = readerConstructor();
  const wanted = parsePointageTagUrl(url);
  if (!Reader || !wanted) return false;
  const controller = new AbortController();
  const reader = new Reader();
  return new Promise<boolean>((resolve) => {
    const finish = (ok: boolean): void => {
      clearTimeout(timer);
      controller.abort();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    reader.onreading = (event) => {
      const read = tagFromNdefRecords(event.message.records);
      finish(read?.memberId === wanted.memberId && read?.sig === wanted.sig);
    };
    reader.onreadingerror = () => finish(false);
    reader.scan({ signal: controller.signal }).catch(() => finish(false));
  });
}

/** Writes one URL record on the tag that is tapped next (replacing its content). */
export async function writeNfcUrl(url: string, signal: AbortSignal): Promise<void> {
  const Reader = readerConstructor();
  if (!Reader) throw new DOMException('Web NFC unavailable', 'NotSupportedError');
  await new Reader().write({ records: [{ recordType: 'url', data: url }] }, { overwrite: true, signal });
}
