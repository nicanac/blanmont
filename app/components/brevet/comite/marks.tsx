import React from 'react';
import { navItemForPath } from '@/app/admin/components/admin-nav';
import type { CommitteeCard } from '@/app/lib/comite/catalogue';

/** The stamp of a mission carries the icon of its page in the menu: the officer meets it again every week. */
export function markOf(card: Pick<CommitteeCard, 'opens'>): React.ReactElement | null {
  const Icon = navItemForPath(card.opens)?.icon as React.ComponentType<React.SVGProps<SVGSVGElement>> | undefined;
  return Icon ? <Icon width={24} height={24} strokeWidth={1.4} /> : null;
}
