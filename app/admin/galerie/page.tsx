import React from 'react';
import { getPhotoAlbums } from '@/app/lib/firebase/galleries';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getTraceCatalogue } from '@/app/lib/firebase/traces';
import { albumRideOptions, albumTraceOptions } from '@/app/lib/album-links';
import { traceDisplayName } from '@/app/features/traces/lib/catalogue';
import { getBrusselsTodayIso } from '@/app/utils/date';
import AdminGalerieClient from './AdminGalerieClient';

export const metadata = { title: 'Galeries Photos · Admin' };

export const dynamic = 'force-dynamic';

export default async function AdminGaleriePage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}): Promise<React.ReactElement> {
  // `?event=<id>`: « Ajouter l’album de la sortie » on a ride's sheet in the calendar.
  const { event } = await searchParams;
  const initialEventId = typeof event === 'string' && /^[\w-]{1,128}$/.test(event) ? event : undefined;
  // Rides and traces feed the wizard's « Sortie & parcours » links (shown on the route sheets).
  const [albums, events, catalogue] = await Promise.all([
    getPhotoAlbums(),
    getCalendarEvents(),
    getTraceCatalogue(),
  ]);

  return (
    <div className="space-y-6">
      <AdminGalerieClient
        initialAlbums={albums}
        rideOptions={albumRideOptions(events, getBrusselsTodayIso())}
        traceOptions={albumTraceOptions(catalogue.traces, traceDisplayName)}
        initialEventId={initialEventId}
      />
    </div>
  );
}
