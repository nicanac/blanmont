'use client';

import React, { useState } from 'react';
import { XMarkIcon, PlayIcon, CheckIcon } from '@heroicons/react/24/outline';
import { useFocusTrap } from '@/app/hooks/useFocusTrap';
import { cn } from '@/app/utils/cn';

export interface TutorialTabConfig {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
  content: React.ReactNode;
}

export interface AdminTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTour?: () => void;
  title: string;
  badge?: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColorClass?: string;
  tabs: TutorialTabConfig[];
  tourButtonLabel?: string;
  /** Tab opened first (defaults to the first one). */
  initialTab?: string;
}

export default function AdminTutorialModal({
  isOpen,
  onClose,
  onStartTour,
  title,
  badge = 'Guide d’utilisation',
  subtitle = 'Consultez les bonnes pratiques ou lancez le guidage interactif pas-à-pas.',
  icon: HeaderIcon,
  iconColorClass = 'bg-brand/20 text-brand border-brand/40',
  tabs,
  tourButtonLabel = 'Lancer la visite guidée',
  initialTab,
}: AdminTutorialModalProps): React.ReactElement | null {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? tabs[0]?.id ?? '');
  const modalRef = useFocusTrap<HTMLDivElement>({ isOpen, onClose });

  if (!isOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTab) || tabs[0];

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-tutorial-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-4xl rounded-md border border-line dark:border-night-line bg-paper dark:bg-night text-ink dark:text-snow shadow-[0_25px_50px_-12px_rgba(13,16,19,0.45)] overflow-hidden z-10 my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line dark:border-night-line px-6 py-4 bg-paper-2 dark:bg-night-2">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-md border',
                iconColorClass
              )}
            >
              <HeaderIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="admin-tutorial-title"
                  className="text-base font-wide font-extrabold uppercase tracking-tight text-ink dark:text-white"
                >
                  {title}
                </h2>
                <span className="rounded-full bg-paper dark:bg-night-line border border-line dark:border-night-line px-2 py-0.5 text-xs font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  {badge}
                </span>
              </div>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-ink-3 dark:text-snow-3 hover:bg-black/5 dark:hover:bg-white/5 hover:text-ink dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-col sm:flex-row border-b border-line dark:border-night-line bg-paper dark:bg-night divide-y sm:divide-y-0 divide-line dark:divide-night-line">
          {tabs.map((tab) => {
            const isActive = tab.id === (currentTab?.id || '');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
                className={cn(
                  'flex-1 min-w-0 flex items-center justify-between sm:justify-center gap-2 px-3 sm:px-4 py-3 text-xs font-narrow font-bold uppercase tracking-wider transition-colors cursor-pointer',
                  isActive
                    ? 'border-l-4 sm:border-l-0 sm:border-b-2 border-brand text-brand dark:text-white bg-paper-2 dark:bg-white/5'
                    : 'border-l-4 sm:border-l-0 sm:border-b-2 border-transparent text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-white hover:bg-paper-2/50 dark:hover:bg-white/[0.02]'
                )}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 truncate">
                  {tab.icon && <tab.icon className="h-4 w-4 shrink-0" />}
                  <span className="truncate">{tab.label}</span>
                </div>
                {tab.badge && (
                  <span
                    className={cn(
                      'shrink-0 ml-1 rounded-full px-1.5 py-0.2 text-micro font-narrow font-bold uppercase tracking-wider border',
                      tab.badge === 'Débutant' || tab.badge === 'Essentiel'
                        ? 'bg-vert/10 text-vert-strong dark:text-vert-vif border-vert/30'
                        : tab.badge === 'Confirmé'
                        ? 'bg-hydro/8 text-hydro dark:text-hydro-soft border-hydro/30'
                        : tab.badge === 'Avancé'
                        ? 'bg-ambre/15 text-ambre border-ambre/30'
                        : 'bg-paper-2 dark:bg-night-3 text-ink-3 dark:text-snow-3 border-line dark:border-night-line'
                    )}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-6 max-h-[60vh] overflow-y-auto space-y-6">
          {currentTab?.content}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-line dark:border-night-line bg-paper-2 dark:bg-night-2 px-6 py-4">
          {onStartTour ? (
            <button
              type="button"
              onClick={onStartTour}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong px-4 py-2.5 text-xs font-narrow font-bold uppercase tracking-[0.07em] text-white transition-colors cursor-pointer active:translate-y-px"
            >
              <PlayIcon className="h-4 w-4" />
              <span>{tourButtonLabel}</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 hover:bg-line dark:hover:bg-night-3 px-5 py-2.5 text-xs font-narrow font-bold uppercase tracking-wider text-ink dark:text-white transition-colors cursor-pointer active:translate-y-px"
          >
            <CheckIcon className="h-4 w-4 text-vert" />
            <span>Compris, fermer</span>
          </button>
        </div>
      </div>
    </div>
  );
}
