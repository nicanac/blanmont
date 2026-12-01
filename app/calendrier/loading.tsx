import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

/**
 * Same loading state as the rest of the site: the Heart Line beating under the navbar.
 * The old skeleton drew a toolbar and cards that never matched the agenda it stood for.
 */
export default function CalendarLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement du calendrier…" />;
}
