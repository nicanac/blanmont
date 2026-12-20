import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnsafeUrlError, assertPublicUrl, isPrivateAddress, safeFetch } from '@/app/lib/safe-fetch';

const publicHost = async () => ['93.184.216.34'];

afterEach(() => vi.unstubAllGlobals());

describe('isPrivateAddress', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'])(
    'refuses %s',
    (address) => expect(isPrivateAddress(address)).toBe(true)
  );
  it.each(['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111'])('accepts %s', (address) =>
    expect(isPrivateAddress(address)).toBe(false)
  );
});

describe('assertPublicUrl', () => {
  it('refuses a public-looking name that resolves to a private address (rebinding)', async () => {
    await expect(assertPublicUrl('https://evil.example/x.gpx', async () => ['10.0.0.5'])).rejects.toBeInstanceOf(UnsafeUrlError);
  });
  it('refuses a name with one private answer among public ones', async () => {
    await expect(assertPublicUrl('https://evil.example/', async () => ['93.184.216.34', '127.0.0.1'])).rejects.toThrow();
  });
  it('refuses http, localhost and unresolved names', async () => {
    await expect(assertPublicUrl('http://example.com/', publicHost)).rejects.toThrow();
    await expect(assertPublicUrl('https://localhost/', publicHost)).rejects.toThrow();
    await expect(assertPublicUrl('https://nowhere.example/', async () => { throw new Error('ENOTFOUND'); })).rejects.toThrow();
  });
  it('accepts a public https host', async () => {
    await expect(assertPublicUrl('https://example.com/a.gpx', publicHost)).resolves.toBeUndefined();
  });
});

describe('safeFetch', () => {
  it('validates each redirect hop before requesting it', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data' } })
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(safeFetch('https://example.com/a', {}, publicHost)).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(fetchMock).toHaveBeenCalledTimes(1); // the metadata address was never requested
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('follows a safe redirect and returns the final response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: '/b' } }))
      .mockResolvedValueOnce(new Response('<gpx/>', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await safeFetch('https://example.com/a', {}, publicHost);
    expect(await res.text()).toBe('<gpx/>');
    expect(fetchMock.mock.calls[1][0]).toBe('https://example.com/b');
  });

  it('stops redirect loops', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/loop' } })));
    await expect(safeFetch('https://example.com/loop', {}, publicHost)).rejects.toThrow(/redirections/);
  });
});
