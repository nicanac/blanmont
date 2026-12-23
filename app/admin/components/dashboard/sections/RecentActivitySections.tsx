import React from 'react';
import Link from 'next/link';
import {
  ArrowRightIcon,
  CameraIcon,
  ClipboardDocumentListIcon,
  WindowIcon,
} from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { logCategoryLabel } from '@/app/admin/logs/labels';
import { formatDashboardDate, type AdminDashboardData } from '../../../lib/dashboard-data';

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-BE', {
      timeZone: 'Europe/Brussels',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function RecentPostsSection({
  recentPosts,
  albumCount,
  photoTotal,
}: Pick<AdminDashboardData, 'recentPosts' | 'albumCount' | 'photoTotal'>): React.ReactElement {
  return (
    <section
      aria-labelledby="recent-posts-heading"
      className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden"
    >
      <div className="border-b border-line dark:border-night-line px-5 py-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="recent-posts-heading"
            className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
          >
            Derniers articles &amp; médias
          </h2>
          <p className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">
            Carnet de route, galeries photos et bannière d&apos;accueil
          </p>
        </div>
        <Link
          href="/admin/blog"
          className="inline-flex items-center gap-1 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
        >
          <span>Voir tout le blog</span>
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="overflow-x-auto table-stack">
        <table className="min-w-full divide-y divide-line dark:divide-night-line">
          <caption className="sr-only">Derniers articles publiés ou en brouillon</caption>
          <thead className="bg-paper-2 dark:bg-night">
            <tr>
              <th
                scope="col"
                className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Titre
              </th>
              <th
                scope="col"
                className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Auteur
              </th>
              <th
                scope="col"
                className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Date
              </th>
              <th
                scope="col"
                className="px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Statut
              </th>
              <th
                scope="col"
                className="px-5 py-2.5 text-right font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line dark:divide-night-line bg-paper dark:bg-night-2 text-xs">
            {recentPosts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-ink-3 dark:text-snow-3">
                  Aucun article publié pour le moment.{' '}
                  <Link
                    href="/admin/blog/new"
                    className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                  >
                    Créer un premier article
                  </Link>
                </td>
              </tr>
            ) : (
              recentPosts.map((post) => (
                <tr
                  key={post.id}
                  className="hover:bg-paper-2 dark:hover:bg-night-3 transition-colors"
                >
                  <td className="px-5 py-3.5">
                    <div>
                      <p className="font-bold text-ink dark:text-snow truncate max-w-sm">
                        {post.title}
                      </p>
                      <p className="font-narrow text-xs uppercase tracking-wider text-ink-3 dark:text-snow-3">
                        {post.category || 'Actualité'}
                      </p>
                    </div>
                  </td>
                  <td
                    data-label="Auteur"
                    className="whitespace-nowrap px-5 py-3.5 font-medium text-ink-2 dark:text-snow-2"
                  >
                    {post.author}
                  </td>
                  <td
                    data-label="Date"
                    className="whitespace-nowrap px-5 py-3.5 text-ink-3 dark:text-snow-3 tabular-nums"
                  >
                    {formatDashboardDate(post.publishedAt)}
                  </td>
                  <td data-label="Statut" className="whitespace-nowrap px-5 py-3.5">
                    <Badge variant={post.isPublished ? 'success' : 'warning'} size="sm">
                      {post.isPublished ? 'En ligne' : 'Brouillon'}
                    </Badge>
                  </td>
                  <td
                    data-label="Action"
                    className="whitespace-nowrap px-5 py-3.5 text-right font-narrow"
                  >
                    <Link
                      href={`/admin/blog/${post.id}/edit`}
                      className="font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                    >
                      Modifier
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-line dark:border-night-line bg-paper-2 dark:bg-night px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <Link
          href="/admin/galerie"
          className="inline-flex items-center gap-2 font-semibold text-ink dark:text-snow hover:text-brand-strong dark:hover:text-brand-soft"
        >
          <CameraIcon className="h-4 w-4 text-brand" aria-hidden="true" />
          <span>
            Galeries photos ({albumCount} albums · {photoTotal} photos)
          </span>
        </Link>
        <Link
          href="/admin/hero"
          className="inline-flex items-center gap-1.5 font-narrow font-bold uppercase tracking-wider text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
        >
          <WindowIcon className="h-4 w-4" aria-hidden="true" />
          <span>Bannière accueil</span>
        </Link>
      </div>
    </section>
  );
}

export function RecentLogsSection({
  recentLogs,
}: Pick<AdminDashboardData, 'recentLogs'>): React.ReactElement {
  return (
    <section
      aria-labelledby="recent-logs-heading"
      className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
        <div className="flex items-center gap-2">
          <ClipboardDocumentListIcon className="h-4 w-4 text-brand" aria-hidden="true" />
          <h2
            id="recent-logs-heading"
            className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow"
          >
            Journal d&apos;activité récent
          </h2>
        </div>
        <Link
          href="/admin/logs"
          className="inline-flex items-center gap-1 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
        >
          <span>Journal complet</span>
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {recentLogs.length === 0 ? (
        <p className="text-xs text-ink-3 dark:text-snow-3 py-2">
          Aucune entrée récente ce mois-ci dans le journal d&apos;audit.
        </p>
      ) : (
        <ul className="divide-y divide-line dark:divide-night-line text-xs">
          {recentLogs.map((log) => (
            <li
              key={log.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="font-semibold text-ink dark:text-snow truncate">{log.title}</p>
                <p className="text-ink-3 dark:text-snow-3 tabular-nums">
                  {formatShortTime(log.timestamp)} · {log.user?.userName || 'Système'}
                </p>
              </div>
              <Badge
                variant={
                  log.severity === 'security' || log.severity === 'error'
                    ? 'danger'
                    : log.severity === 'warn'
                      ? 'warning'
                      : 'paper'
                }
                size="sm"
              >
                {logCategoryLabel(log.category)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
