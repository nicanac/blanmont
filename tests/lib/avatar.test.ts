import { describe, it, expect } from 'vitest';
import { avatarUrlOrDefault, DEFAULT_AVATAR_URL, isRealPhotoUrl, memberInitials, withLivePhotos } from '@/app/lib/avatar';

describe('avatars', () => {
  it('maps the dead .png default and empty values to the existing svg (#334)', () => {
    expect(DEFAULT_AVATAR_URL).toBe('/images/default-avatar.svg');
    expect(avatarUrlOrDefault('/images/default-avatar.png')).toBe(DEFAULT_AVATAR_URL);
    expect(avatarUrlOrDefault(undefined)).toBe(DEFAULT_AVATAR_URL);
    expect(avatarUrlOrDefault('https://res.cloudinary.com/x/image/upload/v1/a.jpg')).toBe(
      'https://res.cloudinary.com/x/image/upload/v1/a.jpg'
    );
  });
  it('tells a real photo from a placeholder', () => {
    expect(isRealPhotoUrl('https://placehold.co/100')).toBe(false);
    expect(isRealPhotoUrl('/images/default-avatar.svg')).toBe(false);
    expect(isRealPhotoUrl('https://example.org/me.jpg')).toBe(true);
  });
  it('replaces a stale stored photo by the member\'s current one', () => {
    const rows = [
      { memberId: 'a', memberPhotoUrl: '/images/default-avatar.svg' },
      { memberId: 'b', memberPhotoUrl: 'https://example.org/old.jpg' },
      { memberId: 'gone', memberPhotoUrl: 'https://example.org/kept.jpg' },
      { memberId: 'c' },
    ];
    const members = [
      { id: 'a', photoUrl: 'https://example.org/a.jpg' },
      { id: 'b' },
      { id: 'c', photoUrl: 'https://example.org/c.jpg' },
    ];
    expect(withLivePhotos(rows, members).map((r) => r.memberPhotoUrl)).toEqual([
      'https://example.org/a.jpg',
      undefined,
      'https://example.org/kept.jpg',
      'https://example.org/c.jpg',
    ]);
  });
  it('builds initials', () => {
    expect(memberInitials('Julie Renard')).toBe('JR');
    expect(memberInitials('Julie')).toBe('JU');
    expect(memberInitials('')).toBe('CC');
  });
});
