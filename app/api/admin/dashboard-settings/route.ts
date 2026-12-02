import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { verifyOwnerRequest } from '@/app/lib/auth/session';
import {
  getAdminDashboardSettings,
  updateAdminDashboardSettings,
} from '@/app/lib/firebase/dashboard-settings';

const bodySchema = z.object({
  version: z.enum(['v1', 'v2']),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;

  return NextResponse.json({
    settings: await getAdminDashboardSettings(),
  });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const authCheck = await verifyOwnerRequest(request);
  if (!authCheck.authorized) return authCheck.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 });
  }

  try {
    const settings = await updateAdminDashboardSettings(parsed.data.version, authCheck.user.id);
    revalidatePath('/admin');
    revalidatePath('/admin/v2');
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('Error updating admin dashboard settings:', error);
    return NextResponse.json({ error: 'Enregistrement impossible.' }, { status: 500 });
  }
}
