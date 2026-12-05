import { describe, it, expect } from 'vitest';
import { profileCompleteness } from '@/app/lib/profile-completeness';

describe('profileCompleteness', () => {
  it('names the six fields and counts none on an empty profile', () => {
    const result = profileCompleteness({});
    expect(result.total).toBe(6);
    expect(result.done).toBe(0);
    expect(result.items.map((i) => i.label)).toEqual([
      'Photo de profil',
      'Téléphone mobile',
      'Contact d’urgence (ICE)',
      'Lien de parenté du contact ICE',
      'Licence FFBC',
      'Allure de peloton',
    ]);
  });

  it('counts the ICE contact only with both a name and a phone, and ignores blank text', () => {
    const half = profileCompleteness({ iceContactName: 'Marie', iceContactPhone: '  ', phone: '+32 470 00 00 00' });
    expect(half.done).toBe(1);
    expect(half.missing.map((i) => i.field)).toContain('ice');

    const both = profileCompleteness({ iceContactName: 'Marie', iceContactPhone: '+32 470 11 11 11' });
    expect(both.items.find((i) => i.field === 'ice')?.done).toBe(true);
  });

  it('reaches 6/6 with nothing missing', () => {
    const result = profileCompleteness({
      photoUrl: 'https://res.cloudinary.com/x.jpg',
      phone: '+32 470 00 00 00',
      iceContactName: 'Marie',
      iceContactPhone: '+32 470 11 11 11',
      iceRelationship: 'Conjointe',
      ffbcLicenseNumber: '2026-B-1',
      preferredGroup: 'A',
    });
    expect(result.done).toBe(6);
    expect(result.missing).toEqual([]);
  });
});
