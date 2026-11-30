import { describe, it, expect } from 'vitest';
import {
  firstNotionFileUrl,
  imageExtension,
  isNotionHostedUrl,
  notionHostedFields,
} from '@/app/lib/notion-assets';

const SIGNED =
  'https://prod-files-secure.s3.us-west-2.amazonaws.com/abc/def/route.gpx?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=3600';
const LEGACY = 'https://s3.us-west-2.amazonaws.com/secure.notion-static.com/abc/photo.png?X-Amz-Expires=3600';

describe('isNotionHostedUrl', () => {
  it('recognises Notion signed S3 files, legacy links and notion.so hosts', () => {
    expect(isNotionHostedUrl(SIGNED)).toBe(true);
    expect(isNotionHostedUrl(LEGACY)).toBe(true);
    expect(isNotionHostedUrl('https://www.notion.so/image/https%3A%2F%2Fx.png')).toBe(true);
    expect(isNotionHostedUrl('https://file.notion.so/f/abc')).toBe(true);
    expect(isNotionHostedUrl('https://club.notion.site/page')).toBe(true);
  });

  it('leaves the club storage and other hosts alone', () => {
    expect(isNotionHostedUrl('https://firebasestorage.googleapis.com/v0/b/x/o/traces%2Fa.jpg')).toBe(false);
    expect(isNotionHostedUrl('https://res.cloudinary.com/x/image/upload/a.jpg')).toBe(false);
    expect(isNotionHostedUrl('https://www.komoot.com/tour/123')).toBe(false);
    // An ordinary S3 bucket is not Notion's.
    expect(isNotionHostedUrl('https://s3.us-west-2.amazonaws.com/other-bucket/a.png')).toBe(false);
    // A look-alike host is not Notion's either.
    expect(isNotionHostedUrl('https://notion.so.evil.example/a')).toBe(false);
  });

  it('is false for empty and malformed values', () => {
    expect(isNotionHostedUrl('')).toBe(false);
    expect(isNotionHostedUrl('not a url')).toBe(false);
    expect(isNotionHostedUrl(undefined)).toBe(false);
    expect(isNotionHostedUrl(42)).toBe(false);
  });
});

describe('notionHostedFields', () => {
  it('lists the fields that still point into Notion', () => {
    expect(
      notionHostedFields({ photoUrl: LEGACY, gpxUrl: SIGNED, photoAlbumUrl: 'https://photos.app.goo.gl/x' })
    ).toEqual(['photoUrl', 'gpxUrl']);
    expect(notionHostedFields({ photoPreviews: ['https://a.example/1.jpg', LEGACY] })).toEqual(['photoPreviews']);
  });

  it('is empty for a trace stored by the club', () => {
    expect(notionHostedFields({ photoUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/a', gpxUrl: '' })).toEqual([]);
    expect(notionHostedFields({})).toEqual([]);
  });
});

describe('firstNotionFileUrl', () => {
  it('prefers the hosted file, then the external link', () => {
    expect(firstNotionFileUrl({ files: [{ file: { url: SIGNED }, external: { url: 'https://x.example/a' } }] })).toBe(SIGNED);
    expect(firstNotionFileUrl({ files: [{ external: { url: 'https://x.example/a' } }] })).toBe('https://x.example/a');
  });

  it('is null when the property has no file', () => {
    expect(firstNotionFileUrl({ files: [] })).toBeNull();
    expect(firstNotionFileUrl(undefined)).toBeNull();
  });
});

describe('imageExtension', () => {
  it('maps the image types the site shows', () => {
    expect(imageExtension('image/jpeg')).toBe('jpg');
    expect(imageExtension('image/PNG; charset=binary')).toBe('png');
    expect(imageExtension('image/webp')).toBe('webp');
  });

  it('rejects anything that is not such an image', () => {
    expect(imageExtension('text/html')).toBeNull();
    expect(imageExtension('image/svg+xml')).toBeNull();
    expect(imageExtension(null)).toBeNull();
  });
});
