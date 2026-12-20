import { NextResponse } from 'next/server';
import { createAffiliationRequest, getAffiliationConfig } from '@/app/lib/firebase/affiliation';
import { buildAffiliationRequestSchema } from '@/app/lib/affiliation/request-schema';

const MAX_BODY_BYTES = 50_000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const EMAIL_COOLDOWN_MS = 60 * 1000;

const ipBuckets = new Map<string, number[]>();
const recentEmails = new Map<string, number>();

function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function isIpRateLimited(ip: string, now: number): boolean {
  const hits = (ipBuckets.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= MAX_REQUESTS_PER_WINDOW) {
    ipBuckets.set(ip, hits);
    return true;
  }
  hits.push(now);
  ipBuckets.set(ip, hits);
  return false;
}

function isEmailCoolingDown(email: string, now: number): boolean {
  const key = email.trim().toLowerCase();
  const prev = recentEmails.get(key);
  if (prev && now - prev < EMAIL_COOLDOWN_MS) return true;
  recentEmails.set(key, now);
  return false;
}

/**
 * Public: a bulletin sent from /affiliation. Validated against the current setup (shown and
 * required fields, extra questions); the estimate is computed on the server. Spec: docs/affiliation.md.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const contentLength = Number(request.headers.get('content-length') || '0');
    if (contentLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Bulletin trop volumineux.' }, { status: 413 });
    }

    const now = Date.now();
    if (isIpRateLimited(clientIp(request), now)) {
      return NextResponse.json(
        { error: 'Trop de demandes envoyées récemment. Veuillez réessayer dans quelques minutes.' },
        { status: 429 }
      );
    }

    const config = await getAffiliationConfig();
    if (!config.open) {
      return NextResponse.json(
        { error: `Les affiliations ${config.season} ne sont pas encore ouvertes.` },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      const rawText = await request.text();
      if (rawText.length > MAX_BODY_BYTES) {
        return NextResponse.json({ error: 'Bulletin trop volumineux.' }, { status: 413 });
      }
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
    }

    const result = buildAffiliationRequestSchema(config).safeParse(body);
    if (!result.success) {
      const first = result.error.issues[0];
      return NextResponse.json(
        { error: first?.message ?? 'Données invalides', details: result.error.flatten() },
        { status: 400 }
      );
    }

    if (isEmailCoolingDown(result.data.applicant.email, now)) {
      return NextResponse.json(
        { error: 'Un bulletin vient déjà d’être envoyé pour cette adresse email. Patientez un instant.' },
        { status: 429 }
      );
    }

    const { consent: _consent, website: _website, ...data } = result.data;
    const saved = await createAffiliationRequest(config, {
      ...data,
      applicant: { ...data.applicant, membershipType: data.applicant.membershipType ?? 'member' },
    });

    return NextResponse.json({
      success: true,
      id: saved.id,
      quote: saved.quote,
    });
  } catch (error) {
    console.error('Error saving affiliation request:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue lors de l’envoi de votre bulletin. Réessayez dans un instant.' },
      { status: 500 }
    );
  }
}
