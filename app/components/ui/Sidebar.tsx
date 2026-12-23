'use client';

/**
 * Animate UI sidebar (https://animate-ui.com/docs/primitives/base-ui/sidebar) on the Carte IGN tokens.
 * Ported from the registry with only the parts the back-office uses; the shadcn `sidebar-*` colours are
 * replaced by our grounds and inks (paper / night, ink / snow, line / night-line, brand).
 */
import * as React from 'react';
import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion, type Variants } from 'motion/react';
import { ChevronDownIcon, XMarkIcon } from '@heroicons/react/24/outline';
import * as SidebarPrimitive from '@animate-ui/react/primitives/sidebar';
import { Dialog as SheetPrimitive } from '@animate-ui/react/primitives/base-ui/dialog';
import { Collapsible as CollapsiblePrimitive } from '@animate-ui/react/primitives/base-ui/collapsible';
import {
  getVariants,
  useAnimateIconContext,
  IconWrapper,
  type IconProps,
} from '@animate-ui/react/icons';
import Tooltip from '@/app/components/ui/Tooltip';
import { cn } from '@/app/utils/cn';

const SIDEBAR_WIDTH = '16rem';
const SIDEBAR_WIDTH_MOBILE = '18rem';
const SIDEBAR_WIDTH_ICON = '3rem';

const useSidebar = SidebarPrimitive.useSidebar;

/* ── Panel-left icon (Animate UI hugeicons/panel-left): the divider slides when the sidebar closes ── */
const panelLeftAnimations = {
  default: {
    rect: {},
    line: {
      initial: { x: 0, y: 0 },
      animate: { x: -2, y: 0, transition: { type: 'spring', damping: 18, stiffness: 200 } },
    },
  } satisfies Record<string, Variants>,
} as const;

type PanelLeftProps = IconProps<keyof typeof panelLeftAnimations>;

function PanelLeftIcon({ size, ...props }: PanelLeftProps): React.ReactElement {
  const { controls } = useAnimateIconContext();
  const variants = getVariants(panelLeftAnimations);
  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      {...props}
    >
      <motion.path
        d="M13 3H11C7.22876 3 5.34315 3 4.17157 4.17157C3 5.34315 3 7.22876 3 11V13C3 16.7712 3 18.6569 4.17157 19.8284C5.34315 21 7.22876 21 11 21H13C16.7712 21 18.6569 21 19.8284 19.8284C21 18.6569 21 16.7712 21 13V11C21 7.22876 21 5.34315 19.8284 4.17157C18.6569 3 16.7712 3 13 3Z"
        strokeLinecap="round"
        strokeLinejoin="round"
        variants={variants.rect}
        initial="initial"
        animate={controls}
      />
      <motion.path
        d="M9 3V21"
        strokeLinecap="round"
        strokeLinejoin="round"
        variants={variants.line}
        initial="initial"
        animate={controls}
      />
    </motion.svg>
  );
}

function PanelLeft(props: PanelLeftProps): React.ReactElement {
  return <IconWrapper icon={PanelLeftIcon} {...props} />;
}

/* ── Provider ── */
function SidebarProvider({
  className,
  style,
  ...props
}: React.ComponentProps<typeof SidebarPrimitive.Provider>): React.ReactElement {
  return (
    <SidebarPrimitive.Provider
      data-slot="sidebar-wrapper"
      style={
        {
          '--sidebar-width': SIDEBAR_WIDTH,
          '--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
          ...style,
        } as React.CSSProperties
      }
      className={cn('group/sidebar-wrapper flex min-h-svh w-full', className)}
      {...props}
    />
  );
}

