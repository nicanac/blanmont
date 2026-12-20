/**
 * Server-side live GPX probe for trace links: checks whether Garmin Connect courses,
 * Komoot tours, Strava mobile short links (`strava.app.link`) and direct GPX URLs
 * actually expose downloadable route geometry.
 *
 * Server only (`isAllowedGpxUrl` imports Node `net`). Never throws.
 */
import { safeFetch } from './safe-fetch';
import { isAllowedGpxUrl, parseGpx, readTextCapped, trackStats } from './gpx-track';
import {
  classifyTraceLink,
  type ClassifyTraceLinkOptions,
  type TraceLinkCheckResult,
} from './trace-link-validation';
import {
  fetchGarminCourseDetails,
  fetchKomootTourDetails,
  garminCourseId,
  komootTourId,
} from './trace-route';

const PROBE_TIMEOUT_MS = 6000;
const SHORT_LINK_TIMEOUT_MS = 5000;
const MAX_REDIRECT_HOPS = 3;
const FETCH_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; BlanmontBot/1.0)' };

function isStravaHost(urlString: string): boolean {
  try {
    const { protocol, hostname } = new URL(urlString);
    return protocol === 'https:' && /(^|\.)strava\.com$/i.test(hostname);
  } catch {
    return false;
  }
}

