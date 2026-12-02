'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isStandaloneDisplay } from '@/app/lib/pwa/display-mode';

/**
 * « Mon tableau » exists only in the installed app (docs/pwa.md): opened in a browser tab, the page
 * sends the visitor to the home page, which shows the same sections. Renders nothing.
 */
export default function AppOnlyGuard(): null {
  const router = useRouter();
  useEffect(() => {
    if (!isStandaloneDisplay()) router.replace('/');
  }, [router]);
  return null;
}
