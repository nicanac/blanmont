'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { isPracticePath } from '@/app/lib/brevet/paths';

interface ConditionalFooterProps {
  children: React.ReactNode;
}

/**
 * ConditionalFooter hides the public website footer when navigating within /admin/*
 * to preserve a dedicated back-office application workspace, and on the practice pages of
 * « Le Brevet », which draw the screens themselves.
 */
export default function ConditionalFooter({ children }: ConditionalFooterProps): React.ReactElement | null {
  const pathname = usePathname();

  if (pathname?.startsWith('/admin') || isPracticePath(pathname)) {
    return null;
  }

  return <div className="mt-auto">{children}</div>;
}
