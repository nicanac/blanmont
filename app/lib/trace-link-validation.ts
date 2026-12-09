/**
 * Client-safe classification of trace links (Garmin Connect, Strava, Komoot, RideWithGPS,
 * Google Drive, direct GPX URLs) before and alongside live server GPX probing.
 *
 * Pure module: zero Node/server imports so both client forms and server API routes use the
 * exact same rules and French messages.
 */

export type TraceLinkSeverity = 'ok' | 'warning' | 'error';

export type TraceLinkContext = 'event' | 'gpx' | 'map';

export type TraceLinkIssueCode =
  | 'invalid-url'
  | 'non-https'
  | 'garmin-activity'
  | 'garmin-non-course'
  | 'strava-activity'
  | 'strava-non-route'
  | 'strava-route'
  | 'komoot-non-tour'
  | 'komoot-no-share-token'
  | 'komoot-unreadable'
  | 'garmin-unreadable'
  | 'ridewithgps-trip'
  | 'google-drive-view'
  | 'web-page-no-gpx'
  | 'gpx-unreachable'
  | 'short-link'
  | 'short-link-unresolved'
  | 'verified-garmin'
  | 'verified-komoot'
  | 'verified-gpx';

export interface TraceLinkRouteSummary {
  name?: string;
  distanceKm?: number;
  elevationM?: number;
}

export interface TraceLinkCheckResult {
  severity: TraceLinkSeverity;
  code: TraceLinkIssueCode;
  message: string;
  needsLiveProbe?: boolean;
  resolvedUrl?: string;
  route?: TraceLinkRouteSummary;
}

export interface ClassifyTraceLinkOptions {
  context?: TraceLinkContext;
  /** True when the trace already carries imported GPX/polyline geometry (e.g. Strava OAuth import). */
  hasTrackData?: boolean;
}

const OTHER_WEB_ROUTE_HOSTS =
  /(^|\.)(openrunner\.com|alltrails\.com|bikemap\.net|bikerouter\.de|maps\.app\.goo\.gl|goo\.gl)$/i;
const GOOGLE_MAPS_HOST = /(^|\.)maps\.google\.[a-z.]+$/i;

/**
 * Classifies a trace URL synchronously from its host and path.
 * Returns `null` when the string is empty (optional fields are valid when blank).
 */
