'use client';

import React, { useState } from 'react';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import Link from 'next/link';
import Image from 'next/image';
import { BlogPost } from '../../../types';
import { NewspaperIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { parseDateInfo } from '@/app/lib/carreVert';
import Badge from '@/app/components/ui/Badge';

interface BlogCardProps {
  post: BlogPost;
  featured?: boolean;
}

function formatDate(dateString: string): string {
  const info = parseDateInfo(dateString);
  if (!info) return dateString;
  try {
    const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return utcDate.toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return info.displayDate;
  }
}

function isValidImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed.includes('placehold.co') ||
    trimmed.includes('via.placeholder') ||
    trimmed.includes('placeholder') ||
    trimmed === 'null' ||
    trimmed === 'undefined'
  ) {
    return false;
  }
  return true;
}

function getInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function BlogCard({ post, featured = false }: BlogCardProps): React.ReactElement {
  const [imgError, setImgError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const hasCoverImage = isValidImageUrl(post.coverImage) && !imgError;
  const hasAvatar = isValidImageUrl(post.authorAvatar) && !avatarError;

  return (
    <Link
      href={`/blog/${post.slug}`}
      // Flat map sheet: hairline neatline, paper ground, crisp corners; hover only inks the rule.
      className={`group flex flex-col rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden transition-colors duration-150 hover:border-brand dark:hover:border-brand-vif focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand ${
        featured ? 'lg:col-span-2' : ''
      }`}
    >
      {/* ──── Cover Image / Graphic Fallback ──── */}
      <div
        className={`relative w-full overflow-hidden bg-night-2 ${
          featured ? 'aspect-[16/9] sm:aspect-[2/1]' : 'aspect-[16/10]'
        }`}
      >
        {hasCoverImage ? (
          <Image
            src={post.coverImage!}
            alt={post.title}
            fill
            unoptimized={!canOptimizeImage(post.coverImage)}
            onError={() => setImgError(true)}
            className="object-cover"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
        ) : (
          /* High-craft editorial article fallback */
          <div className="relative h-full w-full bg-night-2 flex flex-col justify-between p-6 select-none overflow-hidden">
            {/* Background watermark */}
            <svg
              className="pointer-events-none absolute -right-8 -bottom-8 h-48 w-48 text-snow/5"
              viewBox="0 0 100 100"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="3" fill="none" />
              <path d="M50 10 L50 90 M10 50 L90 50" stroke="currentColor" strokeWidth="2" />
            </svg>

            <div className="relative z-10 flex items-center justify-between">
              <span className="text-xs font-narrow tabular-nums uppercase tracking-widest text-snow-3">
                CC SAINT-MARTIN
              </span>
              <NewspaperIcon className="h-6 w-6 md:h-6 md:w-6 text-brand/50" aria-hidden="true" />
            </div>

            <div className="relative z-10 space-y-1">
              <p className="font-semiwide text-base sm:text-lg font-bold text-snow line-clamp-2 leading-snug">
                {post.title}
              </p>
            </div>
          </div>
        )}

        {/* Category Badge */}
        <div className="absolute top-3 left-3 z-10">
          <Badge
            variant="neutral"
            size="sm"
            className="border border-line dark:border-night-line"
          >
            {post.category || 'Actualité'}
          </Badge>
        </div>
      </div>

      {/* ──── Card Content ──── */}
      <div className="p-5 sm:p-6 flex flex-col flex-grow justify-between space-y-4">
        <div className="space-y-2">
          <h2
            className={`font-semiwide font-bold text-ink dark:text-snow group-hover:text-brand dark:group-hover:text-brand-vif transition-colors duration-150 leading-snug line-clamp-2 ${
              featured ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
            }`}
          >
            {post.title}
          </h2>

          <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 line-clamp-2 leading-relaxed">
            {post.excerpt}
          </p>
        </div>

        {/* Author & Date Footer */}
        <div className="pt-3 border-t border-line dark:border-night-line flex items-center justify-between text-xs text-ink-3 dark:text-snow-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Author Avatar with initials fallback */}
            <div className="relative h-7 w-7 md:h-7 md:w-7 shrink-0 overflow-hidden rounded-full bg-night-2 dark:bg-night-line border border-line dark:border-night-line-strong flex items-center justify-center text-xs font-bold text-snow">
              {hasAvatar ? (
                <Image
                  src={post.authorAvatar!}
                  alt=""
                  fill
                  unoptimized={!canOptimizeImage(post.authorAvatar)}
                  onError={() => setAvatarError(true)}
                  className="object-cover"
                  sizes="28px"
                />
              ) : (
                <span>{getInitials(post.author)}</span>
              )}
            </div>
            <span className="font-semibold text-ink dark:text-snow truncate max-w-[120px]">
              {post.author}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 tabular-nums text-ink-3 dark:text-snow-3">
            <CalendarDaysIcon className="h-3.5 w-3.5 text-ink-3 dark:text-snow-3" aria-hidden="true" />
            <span>{formatDate(post.publishedAt)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
