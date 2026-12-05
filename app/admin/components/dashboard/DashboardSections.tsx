'use client';

import React from 'react';
import { motion, MotionConfig } from 'motion/react';
import { Bars3Icon, ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import SquishSwitch from '@/app/components/reactbits/SquishSwitch';
import { cn } from '@/app/utils/cn';
import { Select } from '@/app/components/ui/Select';
import { useDashboardLayout } from './DashboardLayoutContext';
import { useDragReorder, type DragView } from './useDragReorder';
import {
  DASHBOARD_SECTIONS,
  DASHBOARD_ZONES,
  DASHBOARD_ZONE_LABELS,
  canStepSection,
  moveSection,
  setSectionHidden,
  stepSection,
  zoneOfSection,
  type DashboardLayout,
  type DashboardSectionId,
  type DashboardZone,
} from '../../lib/dashboard-layout';

const iconButton =
  'inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-sm border border-line text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-40 dark:border-night-line dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';

/** Where a section sits now, said in words (status region after a move). */
function positionText(layout: DashboardLayout, id: DashboardSectionId): string {
  const zone = zoneOfSection(layout, id);
  const index = layout.zones[zone].indexOf(id);
  return `${DASHBOARD_SECTIONS[id].title} : ${DASHBOARD_ZONE_LABELS[zone].toLowerCase()}, position ${index + 1} sur ${layout.zones[zone].length}.`;
}

/**
 * The sections of the Quartier Général in the admin's order: a full-width top band, then the main
 * and side columns. In customise mode each section gets a toolbar (drag handle, move buttons,
 * column picker, show/hide switch — React Bits SquishSwitch) and its content shrinks to a preview.
 */
export default function DashboardSections({
  sections,
}: {
  /** Content of each section, rendered on the server; null = nothing to show right now. */
  sections: Record<DashboardSectionId, React.ReactNode>;
}): React.ReactElement {
  const { layout, setLayout, editing, announce } = useDashboardLayout();

  const drag = useDragReorder<DashboardZone>({
    zones: layout.zones,
    onDrop: (id, target) => {
      const section = id as DashboardSectionId;
      const next = moveSection(layout, section, target.zone, target.index);
      setLayout(next);
      announce(positionText(next, section));
    },
    onCancel: () => announce('Déplacement annulé.'),
  });

  const isShown = (id: DashboardSectionId): boolean =>
    !layout.hidden.includes(id) && sections[id] !== null && sections[id] !== undefined && sections[id] !== false;

  const zoneHasContent = (zone: DashboardZone): boolean => layout.zones[zone].some(isShown);
  const mainFull = editing || zoneHasContent('main');
  const sideFull = editing || zoneHasContent('side');

  const renderZone = (zone: DashboardZone, className: string): React.ReactElement | null => {
    const ids = layout.zones[zone];
    if (!editing && !zoneHasContent(zone)) return null;
    return (
      <div
        ref={drag.zoneRef(zone)}
        aria-label={editing ? DASHBOARD_ZONE_LABELS[zone] : undefined}
        role={editing ? 'list' : undefined}
        className={cn(
          'relative',
          className,
          editing && 'min-h-24 rounded-md border border-dashed border-line-strong p-2 dark:border-night-line-strong'
        )}
      >
        {editing && ids.length === 0 && (
          <p className="px-3 py-6 text-center font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
            {DASHBOARD_ZONE_LABELS[zone]} vide : glissez une section ici
          </p>
        )}
        {ids.map((id) =>
          editing ? (
            <SectionFrame
              key={id}
              id={id}
              layout={layout}
              view={drag.view}
              handle={drag.handleProps(id, zone)}
              content={sections[id]}
              onChange={(next, message) => {
                setLayout(next);
                announce(message ?? positionText(next, id));
              }}
            />
          ) : isShown(id) ? (
            <motion.div key={id} layout="position" data-reorder-id={id} data-dashboard-section={id}>
              {sections[id]}
            </motion.div>
          ) : null
        )}
        {drag.view?.marker?.zone === zone && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 z-30 h-0.5 -translate-y-1/2 bg-brand"
            style={{ top: drag.view.marker.top }}
          >
            <span className="absolute -left-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-xs border-2 border-brand bg-paper dark:bg-night" />
          </div>
        )}
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}>
      <div className="space-y-6">
        {renderZone('top', 'space-y-5')}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {renderZone('main', cn('space-y-6', sideFull ? 'lg:col-span-8' : 'lg:col-span-12'))}
          {renderZone('side', cn('space-y-6', mainFull ? 'lg:col-span-4' : 'lg:col-span-12'))}
        </div>
      </div>
    </MotionConfig>
  );
}

