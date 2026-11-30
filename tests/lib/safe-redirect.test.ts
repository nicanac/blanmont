import { describe, it, expect } from 'vitest';
import { safeRedirectPath, loginUrlFor } from '@/app/lib/auth/safe-redirect';

describe('safeRedirectPath', () => {
  it('keeps same-origin relative paths, with query and hash', () => {
    expect(safeRedirectPath('/profile')).toBe('/profile');
    expect(safeRedirectPath('/leaderboard?year=2026')).toBe('/leaderboard?year=2026');
    expect(safeRedirectPath('/profile/commandes#top')).toBe('/profile/commandes#top');
  });

  it('falls back to home when empty or missing', () => {
    expect(safeRedirectPath(null)).toBe('/');
    expect(safeRedirectPath(undefined)).toBe('/');
    expect(safeRedirectPath('')).toBe('/');
  });

  it.each([
    'https://evil.example/phish',
    'http://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    'javascript:alert(1)',
    'profile',
    ' /profile',
  ])('rejects %j', (value) => {
    expect(safeRedirectPath(value)).toBe('/');
  });

  it('uses the given fallback', () => {
    expect(safeRedirectPath('//evil.example', '/profile')).toBe('/profile');
  });
});

describe('loginUrlFor', () => {
  it('encodes the target', () => {
    expect(loginUrlFor('/profile')).toBe('/login?redirect=%2Fprofile');
  });
});
