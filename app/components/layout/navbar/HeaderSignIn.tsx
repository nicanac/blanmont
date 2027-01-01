import React from 'react';
import Link from 'next/link';
import { loginUrlFrom } from '@/app/lib/auth/safe-redirect';

/**
 * « Se connecter » in the bar itself on phones and tablets, and in the installed app: the way in no
 * longer hides in the menu or at the bottom of the page. Absent from the login pages.
 */
export default function HeaderSignIn({ pathname }: { pathname: string | null }): React.ReactElement | null {
  if (pathname === '/login' || pathname?.startsWith('/auth/')) return null;
  return (
    <Link
      href={loginUrlFrom(pathname)}
      className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-md border border-ink px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.05em] text-ink transition-colors hover:bg-ink hover:text-white max-[22.49rem]:px-1.5 max-[22.49rem]:text-[0.6875rem] max-[22.49rem]:tracking-normal sm:min-h-[40px] dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
    >
      Se connecter
    </Link>
  );
}
