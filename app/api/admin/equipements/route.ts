import { NextRequest, NextResponse } from 'next/server';
import { getEquipmentLive, createEquipment } from '@/app/lib/firebase/equipment';
import { verifySectionRequest } from '@/app/lib/auth/admin-access';

export async function GET(request: NextRequest) {
    const authCheck = await verifySectionRequest(request, 'equipements');
    if (!authCheck.authorized) {
        return authCheck.response;
    }

    try {
        // Live, not the 60 s cache: an article just added or edited shows at once.
        const equipment = await getEquipmentLive();
        return NextResponse.json(equipment);
    } catch (error) {
        console.error('Error fetching equipment:', error);
        return NextResponse.json({ error: 'Failed to fetch equipment' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    const authCheck = await verifySectionRequest(request, 'equipements');
    if (!authCheck.authorized) {
        return authCheck.response;
    }

    try {
        const data = await request.json();
        if (typeof data?.name !== 'string' || !data.name.trim()) {
            return NextResponse.json({ error: 'Donnez un nom à l’article.' }, { status: 400 });
        }
        const newEquipment = await createEquipment(data);
        return NextResponse.json(newEquipment);
    } catch (error) {
        console.error('Error creating equipment:', error);
        return NextResponse.json({ error: 'Failed to create equipment' }, { status: 500 });
    }
}
