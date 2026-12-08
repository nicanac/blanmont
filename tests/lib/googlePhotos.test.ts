import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  googlePhotoThumbnail,
  isGooglePhotosShareUrl,
  albumNeedsRead,
  parseGooglePhotosAlbum,
  parsePhotoDays,
  parsePhotoVideos,
  photoDayFields,
  photoVideoFields,
  resolveGooglePhotosAlbum,
} from '@/app/lib/googlePhotos';

const SHARE_PAGE = `<html><head><meta property="og:image" content="https://lh3.googleusercontent.com/pw/AP1Gcz_cover-1=w600-h315-p-k"></head><body>
<img src="https://lh3.googleusercontent.com/a/ACg8oc-owner-avatar">
"https://lh3.googleusercontent.com/pw/AP1Gcz_cover-1=w400" "https://lh3.googleusercontent.com/pw/AP1Gcz_photo-2=w400" "https://lh3.googleusercontent.com/pw/AP1Gcz_cover-1"
</body></html>`;

const pageResponse = (body: string, init: { status?: number; url?: string } = {}) =>
  // Response.url is a getter; the final URL tells where Google redirected.
  Object.defineProperty(new Response(body, { status: init.status ?? 200 }), 'url', {
    value: init.url ?? 'https://photos.google.com/share/AF1Qip-album',
  });

afterEach(() => vi.unstubAllGlobals());

describe('googlePhotos', () => {
  it('recognises share links only', () => {
    expect(isGooglePhotosShareUrl('https://photos.app.goo.gl/TvSEzBN8y1DYFM487')).toBe(true);
    expect(isGooglePhotosShareUrl('https://photos.google.com/share/AF1Qip')).toBe(true);
    expect(isGooglePhotosShareUrl('https://lh3.googleusercontent.com/pw/AP1Gcz')).toBe(false);
    expect(isGooglePhotosShareUrl('http://photos.app.goo.gl/x')).toBe(false);
    expect(isGooglePhotosShareUrl('https://photos.app.goo.gl.evil.example/x')).toBe(false);
    expect(isGooglePhotosShareUrl('/images/home-hero.jpg')).toBe(false);
    expect(isGooglePhotosShareUrl(undefined)).toBe(false);
  });

  it('reads the cover and the photos in page order, without size suffix or avatars', () => {
    expect(parseGooglePhotosAlbum(SHARE_PAGE)).toEqual({
      coverUrl: 'https://lh3.googleusercontent.com/pw/AP1Gcz_cover-1',
      images: ['https://lh3.googleusercontent.com/pw/AP1Gcz_cover-1', 'https://lh3.googleusercontent.com/pw/AP1Gcz_photo-2'],
      videos: [],
    });
  });

  it('resolves a share link', async () => {
    const fetchMock = vi.fn().mockResolvedValue(pageResponse(SHARE_PAGE));
    vi.stubGlobal('fetch', fetchMock);
    const album = await resolveGooglePhotosAlbum('https://photos.app.goo.gl/abc');
    expect(album.images).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith('https://photos.app.goo.gl/abc', expect.any(Object));
  });

  it('never fetches a link outside Google Photos', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(resolveGooglePhotosAlbum('http://169.254.169.254/latest')).rejects.toThrow(/lien de partage/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a private album (redirect to sign-in), a dead link and an empty album', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pageResponse('', { url: 'https://accounts.google.com/signin' })));
    await expect(resolveGooglePhotosAlbum('https://photos.app.goo.gl/abc')).rejects.toThrow(/inaccessible/);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pageResponse('', { status: 404 })));
    await expect(resolveGooglePhotosAlbum('https://photos.app.goo.gl/abc')).rejects.toThrow(/inaccessible/);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pageResponse('<html></html>')));
    await expect(resolveGooglePhotosAlbum('https://photos.app.goo.gl/abc')).rejects.toThrow(/Aucune photo/);
  });
});

