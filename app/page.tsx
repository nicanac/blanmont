import React from 'react';
import HomeContent from './components/home/HomeContent';
import { getSessionUser } from './lib/auth/session';

/**
 * Home for signed-in members: rendered per request (their vote, route and post-ride card).
 * Visitors never get here: proxy.ts rewrites `/` to the ISR-cached `/accueil-visiteur`.
 */
export default async function Home(): Promise<React.ReactElement> {
  return <HomeContent sessionUser={await getSessionUser()} />;
}
