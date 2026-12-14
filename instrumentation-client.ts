import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN;

Sentry.init({
  dsn: SENTRY_DSN,
  enabled: !!SENTRY_DSN,

  // Performance Monitoring
  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,

  // Session Replay: same sampling, but the integration is added once the page is idle (below).
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

// Replay is the heaviest part of the SDK. Loading it after the first paint keeps it out of the
// scripts every public page downloads before it is interactive (the dynamic import becomes its
// own chunk). Errors before that moment are still reported, only without a replay.
if (SENTRY_DSN && typeof window !== 'undefined') {
  const addReplay = (): void => {
    void import('@sentry/nextjs').then((lazy) => Sentry.addIntegration(lazy.replayIntegration()));
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(addReplay, { timeout: 5000 });
  else setTimeout(addReplay, 3000);
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