describe('googlePhotoThumbnail', () => {
  it('asks Google for a small cropped copy of an album photo', () => {
    expect(googlePhotoThumbnail('https://lh3.googleusercontent.com/pw/AP1Gcz_photo-2', 240, 180)).toBe(
      'https://lh3.googleusercontent.com/pw/AP1Gcz_photo-2=w240-h180-c'
    );
  });

  it('leaves other URLs and already sized ones unchanged', () => {
    expect(googlePhotoThumbnail('/images/home-hero.jpg', 240, 180)).toBe('/images/home-hero.jpg');
    expect(googlePhotoThumbnail('https://lh3.googleusercontent.com/pw/AP1Gcz_c=w600-h315', 240, 180)).toBe(
      'https://lh3.googleusercontent.com/pw/AP1Gcz_c=w600-h315'
    );
  });

  it('reads the days the photos were taken, in the photographer’s local time', () => {
    // Shape of the share page data: [id, [url, w, h, …], taken ms, hash, UTC offset ms, uploaded ms, …].
    const photo = (taken: string, offsetMs: number) =>
      `["AF1QipX${taken.replace(/\D/g, '')}",["https://lh3.googleusercontent.com/pw/AP1Gcz_p",2048,1153,null,null,[null,null,1],[1]],${Date.parse(taken)},"h4sh",${offsetMs},${Date.parse(taken) + 1000},["AF1QipY"]]`;
    const page = `data:[null,[${[
      photo('2026-05-23T08:00:00Z', 7_200_000),
      // 23:30 UTC is already the 24th in Brussels (UTC+2).
      photo('2026-05-23T23:30:00Z', 7_200_000),
      photo('2026-05-23T12:00:00Z', 7_200_000),
    ].join(',')}]]`;
    expect(parsePhotoDays(page)).toEqual({ takenFrom: '2026-05-23', takenTo: '2026-05-24' });
    expect(parseGooglePhotosAlbum(page)).toMatchObject({ takenFrom: '2026-05-23', takenTo: '2026-05-24' });
  });

  it('dates nothing when the page carries no photo data or only unset camera clocks', () => {
    expect(parsePhotoDays(SHARE_PAGE)).toEqual({});
    expect(
      parsePhotoDays('["AF1QipZ",["https://lh3.googleusercontent.com/pw/AP1Gcz_p",1,1],315532800000,"h",0,1700000000000]')
    ).toEqual({});
  });

  it('stores the photo days and when they were read', () => {
    expect(photoDayFields({ takenFrom: '2026-05-23', takenTo: '2026-05-24' })).toMatchObject({
      takenFrom: '2026-05-23',
      takenTo: '2026-05-24',
      takenCheckedAt: expect.any(String),
    });
    expect(Object.keys(photoDayFields({}))).toEqual(['takenCheckedAt']);
  });
});

describe('videos of an album', () => {
  // Shape of the share page data: a video entry ends with the `76647426` extension (duration, size).
  const entry = (id: string, token: string, extension = '') =>
    `["AF1Qip${id}",["https://lh3.googleusercontent.com/pw/${token}",720,1280,null,null,null,null,null,[null,null,1],[9802894]],1746890456000,"h4sh",7200000,1746891070261,["AF1QipOwner"],[[2]],2,{"15":78599${extension}}]`;
  const video = (id: string, token: string) =>
    entry(id, token, `,"76647426":[20899,null,720,1280,null,4,134,null,[[1,null,720,1280]],0,null,null,null,["https://lh3.googleusercontent.com/pw/${token}"]],"101428965":[0,"vdk1urj1"]`);
  const PAGE = `data:[${[entry('A', 'AP1Gcz_photo-a'), video('B', 'AP1Gcz_clip-b'), entry('C', 'AP1Gcz_photo-c'), video('D', 'AP1Gcz_clip-d')].join(',')}]`;

  it('finds the entries that carry the video extension, in page order', () => {
    expect(parsePhotoVideos(PAGE)).toEqual([
      'https://lh3.googleusercontent.com/pw/AP1Gcz_clip-b',
      'https://lh3.googleusercontent.com/pw/AP1Gcz_clip-d',
    ]);
  });

  it('does not credit a photo with the video extension of the entry after it', () => {
    const videos = parsePhotoVideos(PAGE);
    expect(videos).not.toContain('https://lh3.googleusercontent.com/pw/AP1Gcz_photo-a');
    expect(videos).not.toContain('https://lh3.googleusercontent.com/pw/AP1Gcz_photo-c');
  });

  it('finds none in an album of photos, or in a page without photo data', () => {
    expect(parsePhotoVideos(`data:[${entry('A', 'AP1Gcz_photo-a')}]`)).toEqual([]);
    expect(parsePhotoVideos(SHARE_PAGE)).toEqual([]);
  });

  it('lists the videos with the album it reads, among its images', () => {
    const album = parseGooglePhotosAlbum(PAGE);
    expect(album.videos).toEqual(['https://lh3.googleusercontent.com/pw/AP1Gcz_clip-b', 'https://lh3.googleusercontent.com/pw/AP1Gcz_clip-d']);
    for (const url of album.videos ?? []) expect(album.images).toContain(url);
  });

  it('stores the videos and when they were read, the date alone when there is none', () => {
    expect(photoVideoFields({ videos: ['https://lh3.googleusercontent.com/pw/AP1Gcz_clip-b'] })).toEqual({
      videos: ['https://lh3.googleusercontent.com/pw/AP1Gcz_clip-b'],
      videosCheckedAt: expect.any(String),
    });
    expect(Object.keys(photoVideoFields({}))).toEqual(['videosCheckedAt']);
    expect(Object.keys(photoVideoFields({ videos: [] }))).toEqual(['videosCheckedAt']);
  });

  it('asks for a read while a linked album misses its days or its videos', () => {
    const link = 'https://photos.app.goo.gl/abc';
    const done = '2026-12-01T00:00:00Z';
    expect(albumNeedsRead({ externalAlbumUrl: link })).toBe(true);
    expect(albumNeedsRead({ externalAlbumUrl: link, takenCheckedAt: done })).toBe(true);
    expect(albumNeedsRead({ externalAlbumUrl: link, videosCheckedAt: done })).toBe(true);
    expect(albumNeedsRead({ externalAlbumUrl: link, takenCheckedAt: done, videosCheckedAt: done })).toBe(false);
    expect(albumNeedsRead({ takenCheckedAt: undefined })).toBe(false);
    expect(albumNeedsRead({ externalAlbumUrl: 'https://example.com/x' })).toBe(false);
  });
});
