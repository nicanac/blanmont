import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyNfcUrl } from '@/app/lib/web-nfc';
import { buildPointageTagUrl } from '@/app/lib/pointage-tag';

const SIG = 'WC7Hbf-ZHSJ7wcPWPDi92Q';
const URL_OK = buildPointageTagUrl('https://blanmont.vercel.app', 'member_1', SIG);

const record = (url: string) => {
  const bytes = new TextEncoder().encode(url);
  return { recordType: 'url', data: new DataView(bytes.buffer) };
};

let reader: { onreading?: (e: unknown) => void; onreadingerror?: () => void; scan: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.useFakeTimers();
  reader = { scan: vi.fn().mockResolvedValue(undefined) };
  class FakeReader {
    constructor() {
      return reader as never;
    }
  }
  vi.stubGlobal('window', { isSecureContext: true, NDEFReader: FakeReader });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('verifyNfcUrl', () => {
  it('is true when the tag reads back the same member and signature', async () => {
    const result = verifyNfcUrl(URL_OK);
    reader.onreading?.({ message: { records: [record(URL_OK)] } });
    expect(await result).toBe(true);
  });

  it('ignores the origin: only the member and the signature count', async () => {
    const result = verifyNfcUrl(URL_OK);
    reader.onreading?.({ message: { records: [record(buildPointageTagUrl('https://blanmont.be', 'member_1', SIG))] } });
    expect(await result).toBe(true);
  });

  it('is false for another signature, another member or a foreign record', async () => {
    for (const other of [buildPointageTagUrl('https://x.test', 'member_1', 'A'.repeat(22)), buildPointageTagUrl('https://x.test', 'member_2', SIG), 'https://example.org/']) {
      const result = verifyNfcUrl(URL_OK);
      reader.onreading?.({ message: { records: [record(other)] } });
      expect(await result).toBe(false);
    }
  });

  it('is false when the tag is unreadable, the scan cannot start, or nothing is read in time', async () => {
    const unreadable = verifyNfcUrl(URL_OK);
    reader.onreadingerror?.();
    expect(await unreadable).toBe(false);

    reader.scan.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    expect(await verifyNfcUrl(URL_OK)).toBe(false);

    const silent = verifyNfcUrl(URL_OK, 4000);
    await vi.advanceTimersByTimeAsync(4001);
    expect(await silent).toBe(false);
  });

  it('is false without Web NFC or for a url that is not a pointage link', async () => {
    expect(await verifyNfcUrl('https://example.org/')).toBe(false);
    vi.stubGlobal('window', { isSecureContext: true });
    expect(await verifyNfcUrl(URL_OK)).toBe(false);
  });
});
