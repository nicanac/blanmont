/**
 * GPX helpers of the server-side trace resolver
 * (`trace-route.ts`): URL guard and capped download. Server only (Node `net`).
 */
import * as net from 'net';
import { isKomootUrl, isWebPageUrl } from './urlUtils';

export { isKomootUrl, isWebPageUrl };

// The pure parsing half lives in gpx-parse.ts, which client components can import
// (this module needs Node's `net` for the URL guard).
export * from './gpx-parse';

/** Largest GPX (or Garmin embed page) read into memory. */
export const MAX_GPX_BYTES = 10 * 1024 * 1024;

/** SSRF guard: only public https hosts (no loopback, private ranges or cloud metadata). */
export function isAllowedGpxUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '::' ||
      hostname === '169.254.169.254'
    ) {
      return false;
    }

    if (net.isIPv4(hostname)) {
      const parts = hostname.split('.').map(Number);
      if (
        parts[0] === 10 ||
        parts[0] === 127 ||
        parts[0] === 0 ||
        parts[0] >= 224 ||
        (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
        (parts[0] === 169 && parts[1] === 254) ||
        (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
        (parts[0] === 192 && parts[1] === 168)
      ) {
        return false;
      }
    }
    if (net.isIPv6(hostname)) {
      if (
        /^f[cd]/i.test(hostname) ||
        /^fe[89ab]/i.test(hostname) ||
        /^::ffff:/i.test(hostname) ||
        hostname === '::1'
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads a fetch response as text, stopping past `maxBytes`.
 * Returns null when the body (announced or streamed) is too large.
 */
export async function readTextCapped(
  res: Response,
  maxBytes = MAX_GPX_BYTES
): Promise<string | null> {
  const contentLength = res.headers?.get?.('content-length');
  if (contentLength && parseInt(contentLength, 10) > maxBytes) return null;

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    return text.length > maxBytes ? null : text;
  }

  let text = '';
  let loaded = 0;
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    loaded += value.length;
    if (loaded > maxBytes) {
      reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}
