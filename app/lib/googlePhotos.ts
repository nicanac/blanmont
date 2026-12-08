/**
 * Google Photos share links (photos.app.goo.gl/…) open a web page, not an image.
 * These helpers read the album's photo URLs from that page so an album can be created from its link.
 */

const SHARE_HOSTS = ['photos.app.goo.gl', 'photos.google.com'];
const MAX_ALBUM_HTML_BYTES = 5 * 1024 * 1024;

async function readAlbumHtmlCapped(res: Response, maxBytes = MAX_ALBUM_HTML_BYTES): Promise<string | null> {
  const contentLength = res.headers?.get?.('content-length');
  if (contentLength && parseInt(contentLength, 10) > maxBytes) return null;

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    return text.length > maxBytes ? null : text;
  }

  let html = '';
  let loaded = 0;
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    loaded += value.length;
    if (loaded > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    html += decoder.decode(value, { stream: true });
  }
  return html + decoder.decode();
}
const PHOTO_URL = /https:\/\/lh3\.googleusercontent\.com\/pw\/[\w-]+/g;

export interface GooglePhotosAlbum {
  coverUrl: string;
  images: string[];
  /** Day the first photo was taken (YYYY-MM-DD, the camera's local day), when the page tells. */
  takenFrom?: string;
  /** Day the last photo was taken. */
  takenTo?: string;
  /** The addresses (among `images`) of the album's videos, in page order. */
  videos?: string[];
}

/** Start of one photo or video of the page's data: its id, then its poster address and size. */
const MEDIA_START = /\["AF1Qip[\w-]+",\["(https:\/\/lh3\.googleusercontent\.com\/pw\/[\w-]+)",\d+,\d+/g;

/** Only a video carries this extension: `"76647426":[<duration ms>,null,<width>,<height>,…]`. */
const VIDEO_MARK = /"76647426":\[\d/;

/** Longest stretch of page data read for one entry when no later entry bounds it. */
const ENTRY_SPAN = 4000;

/**
 * The photo addresses of the page that are videos: their entry carries the video extension. The
 * address is the poster's, the same one `images` lists, so the viewer matches a slide to its video.
 */
export function parsePhotoVideos(html: string): string[] {
  const starts = [...html.matchAll(MEDIA_START)];
  const videos: string[] = [];
  starts.forEach((start, i) => {
    const from = start.index ?? 0;
    const to = Math.min(starts[i + 1]?.index ?? html.length, from + ENTRY_SPAN);
    if (VIDEO_MARK.test(html.slice(from, to)) && !videos.includes(start[1])) videos.push(start[1]);
  });
  return videos;
}

/**
 * One photo of the page's data (`AF_initDataCallback`):
 * `["AF1Qip…",["https://lh3…/pw/…",w,h,…],<taken ms>,"<hash>",<utc offset ms>,<uploaded ms>,…]`.
 */
const PHOTO_ENTRY =
  /\["AF1Qip[\w-]+",\["https:\/\/lh3\.googleusercontent\.com\/pw\/[\w-]+",\d+,\d+[^"]{0,200}?\],(\d{12,14}),"[\w-]*",(-?\d{1,9}),\d{12,14}/g;

/**
 * The days the album's photos were taken, first and last, in the photographer's local time (the
 * page gives each photo's UTC time and offset). Empty when the page carries no such data.
 */
export function parsePhotoDays(html: string): { takenFrom?: string; takenTo?: string } {
  const days: string[] = [];
  for (const [, taken, offset] of html.matchAll(PHOTO_ENTRY)) {
    const local = new Date(Number(taken) + Number(offset));
    // Before 2000 or in the future: a camera without a set clock, not the ride's day.
    if (Number.isNaN(local.getTime()) || local.getUTCFullYear() < 2000 || local.getTime() > Date.now() + 86_400_000) continue;
    days.push(local.toISOString().slice(0, 10));
  }
  if (days.length === 0) return {};
  days.sort();
  return { takenFrom: days[0], takenTo: days[days.length - 1] };
}

export function isGooglePhotosShareUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && SHARE_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Photo URLs in page order, without the size suffix (`=w600-h315…`), like the migrated albums.
 * shortcut: reads only the photos Google embeds in the share page; a very large album may list fewer than it holds.
 */
export function parseGooglePhotosAlbum(html: string): GooglePhotosAlbum {
  const images = [...new Set(html.match(PHOTO_URL) ?? [])];
  const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  const cover = ogImage?.match(PHOTO_URL)?.[0];
  return { coverUrl: cover ?? images[0] ?? '', images, videos: parsePhotoVideos(html), ...parsePhotoDays(html) };
}

/** What an album stores of its videos after its link was read (RTDB refuses undefined). */
export function photoVideoFields(album: { videos?: string[] }): Record<string, string | string[]> {
  return {
    ...(album.videos && album.videos.length > 0 ? { videos: album.videos } : {}),
    videosCheckedAt: new Date().toISOString(),
  };
}

/** An album with a Google Photos link that was never read for its photo days or its videos. */
export function albumNeedsRead(album: {
  externalAlbumUrl?: string;
  takenCheckedAt?: string;
  videosCheckedAt?: string;
}): boolean {
  return isGooglePhotosShareUrl(album.externalAlbumUrl) && (!album.takenCheckedAt || !album.videosCheckedAt);
}

/** What an album stores of its photo days after its link was read (RTDB refuses undefined). */
export function photoDayFields(album: { takenFrom?: string; takenTo?: string }): Record<string, string> {
  return {
    ...(album.takenFrom ? { takenFrom: album.takenFrom } : {}),
    ...(album.takenTo ? { takenTo: album.takenTo } : {}),
    takenCheckedAt: new Date().toISOString(),
  };
}

/**
 * A small cropped version of an album photo (Google serves any size through the `=w…-h…-c` suffix),
 * so a picker of a whole album does not download every original. Other URLs are returned unchanged.
 */
export function googlePhotoThumbnail(url: string, width: number, height: number): string {
  if (!/^https:\/\/lh3\.googleusercontent\.com\/pw\/[\w-]+$/.test(url)) return url;
  return `${url}=w${width}-h${height}-c`;
}

/** Fetches a share link and returns its photos; throws an Error whose message is shown to the admin. */
export async function resolveGooglePhotosAlbum(link: string): Promise<GooglePhotosAlbum> {
  // Only Google hosts are fetched, so this server-side fetch cannot be pointed at internal addresses.
  if (!isGooglePhotosShareUrl(link)) {
    throw new Error('Collez le lien de partage de l’album Google Photos (https://photos.app.goo.gl/…).');
  }

  let res: Response;
  try {
    res = await fetch(link, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept-Language': 'fr-BE,fr;q=0.9',
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error('Google Photos ne répond pas. Réessayez dans un instant.');
  }

  // A private album redirects to the Google sign-in page instead of the share page.
  if (!res.ok || (res.url && !isGooglePhotosShareUrl(res.url))) {
    throw new Error(
      'Album Google Photos inaccessible : vérifiez le lien et que l’album est partagé par lien (« Toute personne disposant du lien »).'
    );
  }

  const html = await readAlbumHtmlCapped(res);
  if (html === null) {
    throw new Error('Album Google Photos trop volumineux pour être analysé.');
  }

  const album = parseGooglePhotosAlbum(html);
  if (album.images.length === 0) {
    throw new Error('Aucune photo trouvée dans cet album Google Photos : il est vide ou n’est pas partagé par lien.');
  }
  return album;
}
