/**
 * Whether next/image may optimize (resize, AVIF/WebP) this source.
 *
 * Local files (`/images/...`) and the hosts listed in `next.config.ts` `images.remotePatterns`
 * can; any other host would answer 400 from `/_next/image` and show a broken image, so those
 * stay `unoptimized`. Keep HOST_PATTERNS in step with next.config.ts.
 */
const HOST_PATTERNS: RegExp[] = [
  /^lh3\.googleusercontent\.com$/,
  /^photos\.app\.goo\.gl$/,
  /^firebasestorage\.googleapis\.com$/,
  /^res\.cloudinary\.com$/,
  /^(www\.)?komoot\.(com|fr|de)$/,
  /^.+\.komoot\.com$/,
  /^photos\.komoot\.de$/,
  /^.+\.komoot\.net$/,
  /^storage\.googleapis\.com$/,
];

export function canOptimizeImage(src: string | null | undefined): boolean {
  if (!src) return false;
  // Local public/ file (not protocol-relative), SVGs are left alone (next/image never optimizes them).
  if (src.startsWith('/') && !src.startsWith('//')) return !/\.svg(\?|$)/i.test(src);
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:') return false;
    if (/\.svg(\?|$)/i.test(url.pathname)) return false;
    return HOST_PATTERNS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}
