import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

/**
 * Same loading state as the rest of the site: the Heart Line beating under the navbar.
 * The old skeleton printed a map band and a cartouche that the vote screen does not have.
 */
export default function SondageLoading(): React.ReactElement {
  return <HeartbeatLoader label="Chargement du sondage…" />;
}
