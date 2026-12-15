import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/version/route';

describe('GET /api/version', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefers VERCEL_GIT_COMMIT_SHA and returns no-store headers', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abcdef1234567890');
    vi.stubEnv('BUILD_COMMIT_SHA', '9999999999');
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(body.buildId).toBe('abcdef1');
  });

  it('falls back to BUILD_COMMIT_SHA or SOURCE_COMMIT off Vercel', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    vi.stubEnv('BUILD_COMMIT_SHA', '1234567890abcdef');
    const res = GET();
    const body = await res.json();
    expect(body.buildId).toBe('1234567');
  });

  it('returns null buildId when no commit sha env is set', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    vi.stubEnv('BUILD_COMMIT_SHA', '');
    vi.stubEnv('SOURCE_COMMIT', '');
    const res = GET();
    const body = await res.json();
    expect(body.buildId).toBeNull();
  });
});