export function classifyTraceLink(
  rawUrl: string,
  options: ClassifyTraceLinkOptions = {}
): TraceLinkCheckResult | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      severity: 'error',
      code: 'invalid-url',
      message: 'Lien invalide : collez une URL complète commençant par https://',
    };
  }

  if (parsed.protocol === 'http:') {
    return {
      severity: 'error',
      code: 'non-https',
      message: 'Ce lien n’est pas sécurisé (http). Utilisez la version https:// du lien.',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      severity: 'error',
      code: 'invalid-url',
      message: 'Lien invalide : collez une URL complète commençant par https://',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // 1. Garmin Connect: only courses carry downloadable GPS geometry.
  if (host === 'connect.garmin.com') {
    if (/\/course\/(?:embed\/)?(\d+)(?:\/|$)/i.test(path)) {
      return {
        severity: 'ok',
        code: 'verified-garmin',
        message: '',
        needsLiveProbe: true,
      };
    }
    if (/\/activity\/\d+(?:\/|$)/i.test(path)) {
      return {
        severity: 'error',
        code: 'garmin-activity',
        message:
          'Lien d’activité Garmin Connect : aucun fichier GPX téléchargeable derrière une activité. Partagez un lien de parcours (menu Entraînement › Parcours, /course/…) ou importez le fichier .gpx.',
      };
    }
    return {
      severity: 'error',
      code: 'garmin-non-course',
      message:
        'Ce lien Garmin Connect ne pointe pas vers un parcours (/course/…). Ouvrez le parcours puis copiez son lien, ou importez le fichier .gpx.',
    };
  }

  // 2. Strava: activities have no public GPX; routes are redirect-only without GPX download.
  if (/(^|\.)strava\.com$/i.test(host)) {
    if (/^\/activities\/\d+/i.test(path)) {
      if (options.context === 'map' && options.hasTrackData) {
        return {
          severity: 'warning',
          code: 'strava-activity',
          message:
            'Lien d’activité Strava (aucun GPX public sur ce lien, mais le tracé déjà importé reste téléchargeable).',
        };
      }
      return {
        severity: 'error',
        code: 'strava-activity',
        message:
          'Lien d’activité Strava : aucun fichier GPX public derrière une activité. Utilisez un lien de parcours Strava (/routes/…), un parcours Garmin / Komoot ou importez le fichier .gpx.',
      };
    }
    if (/^\/routes\/\d+/i.test(path)) {
      return {
        severity: 'warning',
        code: 'strava-route',
        message:
          'Parcours Strava : aucun téléchargement GPX automatique ni aperçu carte (les membres seront redirigés vers Strava). Pour un GPX direct, préférez Garmin Connect (Parcours), Komoot ou un fichier .gpx.',
      };
    }
    return {
      severity: 'error',
      code: 'strava-non-route',
      message:
        'Ce lien Strava ne pointe pas vers un parcours (/routes/…). Aucun tracé GPX derrière ce lien.',
    };
  }

  // 3. Strava mobile short links: destination must be resolved server-side.
  if (host === 'strava.app.link') {
    return {
      severity: 'warning',
      code: 'short-link',
      message: 'Lien raccourci Strava : vérification de la destination…',
      needsLiveProbe: true,
    };
  }

  // 4. Komoot: tour pages (/tour/<id>) work when public or carrying share_token.
  if (/(^|\.)komoot\.[a-z]+$/i.test(host)) {
    if (/^(?:\/[a-z]{2}-[a-z]{2})?\/tour\/\d+(?:\/download)?\/?$/i.test(path)) {
      if (!parsed.searchParams.get('share_token')) {
        return {
          severity: 'warning',
          code: 'komoot-no-share-token',
          message:
            'Lien Komoot sans share_token : si le tour est privé, le GPX ne sera pas lisible.',
          needsLiveProbe: true,
        };
      }
      return {
        severity: 'ok',
        code: 'verified-komoot',
        message: '',
        needsLiveProbe: true,
      };
    }
    return {
      severity: 'error',
      code: 'komoot-non-tour',
      message:
        'Ce lien Komoot ne pointe pas vers un tour (/tour/…). Ouvrez le parcours puis utilisez le bouton « Partager ».',
    };
  }

  // 5. RideWithGPS: /trips/ are recorded activities without route GPX; /routes/ are HTML pages.
  if (/(^|\.)ridewithgps\.com$/i.test(host)) {
    if (/^\/trips\/\d+/i.test(path)) {
      return {
        severity: 'error',
        code: 'ridewithgps-trip',
        message:
          'Lien d’activité RideWithGPS (/trips/…) : aucun GPX de parcours derrière une sortie enregistrée. Utilisez un lien de parcours (/routes/…) ou importez le fichier .gpx.',
      };
    }
    if (/\.gpx$/i.test(path)) {
      return {
        severity: 'ok',
        code: 'verified-gpx',
        message: '',
        needsLiveProbe: true,
      };
    }
    if (/^\/routes\/\d+/i.test(path)) {
      return {
        severity: 'warning',
        code: 'web-page-no-gpx',
        message:
          'Page parcours RideWithGPS : les membres seront redirigés vers le site. Pour un téléchargement GPX direct, importez le fichier .gpx.',
      };
    }
    return {
      severity: 'warning',
      code: 'web-page-no-gpx',
      message:
        'Page web RideWithGPS : utilisez un lien de parcours ou importez directement le fichier .gpx.',
    };
  }

  // 6. Google Drive / Docs: viewer pages serve HTML rather than raw GPX XML.
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (
      host === 'docs.google.com' ||
      /\/file\/d\/[^/]+\/(view|edit|preview)/i.test(path) ||
      /^\/(open|drive)/i.test(path)
    ) {
      return {
        severity: 'error',
        code: 'google-drive-view',
        message:
          'Lien de prévisualisation Google Drive (page HTML, pas un fichier GPX téléchargeable). Importez directement le fichier .gpx.',
      };
    }
    return {
      severity: 'ok',
      code: 'verified-gpx',
      message: '',
      needsLiveProbe: true,
    };
  }

  // 7. Other known web route planners (no automatic GPX extraction).
  if (OTHER_WEB_ROUTE_HOSTS.test(host) || GOOGLE_MAPS_HOST.test(host)) {
    if (/\.gpx$/i.test(path)) {
      return {
        severity: 'ok',
        code: 'verified-gpx',
        message: '',
        needsLiveProbe: true,
      };
    }
    return {
      severity: 'warning',
      code: 'web-page-no-gpx',
      message:
        'Page web détectée (pas d’extraction GPX automatique). Les membres seront redirigés vers ce lien ; pour un téléchargement GPX direct, importez le fichier .gpx.',
    };
  }

  // 8. Any other HTTPS URL: probe it as a candidate GPX file.
  return {
    severity: 'ok',
    code: 'verified-gpx',
    message: '',
    needsLiveProbe: true,
  };
}

/** True when a classification blocks saving the form/API payload. */
export function isBlockingTraceLink(result: TraceLinkCheckResult | null | undefined): boolean {
  return result?.severity === 'error';
}

/** Formats verified distance & elevation gain using French decimal comma ("104,7 km · 523 m D+"). */
export function formatTraceRouteSummary(route?: TraceLinkRouteSummary): string {
  if (!route) return '';
  const parts: string[] = [];
  if (typeof route.distanceKm === 'number' && Number.isFinite(route.distanceKm) && route.distanceKm > 0) {
    const formatted = route.distanceKm.toFixed(1).replace('.', ',');
    parts.push(`${formatted} km`);
  }
  if (typeof route.elevationM === 'number' && Number.isFinite(route.elevationM) && route.elevationM > 0) {
    parts.push(`${Math.round(route.elevationM)} m D+`);
  }
  return parts.join(' · ');
}
