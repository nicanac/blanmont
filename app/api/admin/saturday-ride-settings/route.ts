import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { verifyOwnerRequest } from '@/app/lib/auth/session';
import {
  getSaturdayRideSettings,
  updateSaturdayRideSettings,
} from '@/app/lib/firebase/saturday-ride-settings';

const bodySchema = z.object({ enabled: z.boolean() });

/** Saturday ride vote settings for /admin/settings (owner only, like the page). */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;
  return NextResponse.json({ settings: await getSaturdayRideSettings() });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 });
  }

  try {
    const settings = await updateSaturdayRideSettings(parsed.data, authCheck.user.id);
    revalidatePath('/sondage');
    revalidatePath('/saturday-ride');
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('Error updating saturday ride settings:', error);
    return NextResponse.json({ error: 'Enregistrement impossible.' }, { status: 500 });
  }
}
