import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CYCLING_GROUPS } from '@/app/constants/cycling';
import { createTrialRequest } from '@/app/lib/firebase/trial-requests';
import { composeMemberName, splitMemberName } from '@/app/lib/member-name';
import { getBrusselsTodayIso } from '@/app/utils/date';

const namePart = (label: string): z.ZodString =>
  z.string().trim().min(1, `${label} requis`).max(80, `${label} trop long`);

const TrialRequestSchema = z.object({
  firstName: namePart('Prénom'),
  lastName: namePart('Nom'),
  email: z.string().email('Adresse e-mail invalide'),
  phone: z.string().min(6, 'Numéro de téléphone requis'),
  preferredGroup: z.enum(CYCLING_GROUPS),
  bikeType: z.enum(['Route', 'VTT', 'Gravel', 'VAE']),
  experienceLevel: z.enum(['Débutant', 'Intermédiaire', 'Confirmé', 'Compétiteur']),
  // The field is optional: the form sends an empty string when it is left blank.
  firstRideDate: z
    .union([
      z.literal(''),
      z.iso.date('Date invalide').refine((day) => day >= getBrusselsTodayIso(), 'Choisissez une date à venir'),
    ])
    .optional(),
  message: z.string().max(1000).optional(),
});

/**
 * The form sends `firstName` and `lastName`. A client that still sends only `name` (a page open
 * before the split) is read as "Prénom Nom" so its request is not lost.
 */
function withNameParts(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const input = body as Record<string, unknown>;
  if (input.firstName !== undefined || input.lastName !== undefined) return body;
  if (typeof input.name !== 'string') return body;
  return { ...input, ...splitMemberName(input.name) };
}

export async function POST(request: Request) {
  try {
    const body = withNameParts(await request.json());
    const result = TrialRequestSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'Données invalides', details: result.error.flatten() },
        { status: 400 }
      );
    }

    // `name` stays the display name ("Prénom Nom") that the admin screens and messages read.
    const { firstName, lastName } = result.data;
    const saved = await createTrialRequest({
      ...result.data,
      name: composeMemberName(firstName, lastName),
    });

    return NextResponse.json({
      success: true,
      message: 'Votre demande de sortie d\'essai a été enregistrée avec succès !',
      request: saved,
    });
  } catch (error) {
    console.error('Error saving trial request:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue lors de l\'enregistrement de votre demande.' },
      { status: 500 }
    );
  }
}
