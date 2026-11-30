import React from 'react';
import { HeartbeatLoader } from '@/app/components/brand/HeartbeatLoader';

/**
 * Root loading boundary: shown in the content area (navbar and footer stay put) while any
 * route without its own `loading.tsx` streams in.
 */
export default function RootLoading(): React.ReactElement {
  return <HeartbeatLoader />;
}
