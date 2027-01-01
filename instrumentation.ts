import type { Instrumentation } from 'next';
import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

// Errors from Server Components, Server Actions, routes and the proxy: to Sentry when it is set up, and to the journal.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  Sentry.captureRequestError(error, request, context);
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { recordServerError } = await import('./app/lib/logging/technical-log');
    await recordServerError(error, request, context.routeType);
  }
};
