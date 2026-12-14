import { describe, expect, it } from 'vitest';
import { googlePhotoLoader } from '@/app/galerie/photo';

describe('googlePhotoLoader', () => {
  it('asks Google Photos for the width next/image wants for each srcset candidate', () => {
    expect(googlePhotoLoader({ src: 'https://lh3.googleusercontent.com/pw/abc=w800', width: 640 })).toBe(
      'https://lh3.googleusercontent.com/pw/abc=w640'
    );
    expect(googlePhotoLoader({ src: 'https://lh3.googleusercontent.com/pw/abc', width: 1080 })).toBe(
      'https://lh3.googleusercontent.com/pw/abc=w1080'
    );
  });

  it('leaves any other host alone', () => {
    expect(googlePhotoLoader({ src: 'https://images.unsplash.com/photo-4.jpg', width: 640 })).toBe(
      'https://images.unsplash.com/photo-4.jpg'
    );
  });
});
