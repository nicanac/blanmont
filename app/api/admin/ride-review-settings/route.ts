import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyOwnerRequest } from '@/app/lib/auth/session';
import {
  getRideReviewSettings,
  updateRideReviewSettings,
} from '@/app/lib/firebase/ride-review-settings';

const bodySchema = z.object({ closeWeekday: z.number().int().min(0).max(6) });

/** Post-ride review settings for /admin/settings (owner only, like the page): when a ride's review request closes. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;
  return NextResponse.json({ settings: await getRideReviewSettings() });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 });
  }

  try {
    const settings = await updateRideReviewSettings(parsed.data, authCheck.user.id);
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('Error updating ride review settings:', error);
    return NextResponse.json({ error: 'Enregistrement impossible.' }, { status: 500 });
  }
}
