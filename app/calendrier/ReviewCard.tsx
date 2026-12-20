'use client';

import React from 'react';
import Image from 'next/image';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/20/solid';
import type { EventReview } from '../types';
import { useGroupLabels } from '../context/GroupLabelsContext';
import { parseDateInfo } from '../lib/carreVert';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

function getInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Short French date of a debrief (« 5 déc. 2026 »), empty when unreadable. */
function reviewDate(createdAt: string | undefined): string {
  if (!createdAt) return '';
  const info = parseDateInfo(createdAt);
  if (!info) return '';
  const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
  return utcDate.toLocaleDateString('fr-FR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * One member's debrief in the ride sheet: author, stars, tags, story, Strava link, and the
 * delete button for its author or an admin.
 */
export default function ReviewCard({
  review: rev,
  canDelete,
  onDelete,
}: {
  review: EventReview;
  /** Mounted, and the reader wrote it or is an admin. */
  canDelete: boolean;
  onDelete: (memberId: string) => void;
}): React.ReactElement {
  const { fullName: groupFullName } = useGroupLabels();
  const revDate = reviewDate(rev.createdAt);

  return (
    <div
      className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-4 sm:p-5 space-y-3 shadow-2xs"
    >
      {/* Author Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {rev.memberPhotoUrl ? (
            <div className="relative h-9 w-9 sm:h-10 sm:w-10 shrink-0 overflow-hidden rounded-full border border-line dark:border-night-line">
              <Image
                src={rev.memberPhotoUrl}
                alt={rev.memberName}
                fill
                unoptimized={!canOptimizeImage(rev.memberPhotoUrl)}
                sizes="40px"
                className="object-cover"
              />
            </div>
          ) : (
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-night-2 dark:bg-night-line text-xs font-bold text-white shrink-0 select-none">
              {getInitials(rev.memberName)}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink dark:text-white truncate">
                {rev.memberName}
              </span>
              {rev.memberGroup && (
                <span className="rounded-xs border border-line dark:border-night-line bg-paper dark:bg-night-2 px-1.5 py-0.5 text-xs font-bold uppercase text-ink-3 dark:text-snow-3 shrink-0">
                  {groupFullName(rev.memberGroup)}
                </span>
              )}
            </div>
            <span className="text-xs text-ink-3 dark:text-snow-3">
              {revDate}
            </span>
          </div>
        </div>

        {/* Star Rating Display */}
        <div className="flex items-center gap-1 shrink-0 self-start sm:self-auto pt-0.5 sm:pt-0">
          {[1, 2, 3, 4, 5].map((star) => (
            <StarIcon
              key={star}
              className={`h-4 w-4 ${
                star <= rev.rating
                  ? 'text-ambre'
                  : 'text-line dark:text-night-line'
              }`}
            />
          ))}
          <span className="ml-1 text-xs font-bold text-ink dark:text-white tabular-nums">
            {rev.rating}/5
          </span>
        </div>
      </div>

      {/* Evaluation Tags Strip */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {rev.effort && (
          <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
            <span>Effort :</span>
            <span className="capitalize">{rev.effort}</span>
          </span>
        )}

        {rev.pace && (
          <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
            <span>Allure :</span>
            <span className="capitalize">{rev.pace.replace('-', ' ')}</span>
          </span>
        )}

        {rev.roadCondition && (
          <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
            <span>Route :</span>
            <span className="capitalize">{rev.roadCondition}</span>
          </span>
        )}

        {rev.weatherEncountered && (
          <span className="inline-flex items-center gap-1 rounded-full bg-paper dark:bg-night-2 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink dark:text-snow">
            <span>Météo :</span>
            <span className="capitalize">{rev.weatherEncountered}</span>
          </span>
        )}
      </div>

      {/* Comment text */}
      <p className="text-xs text-ink-2 dark:text-snow-2 leading-relaxed whitespace-pre-line">
        {rev.comment}
      </p>

      {/* Footer of Review: Strava link + Moderation */}
      <div className="flex items-center justify-between pt-2 border-t border-line dark:border-night-line text-xs">
        {rev.stravaActivityUrl ? (
          <a
            href={rev.stravaActivityUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-2 dark:text-snow-2 underline decoration-strava decoration-2 underline-offset-2 hover:text-ink dark:hover:text-snow"
          >
            <span>Activité Strava du coureur</span>
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
          </a>
        ) : (
          <span />
        )}

        {canDelete && (
          <button
            type="button"
            onClick={() => onDelete(rev.memberId)}
            className="min-h-[44px] inline-flex items-center text-xs font-semibold text-ink-3 dark:text-snow-3 hover:text-brand transition-colors cursor-pointer"
          >
            Supprimer
          </button>
        )}
      </div>
    </div>
  );
}
