import { describe, it, expect } from 'vitest';
import { avatarUrlOrDefault, DEFAULT_AVATAR_URL, isRealPhotoUrl, memberInitials } from '@/app/lib/avatar';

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
  it('builds initials', () => {
    expect(memberInitials('Julie Renard')).toBe('JR');
    expect(memberInitials('Julie')).toBe('JU');
    expect(memberInitials('')).toBe('CC');
  });
});
