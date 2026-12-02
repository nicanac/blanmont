import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createContactRequest } from '@/app/lib/firebase/contact-requests';
import { CreateContactRequestSchema } from '@/app/lib/validation';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const rateBuckets = new Map<string, number[]>();

export function resetContactRateLimit(): void {
  rateBuckets.clear();
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

function isRateLimited(ip: string, now = Date.now()): boolean {
  const windowStart = now - RATE_WINDOW_MS;
  const recent = (rateBuckets.get(ip) ?? []).filter((ts) => ts > windowStart);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return false;
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête JSON invalide.' }, { status: 400 });
  }

  if (
    body &&
    typeof body === 'object' &&
    typeof (body as { website?: unknown }).website === 'string' &&
    (body as { website: string }).website.trim().length > 0
  ) {
    return NextResponse.json(
      {
        success: true,
        message: 'Votre message a bien été transmis au comité du club.',
      },
      { status: 200 }
    );
  }

  const clientIp = getClientIp(request);
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      {
        error:
          'Trop de messages envoyés récemment. Veuillez patienter quelques minutes avant de réessayer.',
      },
      { status: 429 }
    );
  }

  const result = CreateContactRequestSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      {
        error: 'Veuillez vérifier les champs du formulaire.',
        fieldErrors: result.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const { fullName, email, phone, topic, subject, message } = result.data;
    const saved = await createContactRequest({
      fullName,
      email,
      ...(phone ? { phone } : {}),
      topic,
      subject,
      message,
    });

    revalidatePath('/admin/contacts');
    revalidatePath('/admin');

    return NextResponse.json(
      {
        success: true,
        message: 'Votre message a bien été transmis au comité du club.',
        id: saved.id,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error saving contact request:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue lors de l’envoi de votre message.' },
      { status: 500 }
    );
  }
}
