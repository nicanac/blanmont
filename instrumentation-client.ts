import * as Sentry from '@sentry/nextjs';
import {
  CONSENT_CHANGE_EVENT,
  hasAnalyticsConsent,
  type CookieConsentPreferences,
} from '@/app/lib/consent/cookieConsent';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN;
const SENSITIVE_REPLAY_PREFIXES = ['/profile/pass', '/messages', '/admin'];

function isSensitiveReplayPath(pathname: string): boolean {
  return SENSITIVE_REPLAY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

Sentry.init({
  dsn: SENTRY_DSN,
  enabled: !!SENTRY_DSN,
  sendDefaultPii: false,

  // Performance Monitoring
  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,

  // Session Replay: added dynamically only after explicit analytics consent on public routes.
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

// Replay is both heavy and privacy-sensitive: load it only after explicit consent, with full
// text/media masking, and never on routes handling private DMs, medical/ICE pass data, or admin.
if (SENTRY_DSN && typeof window !== 'undefined') {
  let replayAdded = false;
  const addReplayIfAllowed = (): void => {
    if (replayAdded) return;
    if (!hasAnalyticsConsent()) return;
    if (isSensitiveReplayPath(window.location.pathname)) return;
    replayAdded = true;
    void import('@sentry/nextjs').then((lazy) =>
      Sentry.addIntegration(
        lazy.replayIntegration({
          maskAllText: true,
          blockAllMedia: true,
        }),
      ),
    );
  };
  const scheduleReplay = (): void => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(addReplayIfAllowed, { timeout: 5000 });
    else setTimeout(addReplayIfAllowed, 3000);
  };

  scheduleReplay();
  window.addEventListener(CONSENT_CHANGE_EVENT, (event: Event) => {
    const detail = (event as CustomEvent<CookieConsentPreferences>).detail;
    if (detail?.analytics) scheduleReplay();
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