/* ── Sidebar: a fixed rail on desktop (offcanvas or icon collapse), a sheet on phones ── */
function Sidebar({
  side = 'left',
  collapsible = 'icon',
  mobileTitle = 'Navigation',
  className,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  side?: 'left' | 'right';
  collapsible?: 'offcanvas' | 'icon';
  /** Accessible name of the phone sheet. */
  mobileTitle?: string;
}): React.ReactElement {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();

  if (isMobile) {
    return (
      <SheetPrimitive.Root open={openMobile} onOpenChange={setOpenMobile}>
        <SheetPrimitive.Portal>
          {/* The default spring keeps the closed sheet on screen for most of a second. */}
          <SheetPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/60" exitTransition={{ duration: 0.15 }} />
          <SheetPrimitive.Popup
            exitTransition={{ duration: 0.15 }}
            data-sidebar="sidebar"
            data-slot="sidebar"
            data-mobile="true"
            className={cn(
              'fixed inset-y-0 z-50 flex h-full w-(--sidebar-width) flex-col border-line bg-paper text-ink-3 dark:border-night-line dark:bg-night dark:text-snow-3',
              side === 'left' ? 'left-0 border-r' : 'right-0 border-l',
              className
            )}
            style={{ '--sidebar-width': SIDEBAR_WIDTH_MOBILE } as React.CSSProperties}
          >
            <SheetPrimitive.Title className="sr-only">{mobileTitle}</SheetPrimitive.Title>
            <SheetPrimitive.Close
              aria-label="Fermer la navigation"
              className="absolute top-4 right-3 z-10 inline-flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-2 dark:hover:text-white"
            >
              <XMarkIcon className="size-5" aria-hidden="true" />
            </SheetPrimitive.Close>
            <SidebarPrimitive.Highlight className="flex h-full w-full flex-col">
              {children}
            </SidebarPrimitive.Highlight>
          </SheetPrimitive.Popup>
        </SheetPrimitive.Portal>
      </SheetPrimitive.Root>
    );
  }

  return (
    <div
      className="group peer hidden text-ink-3 md:block dark:text-snow-3"
      data-state={state}
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-side={side}
      data-slot="sidebar"
    >
      <SidebarPrimitive.Gap
        data-slot="sidebar-gap"
        className="relative w-(--sidebar-width) bg-transparent group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180"
      />
      <SidebarPrimitive.Container
        data-slot="sidebar-container"
        data-side={side}
        className={cn(
          'fixed inset-y-0 z-40 hidden h-svh w-(--sidebar-width) border-line md:flex dark:border-night-line',
          'group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l',
          'data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]',
          'data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',
          className
        )}
        {...props}
      >
        <SidebarPrimitive.Highlight
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex size-full flex-col bg-paper dark:bg-night"
        >
          {children}
        </SidebarPrimitive.Highlight>
      </SidebarPrimitive.Container>
    </div>
  );
}

/** Thin hit zone on the rail's edge: click to collapse or expand. */
function SidebarRail({ className, ...props }: React.ComponentProps<'button'>): React.ReactElement {
  const { toggleSidebar, state } = useSidebar();
  const label = state === 'expanded' ? 'Replier la barre latérale' : 'Déplier la barre latérale';
  return (
    <button
      type="button"
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label={label}
      title={label}
      tabIndex={-1}
      onClick={toggleSidebar}
      className={cn(
        'absolute inset-y-0 z-20 hidden w-4 transition-all ease-linear after:absolute after:inset-y-0 after:start-1/2 after:w-[2px] hover:after:bg-line sm:flex ltr:-translate-x-1/2 rtl:-translate-x-1/2 dark:hover:after:bg-night-line',
        'group-data-[side=left]:-right-4 group-data-[side=right]:left-0',
        'in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize',
        '[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize',
        className
      )}
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn('flex flex-col gap-2 p-2', className)}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn('flex flex-col gap-2 p-2', className)}
      {...props}
    />
  );
}

/** Scrolls in both states: the back-office has more entries than a laptop screen holds, even as icons. */
function SidebarContent({ className, ...props }: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain',
        // Folded, the rail is as wide as its icons: a scrollbar would cut them. It still scrolls.
        'group-data-[collapsible=icon]:[scrollbar-width:none] group-data-[collapsible=icon]:[&::-webkit-scrollbar]:hidden',
        className
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn('relative flex w-full min-w-0 flex-col p-2', className)}
      {...props}
    />
  );
}

const sidebarGroupLabelClass =
  'flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-bold tracking-[0.08em] text-ink-3 uppercase transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 dark:text-snow-3';

function SidebarGroupLabel({
  className,
  ...props
}: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-group-label"
      data-sidebar="group-label"
      className={cn(sidebarGroupLabelClass, className)}
      {...props}
    />
  );
}

const INSTANT = { duration: 0 } as const;

