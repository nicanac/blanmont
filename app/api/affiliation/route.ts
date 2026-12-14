import { NextResponse } from 'next/server';
import { createAffiliationRequest, getAffiliationConfig } from '@/app/lib/firebase/affiliation';
import { buildAffiliationRequestSchema } from '@/app/lib/affiliation/request-schema';

/**
 * Public: a bulletin sent from /affiliation. Validated against the current setup (shown and
 * required fields, extra questions); the estimate is computed on the server. Spec: docs/affiliation.md.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const config = await getAffiliationConfig();
    if (!config.open) {
      return NextResponse.json(
        { error: `Les affiliations ${config.season} ne sont pas encore ouvertes.` },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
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