function extractStravaUrlFromHtml(html: string): string | null {
  const candidates: string[] = [];

  const ogMatch =
    html.match(/property=['"]og:url['"][^>]*content=['"]([^'"]+)['"]/i) ??
    html.match(/content=['"]([^'"]+)['"][^>]*property=['"]og:url['"]/i);
  if (ogMatch?.[1]) candidates.push(ogMatch[1]);

  const canonicalMatch =
    html.match(/rel=['"]canonical['"][^>]*href=['"]([^'"]+)['"]/i) ??
    html.match(/href=['"]([^'"]+)['"][^>]*rel=['"]canonical['"]/i);
  if (canonicalMatch?.[1]) candidates.push(canonicalMatch[1]);

  const inlineMatch = html.match(/https:\/\/(?:www\.)?strava\.com\/(?:activities|routes)\/\d+/i);
  if (inlineMatch?.[0]) candidates.push(inlineMatch[0]);

  for (const raw of candidates) {
    const cleaned = raw.replace(/&amp;/gi, '&').trim();
    if (isStravaHost(cleaned) && isAllowedGpxUrl(cleaned)) {
      return cleaned;
    }
  }
  return null;
}

/**
 * Safely resolves a `https://strava.app.link/...` short link to its `strava.com` target.
 * Uses manual redirects with SSRF checks and capped HTML interstitial parsing. Never throws.
 */
export async function resolveShortTraceLink(rawUrl: string): Promise<string | null> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'strava.app.link') {
    return null;
  }
  if (!isAllowedGpxUrl(trimmed)) return null;

  let currentUrl = trimmed;
  try {
    for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
      const res = await fetch(currentUrl, {
        headers: FETCH_HEADERS,
        redirect: 'manual',
        signal: AbortSignal.timeout(SHORT_LINK_TIMEOUT_MS),
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers?.get?.('location');
        if (!location) return null;
        let nextUrl: string;
        try {
          nextUrl = new URL(location, currentUrl).toString();
        } catch {
          return null;
        }
        if (!isAllowedGpxUrl(nextUrl)) return null;
        if (isStravaHost(nextUrl)) return nextUrl;
        currentUrl = nextUrl;
        continue;
      }

      if (res.ok) {
        const html = await readTextCapped(res, 256 * 1024);
        return html ? extractStravaUrlFromHtml(html) : null;
      }

      return null;
    }
    return null;
  } catch {
    return null;
  }
}

async function probeStaticClassifiedUrl(
  url: string,
  staticResult: TraceLinkCheckResult
): Promise<TraceLinkCheckResult> {
  const courseId = garminCourseId(url);
  if (courseId) {
    const details = await fetchGarminCourseDetails(courseId);
    if (details && details.points.length >= 2) {
      return {
        severity: 'ok',
        code: 'verified-garmin',
        message: 'Parcours Garmin Connect vérifié · GPX disponible',
        route: {
          name: details.name,
          distanceKm:
            typeof details.distanceKm === 'number' && Number.isFinite(details.distanceKm)
              ? Math.round(details.distanceKm * 10) / 10
              : undefined,
          elevationM: details.elevationM,
        },
      };
    }
    return {
      severity: 'warning',
      code: 'garmin-unreadable',
      message:
        'Impossible de lire le tracé GPX de ce parcours Garmin Connect. Vérifiez qu’il est réglé sur « Tout le monde » (public), ou importez le fichier .gpx.',
    };
  }

  if (komootTourId(url)) {
    const details = await fetchKomootTourDetails(url);
    if (details && details.points.length >= 2) {
      return {
        severity: 'ok',
        code: 'verified-komoot',
        message: 'Tour Komoot vérifié · GPX disponible',
        route: {
          name: details.name,
          distanceKm:
            typeof details.distanceKm === 'number' && Number.isFinite(details.distanceKm)
              ? Math.round(details.distanceKm * 10) / 10
              : undefined,
          elevationM: details.elevationM,
        },
      };
    }
    return {
      severity: 'warning',
      code: 'komoot-unreadable',
      message:
        'Impossible de lire le tracé GPX de ce tour Komoot (probablement privé). Utilisez le lien du bouton « Partager » (avec share_token) ou importez le fichier .gpx.',
    };
  }

  if (!staticResult.needsLiveProbe) {
    return staticResult;
  }

  if (!isAllowedGpxUrl(url)) {
    return {
      severity: 'error',
      code: 'invalid-url',
      message: 'Adresse non autorisée pour un fichier GPX externe.',
    };
  }

  try {
    const res = await safeFetch(url, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (res.url && !isAllowedGpxUrl(res.url)) {
      return {
        severity: 'error',
        code: 'invalid-url',
        message: 'Adresse non autorisée pour un fichier GPX externe.',
      };
    }
    if (!res.ok) {
      return {
        severity: 'warning',
        code: 'gpx-unreachable',
        message: `Lien inaccessible (HTTP ${res.status}) : aucun fichier GPX lisible à cette adresse.`,
      };
    }
    const text = await readTextCapped(res);
    if (!text) {
      return {
        severity: 'warning',
        code: 'gpx-unreachable',
        message: 'Fichier trop volumineux (> 10 Mo) ou illisible pour une vérification automatique.',
      };
    }
    const parsed = parseGpx(text);
    const nonEmpty = parsed?.lines.filter((l) => l.length > 0) ?? [];
    const pointsCount = nonEmpty.reduce((sum, l) => sum + l.length, 0);
    if (!parsed || pointsCount < 2) {
      return {
        severity: 'warning',
        code: 'gpx-unreachable',
        message:
          'Aucun fichier GPX valide trouvé à cette adresse (page web ou format non reconnu). Vérifiez le lien ou importez directement le fichier .gpx.',
      };
    }
    const { distanceM, elevationM } = trackStats(nonEmpty);
    const hasElevation = nonEmpty.some((l) => l.some((c) => c.length > 2 && Number.isFinite(c[2])));
    return {
      severity: 'ok',
      code: 'verified-gpx',
      message: 'Fichier GPX vérifié',
      route: {
        name: parsed.name,
        distanceKm: distanceM > 0 ? Math.round((distanceM / 1000) * 10) / 10 : undefined,
        elevationM: hasElevation && elevationM > 0 ? Math.round(elevationM) : undefined,
      },
    };
  } catch {
    return {
      severity: 'warning',
      code: 'gpx-unreachable',
      message:
        'Impossible de joindre ce lien pour vérifier la présence d’un fichier GPX. Vérifiez l’adresse ou importez directement le fichier .gpx.',
    };
  }
}

/**
 * Classifies a trace URL and runs the live GPX availability probe when relevant. Never throws.
 */
export async function probeTraceLink(
  rawUrl: string,
  options: ClassifyTraceLinkOptions = {}
): Promise<TraceLinkCheckResult> {
  const trimmed = rawUrl.trim();
  const staticResult = classifyTraceLink(trimmed, options);
  if (!staticResult) {
    return {
      severity: 'error',
      code: 'invalid-url',
      message: 'Lien invalide : collez une URL complète commençant par https://',
    };
  }

  if (staticResult.severity === 'error') {
    return staticResult;
  }

  if (staticResult.code === 'short-link') {
    const resolved = await resolveShortTraceLink(trimmed);
    if (!resolved) {
      return {
        severity: 'warning',
        code: 'short-link-unresolved',
        message:
          'Impossible de vérifier la destination de ce lien raccourci Strava. Ouvrez-le dans votre navigateur et collez l’URL finale du parcours (/routes/…).',
      };
    }
    const resolvedStatic = classifyTraceLink(resolved, options);
    if (!resolvedStatic) {
      return {
        severity: 'warning',
        code: 'short-link-unresolved',
        message:
          'Impossible de vérifier la destination de ce lien raccourci Strava. Ouvrez-le dans votre navigateur et collez l’URL finale du parcours (/routes/…).',
      };
    }
    if (resolvedStatic.severity === 'error' || !resolvedStatic.needsLiveProbe || resolvedStatic.code === 'short-link') {
      return { ...resolvedStatic, resolvedUrl: resolved };
    }
    const probed = await probeStaticClassifiedUrl(resolved, resolvedStatic);
    return { ...probed, resolvedUrl: resolved };
  }

  if (!staticResult.needsLiveProbe) {
    return staticResult;
  }

  return probeStaticClassifiedUrl(trimmed, staticResult);
}
