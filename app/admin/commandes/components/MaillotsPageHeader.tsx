'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BanknotesIcon,
  BuildingLibraryIcon,
  ShoppingBagIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader, {
  type AdminHeaderAction,
  type AdminPageHeaderProps,
} from '@/app/admin/components/AdminPageHeader';
import { adminQuietLinkClass } from '@/app/admin/components/admin-ui';
import MaillotsTutorialModal, { type MaillotsTutorialTab } from './MaillotsTutorialModal';

/**
 * Icons the server pages (banque, campagnes) name by key: a server component cannot pass a
 * component function to this client component ("Functions cannot be passed directly to Client
 * Components"), so the page sends a string and the icon is resolved here.
 */
export const MAILLOTS_ICONS = {
  orders: ShoppingBagIcon,
  campaigns: UserGroupIcon,
  bank: BuildingLibraryIcon,
  payments: BanknotesIcon,
} as const;

export type MaillotsIconName = keyof typeof MAILLOTS_ICONS;
type IconProp = React.ComponentType<{ className?: string }> | MaillotsIconName;

/** The four sheets of the shop desk, linked from each other's command bar. */
const MAILLOTS_SECTIONS: { key: MaillotsIconName; label: string; href: string }[] = [
  { key: 'orders', label: 'Commandes', href: '/admin/commandes' },
  { key: 'campaigns', label: 'Commandes groupées', href: '/admin/commandes/campagnes' },
  { key: 'bank', label: 'Banque', href: '/admin/commandes/banque' },
  { key: 'payments', label: 'Paiements', href: '/admin/commandes/paiements' },
];

export type MaillotsPageHeaderProps = Omit<AdminPageHeaderProps, 'badge' | 'actions' | 'icon'> & {
  initialTab: MaillotsTutorialTab;
  /** Section icon leading the title, as a component or by name (server pages). */
  icon?: IconProp;
  badge?: Omit<NonNullable<AdminPageHeaderProps['badge']>, 'icon'> & { icon: IconProp };
  actions?: (Omit<AdminHeaderAction, 'icon'> & { icon?: IconProp })[];
  /**
   * The sheet this header belongs to: the bar then links the three other sheets of the shop desk
   * as quiet text links, so they stay one click away without competing with the page's own actions.
   */
  section?: MaillotsIconName;
};

function resolveIcon(icon: IconProp): React.ComponentType<{ className?: string }>;
function resolveIcon(
  icon: IconProp | undefined
): React.ComponentType<{ className?: string }> | undefined;
function resolveIcon(
  icon: IconProp | undefined
): React.ComponentType<{ className?: string }> | undefined {
  return typeof icon === 'string' ? MAILLOTS_ICONS[icon] : icon;
}

/** AdminPageHeader + treasurer tutorial, opened at the step matching the page. */
export default function MaillotsPageHeader({
  initialTab,
  icon,
  badge,
  actions,
  section,
  rightExtra,
  ...props
}: MaillotsPageHeaderProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const sectionLinks = section ? (
    <nav aria-label="Boutique du club" className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {MAILLOTS_SECTIONS.filter((s) => s.key !== section).map((s) => (
        <Link key={s.key} href={s.href} className={adminQuietLinkClass}>
          {s.label}
        </Link>
      ))}
    </nav>
  ) : null;
  return (
    <>
      <AdminPageHeader
        {...props}
        icon={resolveIcon(icon ?? section)}
        badge={badge && { ...badge, icon: resolveIcon(badge.icon) }}
        actions={actions?.map((action) => ({ ...action, icon: resolveIcon(action.icon) }))}
        rightExtra={
          sectionLinks || rightExtra ? (
            <>
              {sectionLinks}
              {rightExtra}
            </>
          ) : undefined
        }
        onOpenTutorial={() => setOpen(true)}
        tutorialButtonId="maillots-tutorial-btn"
      />
      <MaillotsTutorialModal isOpen={open} onClose={() => setOpen(false)} initialTab={initialTab} />
    </>
  );
}
