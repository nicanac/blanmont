/**
 * Server-side fetch of a URL typed or stored by a user (GPX links, Komoot/Garmin pages): the
 * SSRF-safe way. Every hop is checked BEFORE it is requested:
 *  - the URL passes the https/public-host guard (`isAllowedGpxUrl`),
 *  - its host resolves only to public addresses (a name pointing at 10.x, 127.x, 169.254.x… is refused),
 *  - redirects are followed by hand (`redirect: 'manual'`, at most MAX_HOPS), each target re-checked.
 * Server only (Node `dns`, `net`).
 *
 * Limit: the name is resolved once here and once by fetch, so a DNS server that answers differently
 * to the second query (rebinding) is not stopped; the VPS network rules are the second line.
 */
import { lookup } from 'node:dns/promises';
import * as net from 'node:net';
import { isAllowedGpxUrl } from './gpx-track';

const MAX_HOPS = 5;

export class UnsafeUrlError extends Error {
  constructor(message = 'URL non autorisée.') {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

/** True for loopback, private, link-local, CGNAT, multicast and mapped addresses. */
export function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    return (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('::ffff:') ||
      /^f[cd]/.test(lower) ||
      /^fe[89ab]/.test(lower)
    );
  }
  return true; // not an address at all: refuse
}

export type HostResolver = (hostname: string) => Promise<string[]>;

const defaultResolver: HostResolver = async (hostname) =>
  (await lookup(hostname, { all: true })).map((entry) => entry.address);

/** Throws UnsafeUrlError unless `url` is an allowed https URL whose host resolves to public addresses only. */
export async function assertPublicUrl(url: string, resolve: HostResolver = defaultResolver): Promise<void> {
  if (!isAllowedGpxUrl(url)) throw new UnsafeUrlError();
  const hostname = new URL(url).hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(hostname) ? [hostname] : await resolve(hostname).catch(() => []);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new UnsafeUrlError();
}

/** `fetch` that validates the URL and every redirect hop first; throws UnsafeUrlError when one is refused. */
export async function safeFetch(
  url: string,
  init: Omit<RequestInit, 'redirect'> = {},
  resolve: HostResolver = defaultResolver
): Promise<Response> {
  let current = url;
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    await assertPublicUrl(current, resolve);
    const res = await fetch(current, { ...init, redirect: 'manual' });
    if (res.status < 300 || res.status >= 400) return res;
    const location = res.headers.get('location');
    if (!location) return res;
    await res.body?.cancel().catch(() => {});
    current = new URL(location, current).toString();
  }
  throw new UnsafeUrlError('Trop de redirections.');
}
