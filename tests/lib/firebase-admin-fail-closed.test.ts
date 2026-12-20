import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Production must not boot the Admin SDK without a service account (it would silently use the host's
 * Google identity, or none). The SDK is mocked here: the point is whether `initializeApp` is reached.
 */
const initializeApp = vi.fn((options?: unknown) => ({ name: '[DEFAULT]', options }));
const cert = vi.fn((account: unknown) => ({ account }));
vi.mock('firebase-admin/app', () => ({
  initializeApp: (options?: unknown) => initializeApp(options),
  getApps: () => [],
  cert: (account: unknown) => cert(account),
}));

import { getAdminApp } from '@/app/lib/firebase/admin';

const SERVICE_ACCOUNT = JSON.stringify({ project_id: 'blanmont-test', client_email: 'sa@blanmont-test.iam', private_key: 'k\\nk' });

function env(values: Record<string, string>): void {
  const clean: Record<string, string> = {
    NODE_ENV: 'production',
    NEXT_PHASE: '',
    NEXT_PUBLIC_FIREBASE_DATABASE_URL: 'https://blanmont-test-default-rtdb.firebaseio.com',
    FIREBASE_SERVICE_ACCOUNT_KEY: '',
    FIREBASE_SERVICE_ACCOUNT_KEY_B64: '',
    FIREBASE_DATABASE_EMULATOR_HOST: '',
  };
  for (const [key, value] of Object.entries({ ...clean, ...values })) vi.stubEnv(key, value);
}

describe('getAdminApp fails closed in production', () => {
  beforeEach(() => {
    initializeApp.mockClear();
    cert.mockClear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('throws when a database is configured but no service account is', () => {
    env({});
    expect(() => getAdminApp()).toThrow(/refusing to start/);
    expect(initializeApp).not.toHaveBeenCalled();
  });

  it('throws when the service account is unreadable instead of falling back to no credential', () => {
    env({ FIREBASE_SERVICE_ACCOUNT_KEY: '{not json' });
    expect(() => getAdminApp()).toThrow(/refusing to start/);
    expect(initializeApp).not.toHaveBeenCalled();
  });

  it('never prints the start of an unreadable key', () => {
    env({ FIREBASE_SERVICE_ACCOUNT_KEY: '{"private_key": "-----BEGIN SECRET' });
    expect(() => getAdminApp()).toThrow();
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain('BEGIN SECRET');
  });

  it('boots with the service account (plain or base64)', () => {
    env({ FIREBASE_SERVICE_ACCOUNT_KEY: SERVICE_ACCOUNT });
    getAdminApp();
    env({ FIREBASE_SERVICE_ACCOUNT_KEY: '', FIREBASE_SERVICE_ACCOUNT_KEY_B64: Buffer.from(SERVICE_ACCOUNT).toString('base64') });
    getAdminApp();
    expect(cert).toHaveBeenCalledTimes(2);
    expect(initializeApp).toHaveBeenCalledTimes(2);
    expect(initializeApp.mock.calls[0][0]).toMatchObject({ credential: expect.anything() });
  });

  it('still allows the credential-less app during next build and with the emulator', () => {
    env({ NEXT_PHASE: 'phase-production-build' });
    expect(() => getAdminApp()).not.toThrow();
    env({ FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:9000' });
    expect(() => getAdminApp()).not.toThrow();
    expect(initializeApp).toHaveBeenCalledTimes(2);
  });

  it('still allows it when no database is configured (sample-data mode)', () => {
    env({ NEXT_PUBLIC_FIREBASE_DATABASE_URL: '' });
    expect(() => getAdminApp()).not.toThrow();
  });

  it('keeps the credential-less app in development and tests', () => {
    env({ NODE_ENV: 'development' });
    expect(() => getAdminApp()).not.toThrow();
    env({ NODE_ENV: 'test' });
    expect(() => getAdminApp()).not.toThrow();
  });
});