function SectionFrame({
  id,
  layout,
  view,
  handle,
  content,
  onChange,
}: {
  id: DashboardSectionId;
  layout: DashboardLayout;
  view: DragView<DashboardZone> | null;
  handle: { onPointerDown: (event: React.PointerEvent<HTMLElement>) => void; style: React.CSSProperties };
  content: React.ReactNode;
  onChange: (next: DashboardLayout, message?: string) => void;
}): React.ReactElement {
  const meta = DASHBOARD_SECTIONS[id];
  const hidden = layout.hidden.includes(id);
  const empty = content === null || content === undefined || content === false;
  const zone = zoneOfSection(layout, id);
  const lifted = view?.id === id;
  const titleId = `dashboard-frame-${id}`;

  return (
    <motion.div
      layout="position"
      role="listitem"
      aria-labelledby={titleId}
      data-reorder-id={id}
      data-dashboard-section={id}
      style={lifted ? { translate: `${view.dx}px ${view.dy}px` } : undefined}
      className={cn(
        'rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night',
        lifted && 'pointer-events-none relative z-20 scale-[1.01] shadow-[0_10px_25px_-5px_rgba(22,24,27,0.2)]',
        hidden && 'opacity-70'
      )}
    >
      {/* One row when the frame is wide enough; in the narrow side column the controls wrap under the title. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line px-2 py-2 dark:border-night-line">
        <button
          type="button"
          aria-label={`Glisser la section ${meta.title}`}
          className={cn(iconButton, 'border-transparent')}
          {...handle}
        >
          <Bars3Icon className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 basis-40">
          <p id={titleId} className="truncate font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
            {meta.title}
          </p>
          <p className="truncate text-xs text-ink-3 dark:text-snow-3">{hidden ? 'Masquée sur le tableau de bord' : meta.hint}</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-label={`Monter la section ${meta.title}`}
            disabled={!canStepSection(layout, id, -1)}
            onClick={() => onChange(stepSection(layout, id, -1))}
            className={iconButton}
          >
            <ChevronUpIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Descendre la section ${meta.title}`}
            disabled={!canStepSection(layout, id, 1)}
            onClick={() => onChange(stepSection(layout, id, 1))}
            className={iconButton}
          >
            <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <label className="sr-only" htmlFor={`${titleId}-zone`}>
            Emplacement de la section {meta.title}
          </label>
          <Select
            id={`${titleId}-zone`}
            value={zone}
            onChange={(event) => {
              const target = event.target.value as DashboardZone;
              onChange(moveSection(layout, id, target, layout.zones[target].length));
            }}
            className="h-9 rounded-sm border border-line bg-white py-0 pl-2 pr-8 font-narrow text-xs font-bold uppercase tracking-wider text-ink focus:border-ink focus:outline-none focus:ring-0 dark:border-night-line dark:bg-night-2 dark:text-snow"
          >
            {DASHBOARD_ZONES.map((z) => (
              <option key={z} value={z}>
                {DASHBOARD_ZONE_LABELS[z]}
              </option>
            ))}
          </Select>
          <SquishSwitch
            checked={!hidden}
            onChange={(shown) =>
              onChange(setSectionHidden(layout, id, !shown), `${meta.title} ${shown ? 'affichée' : 'masquée'}.`)
            }
            ariaLabel={`Afficher la section ${meta.title}`}
            width={44}
            height={24}
            radius={4}
            stretch={30}
            className="ml-1"
          />
        </div>
      </div>
      {!hidden && (
        // A preview: short, and not clickable while the layout is being arranged.
        <div inert className="max-h-52 overflow-hidden p-2 opacity-90">
          {empty ? (
            <p className="px-2 py-4 text-xs text-ink-3 dark:text-snow-3">
              Rien à afficher pour l’instant : la section apparaîtra dès qu’il y aura quelque chose.
            </p>
          ) : (
            content
          )}
        </div>
      )}
    </motion.div>
  );
}
