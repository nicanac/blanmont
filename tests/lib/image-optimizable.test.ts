import { describe, expect, it } from 'vitest';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

describe('canOptimizeImage', () => {
  it('accepts local public files', () => {
    expect(canOptimizeImage('/images/home-hero.jpg')).toBe(true);
  });

  it('accepts the hosts next.config.ts allows', () => {
    expect(canOptimizeImage('https://res.cloudinary.com/x/image/upload/a.png')).toBe(true);
    expect(canOptimizeImage('https://lh3.googleusercontent.com/pw/abc=w1600')).toBe(true);
    expect(canOptimizeImage('https://firebasestorage.googleapis.com/v0/b/x/o/y?alt=media')).toBe(true);
    expect(canOptimizeImage('https://tourpic-vector.maps.komoot.net/a.png')).toBe(true);
  });

  it('refuses unknown hosts, http, svg, protocol-relative and empty values', () => {
    expect(canOptimizeImage('https://example.org/a.jpg')).toBe(false);
    expect(canOptimizeImage('http://res.cloudinary.com/a.jpg')).toBe(false);
    expect(canOptimizeImage('/carte/woods.svg')).toBe(false);
    expect(canOptimizeImage('//evil.test/a.jpg')).toBe(false);
    expect(canOptimizeImage('https://res.cloudinary.com.evil.test/a.jpg')).toBe(false);
    expect(canOptimizeImage('')).toBe(false);
    expect(canOptimizeImage(undefined)).toBe(false);
  });
});
