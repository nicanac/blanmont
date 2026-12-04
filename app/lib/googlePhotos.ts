/**
 * Google Photos share links (photos.app.goo.gl/…) open a web page, not an image.
 * These helpers read the album's photo URLs from that page so an album can be created from its link.
 */

const SHARE_HOSTS = ['photos.app.goo.gl', 'photos.google.com', 'goo.gl'];
const PHOTO_URL = /https:\/\/lh3\.googleusercontent\.com\/pw\/[\w-]+/g;

export interface GooglePhotosAlbum {
  coverUrl: string;
  images: string[];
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
  return { coverUrl: cover ?? images[0] ?? '', images };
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

  const album = parseGooglePhotosAlbum(await res.text());
  if (album.images.length === 0) {
    throw new Error('Aucune photo trouvée dans cet album Google Photos : il est vide ou n’est pas partagé par lien.');
  }
  return album;
}
