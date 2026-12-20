import React from 'react';
import type { Metadata } from 'next';
import HomeContent from '../components/home/HomeContent';

/**
 * The home for visitors without a session: same sheet as `/`, with no member data, so it can be
 * cached and rebuilt every 5 minutes instead of running 12 Firebase/weather reads per hit.
 * proxy.ts rewrites `/` here when there is no `ccb_session` cookie; the URL stays `/`.
 */
export const revalidate = 300;

// The page is served at `/`: that is the address search engines must keep.
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function VisitorHome(): Promise<React.ReactElement> {
  return <HomeContent sessionUser={null} />;
}
