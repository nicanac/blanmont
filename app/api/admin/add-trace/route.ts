import { NextRequest, NextResponse } from 'next/server';
import { createTraceWithGPX } from '@/app/lib/firebase/traces';
import { AddTraceApiSchema, safeValidate } from '@/app/lib/validation';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';

export async function POST(req: NextRequest) {
  const authCheck = await verifySectionRequest(req, 'traces');
  if (!authCheck.authorized) {
    return authCheck.response;
  }

  try {
    const body = await req.json();

    const validation = safeValidate(AddTraceApiSchema, body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.errors },
        { status: 400 }
      );
    }

    const {
      name,
      date,
      distance,
      elevation,
      direction,
      start,
      end,
      komootLink,
      gpxLink,
      photoLink,
      roadQuality,
      surfaceType,
      roadCondition,
      rating,
      status,
      note,
      polyline,
      gpxContent,
    } = validation.data;

    const result = await createTraceWithGPX(
      {
        name,
        date,
        distance,
        elevation,
        direction,
        start,
        end,
        komootLink,
        gpxLink,
        photoLink,
        roadQuality,
        surfaceType,
        roadCondition,
        rating,
        status,
        note,
        polyline,
      },
      gpxContent
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to create trace' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, id: result.id });
  } catch (error: unknown) {
    console.error('Error creating trace:', error);
    return NextResponse.json({ error: (error instanceof Error && error.message) || 'Internal Server Error' }, { status: 500 });
  }
}
