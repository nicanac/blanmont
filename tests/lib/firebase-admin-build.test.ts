import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';

describe('firebase admin build-phase guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns an empty no-op database during next build when no admin credentials exist', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY_B64', '');
    vi.stubEnv('FIREBASE_DATABASE_EMULATOR_HOST', '');

    const db = getAdminDatabase();
    const snap = await db.ref('traces').orderByKey().limitToFirst(5).once('value');
    expect(snap.exists()).toBe(false);
    expect(snap.val()).toBeNull();
  });

  it('recognizes FIREBASE_SERVICE_ACCOUNT_KEY_B64 in isAdminConfigured', () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_DATABASE_URL', '');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY_B64', Buffer.from('{}').toString('base64'));
    expect(isAdminConfigured()).toBe(true);
  });

  it('does not treat a bare database URL as configured', () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY', '');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_KEY_B64', '');
    vi.stubEnv('FIREBASE_DATABASE_EMULATOR_HOST', '');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://x.firebaseio.com');
    expect(isAdminConfigured()).toBe(false);
  });
});