/**
 * A nav group that folds under its title (Animate UI collapsible: the panel slides and blurs out, the chevron
 * turns). On the desktop icon rail the titles are hidden, so every group is shown open and its trigger is
 * disabled; the fold the user chose comes back when the rail expands. Only a click on the title animates:
 * the first paint and the rail switch apply the fold at once, so they never fight the rail's own animation.
 */
function SidebarCollapsibleGroup({
  title,
  open,
  onOpenChange,
  hasActive = false,
  className,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The current page is in this group: a brand dot on the title says so while it is folded. */
  hasActive?: boolean;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const { isMobile, state } = useSidebar();
  const rail = state === 'collapsed' && !isMobile;
  const [animated, setAnimated] = React.useState(false);
  const [lastRail, setLastRail] = React.useState(rail);
  if (rail !== lastRail) {
    setLastRail(rail);
    setAnimated(false);
  }
  const shown = open || rail;

  return (
    <CollapsiblePrimitive.Root
      open={shown}
      disabled={rail}
      onOpenChange={(next) => {
        setAnimated(true);
        onOpenChange(next);
      }}
      render={<SidebarGroup className={className} />}
    >
      <CollapsiblePrimitive.Trigger
        data-slot="sidebar-group-label"
        data-sidebar="group-label"
        className={cn(
          sidebarGroupLabelClass,
          'w-full cursor-pointer gap-1.5 text-left outline-hidden hover:text-ink focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default dark:hover:text-white',
          'group-data-[collapsible=icon]:pointer-events-none'
        )}
      >
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3 shrink-0 -rotate-90 stroke-[2.5] in-data-panel-open:rotate-0 motion-safe:transition-[rotate] motion-safe:duration-200 motion-safe:ease-out"
        />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {hasActive && !shown && (
          <span
            aria-hidden="true"
            data-testid="group-active-dot"
            className="size-1.5 shrink-0 rounded-full bg-brand dark:bg-brand-vif"
          />
        )}
      </CollapsiblePrimitive.Trigger>
      <CollapsiblePrimitive.Panel keepMounted transition={animated ? undefined : INSTANT}>
        {children}
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  );
}

function SidebarGroupContent({
  className,
  ...props
}: React.ComponentProps<'div'>): React.ReactElement {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn('w-full text-sm', className)}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<'ul'>): React.ReactElement {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn('flex w-full min-w-0 flex-col gap-0.5', className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<'li'>): React.ReactElement {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn('group/menu-item relative', className)}
      {...props}
    />
  );
}

// Hover and active grounds are what the animated highlight reads and glides between items.
const sidebarMenuButtonVariants = cva(
  'peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left font-narrow text-xs font-semibold tracking-wider uppercase outline-hidden transition-[width,height,padding] hover:bg-paper-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-active:bg-paper-2 data-active:font-bold data-active:text-brand data-active:ring-1 data-active:ring-line data-active:ring-inset group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! dark:hover:bg-night-2 dark:hover:text-white dark:data-active:bg-night-2 dark:data-active:text-brand-vif dark:data-active:ring-night-line [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate',
  {
    variants: {
      size: {
        default: 'h-8',
        lg: 'h-12 group-data-[collapsible=icon]:p-0!',
      },
    },
    defaultVariants: { size: 'default' },
  }
);

function SidebarMenuButton({
  render,
  isActive = false,
  size = 'default',
  tooltip,
  tooltipBadge,
  className,
  ...props
}: useRender.ComponentProps<'button'> &
  React.ComponentProps<'button'> & {
    isActive?: boolean;
    /** Label shown to the right of the icon while the rail is collapsed. */
    tooltip?: string;
    tooltipBadge?: string;
  } & VariantProps<typeof sidebarMenuButtonVariants>): React.ReactElement {
  const { isMobile, state } = useSidebar();
  const comp = useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      { className: cn(sidebarMenuButtonVariants({ size }), className) },
      props
    ),
    render,
    state: { slot: 'sidebar-menu-button', sidebar: 'menu-button', size, active: isActive },
  });

  if (!tooltip) return comp;
  return (
    <Tooltip
      content={tooltip}
      badge={tooltipBadge}
      side="right"
      disabled={state !== 'collapsed' || isMobile}
    >
      {comp as Parameters<typeof Tooltip>[0]['children']}
    </Tooltip>
  );
}

export {
  PanelLeft,
  Sidebar,
  SidebarCollapsibleGroup,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  useSidebar,
};
