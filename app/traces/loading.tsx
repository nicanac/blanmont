import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

/** Same loading state as the rest of the site: the Heart Line beating under the navbar. */
export default function TracesLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement des parcours…" />;
}
