import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Lightweight liveness probe for Docker HEALTHCHECK and Gatus monitoring. */
export function GET(): NextResponse {
  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
  );
}
