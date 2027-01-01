import { describe, it, expect } from 'vitest';
import { safeRedirectPath, loginUrlFor, loginUrlFrom, redirectFromContinueUrl } from '@/app/lib/auth/safe-redirect';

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

describe('loginUrlFrom (« Se connecter » of the header)', () => {
  it('comes back to the page being read', () => {
    expect(loginUrlFrom('/sondage')).toBe('/login?redirect=%2Fsondage');
    expect(loginUrlFrom('/mon-tableau')).toBe('/login?redirect=%2Fmon-tableau');
  });

  it.each([null, undefined, '', '/', '/login', '/login/forgot-password', '/auth/action', '/rejoindre'])(
    'ends on the home page from %j',
    (path) => {
      expect(loginUrlFrom(path)).toBe('/login');
    }
  );
});

describe('redirectFromContinueUrl (/auth/action)', () => {
  it('reads the page the member was heading for', () => {
    expect(redirectFromContinueUrl('https://club.example/login?redirect=%2Fsondage')).toBe('/sondage');
    expect(redirectFromContinueUrl('https://club.example/login?motdepasse=choisi&redirect=%2Fsondage')).toBe('/sondage');
  });

  it.each([
    null,
    '',
    'not a url',
    'https://club.example/login',
    'https://evil.example/phish?redirect=%2Fsondage',
    'https://club.example/login?redirect=https%3A%2F%2Fevil.example',
    'https://club.example/login?redirect=%2F%2Fevil.example',
  ])('ends on the home page for %j', (value) => {
    expect(redirectFromContinueUrl(value)).toBe('/');
  });
});
