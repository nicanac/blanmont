import { describe, it, expect } from 'vitest';
import {
  availabilityOf,
  cleanDescription,
  cutLabel,
  isOrderable,
  sizesInStock,
  totalStock,
  usablePhotoUrl,
} from '@/app/utils/equipment';

const item = (over: Partial<Parameters<typeof availabilityOf>[0]> = {}) => ({
  id: 'p1',
  isAvailable: true,
  sizes: ['S', 'M', 'L', 'XL'],
  stock: { S: 4, M: 6, L: 3, XL: 0 },
  ...over,
});

describe('usablePhotoUrl', () => {
  it('drops empty values and the never-shipped /images/equipment paths', () => {
    expect(usablePhotoUrl('')).toBeNull();
    expect(usablePhotoUrl(undefined)).toBeNull();
    expect(usablePhotoUrl('/images/equipment/MaiCXPRO.jpg')).toBeNull();
  });

  it('keeps uploaded photos', () => {
    expect(usablePhotoUrl(' https://res.cloudinary.com/x/jersey.jpg ')).toBe('https://res.cloudinary.com/x/jersey.jpg');
  });
});

describe('stock and availability', () => {
  it('adds up the pieces of the listed sizes, which is what the chips show', () => {
    expect(totalStock(item())).toBe(13);
    expect(sizesInStock(item())).toEqual(['S', 'M', 'L']);
  });

  it('never reads sold out while there is stock; the manual flag only unlists', () => {
    expect(availabilityOf(item())).toBe('in-stock');
    expect(availabilityOf(item({ isAvailable: false }))).toBe('unlisted');
  });

  it('is sold out only at zero stock, unless the open group order covers it', () => {
    const empty = item({ stock: { S: 0, M: 0, L: 0, XL: 0 } });
    expect(availabilityOf(empty)).toBe('sold-out');
    expect(availabilityOf(empty, ['p1'])).toBe('campaign');
    expect(availabilityOf(empty, ['other'])).toBe('sold-out');
  });

  it('allows ordering only in stock or through the group order', () => {
    expect(isOrderable('in-stock')).toBe(true);
    expect(isOrderable('campaign')).toBe(true);
    expect(isOrderable('sold-out')).toBe(false);
    expect(isOrderable('unlisted')).toBe(false);
  });
});

describe('copy helpers', () => {
  it('translates the supplier cut names', () => {
    expect(cutLabel('Slim fit')).toBe('Coupe ajustée');
    expect(cutLabel('Regular fit')).toBe('Coupe standard');
    expect(cutLabel(undefined)).toBe('Coupe standard');
  });

  it('removes the trailing internal code from a description', () => {
    expect(cleanDescription('Maillot manche longue HYDER modèle Homme. Code: MaiManLonHO')).toBe(
      'Maillot manche longue HYDER modèle Homme.'
    );
    expect(cleanDescription('Chaussettes mi-hautes.')).toBe('Chaussettes mi-hautes.');
  });
});
