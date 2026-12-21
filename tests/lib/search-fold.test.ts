import { describe, it, expect } from 'vitest';
import { foldSearchText } from '@/app/lib/search-fold';

describe('foldSearchText', () => {
  it('drops accents and case so "sebastien" finds "Sébastien"', () => {
    expect(foldSearchText('Sébastien Baeyens')).toBe('sebastien baeyens');
    expect(foldSearchText('Sébastien').includes(foldSearchText('SEBASTIEN'))).toBe(true);
  });

  it('folds the other French accents', () => {
    expect(foldSearchText('Chavée Zoë Noël François Hélène Åke')).toBe('chavee zoe noel francois helene ake');
  });

  it('treats a decomposed accent (e + U+0301) like the composed one', () => {
    const decomposed = 'Se\u0301bastien';
    expect(foldSearchText(decomposed)).toBe('sebastien');
  });

  it('keeps spaces and digits untouched (phone and "Nom Prénom" queries)', () => {
    expect(foldSearchText('  0472 12 34 56 ')).toBe('  0472 12 34 56 ');
  });

  it('turns null and undefined into an empty string', () => {
    expect(foldSearchText(null)).toBe('');
    expect(foldSearchText(undefined)).toBe('');
  });
});
