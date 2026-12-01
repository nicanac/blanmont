'use client';

import React from 'react';
import DeleteBlogButton from './DeleteBlogButton';
import { AdminEditLink, AdminPublicLink, AdminRowActions } from '../../components/AdminRowActions';
import { useTableSort } from '../../components/useTableSort';
import { SortableTh, TableSortPicker, TableSortStatus } from '../../components/SortableTable';
import type { SortColumns, SortState } from '../../components/table-sort';

/** What the list needs of a post: no body, so the page does not ship every article to the browser. */
export interface BlogPostRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  author: string;
  category: string;
  isPublished: boolean;
  /** Publication day as a UTC timestamp, null when the stored date cannot be read. */
  publishedTs: number | null;
  /** The same day as the page prints it (formatted on the server). */
  dateLabel: string;
}

type BlogSortKey = 'article' | 'auteur' | 'categorie' | 'date' | 'statut';

const BLOG_SORT_COLUMNS: SortColumns<BlogPostRow, BlogSortKey> = {
  article: { label: 'Article', value: (p) => p.title },
  auteur: { label: 'Auteur', value: (p) => [p.author, -(p.publishedTs ?? 0)] },
  categorie: { label: 'Catégorie', value: (p) => [p.category, -(p.publishedTs ?? 0)] },
  date: { label: 'Date', value: (p) => p.publishedTs },
  // Published first, then drafts; newest first inside each.
  statut: { label: 'Statut', value: (p) => [p.isPublished ? 0 : 1, -(p.publishedTs ?? 0)] },
};

/** getBlogPosts returns the newest first. */
const BLOG_DEFAULT_SORT: SortState<BlogSortKey> = { key: 'date', direction: 'desc' };

const th = 'px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3';

export default function BlogPostsTable({ posts }: { posts: BlogPostRow[] }): React.ReactElement {
  const table = useTableSort({ rows: posts, columns: BLOG_SORT_COLUMNS, defaultSort: BLOG_DEFAULT_SORT });

  return (
    <div id="blog-table-section" className="rounded-sm border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden">
      <div className="overflow-x-auto table-stack">
        <TableSortPicker table={table} />
        <table className="min-w-full divide-y divide-line dark:divide-night-line">
          <thead className="bg-paper-2 dark:bg-night-3">
            <tr>
              <SortableTh table={table} column="article" className={th} />
              <SortableTh table={table} column="auteur" className={th} />
              <SortableTh table={table} column="categorie" className={th} />
              <SortableTh table={table} column="date" className={th} />
              <SortableTh table={table} column="statut" className={th} />
              <th scope="col" className="px-6 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line dark:divide-night-line bg-paper dark:bg-night-2 text-xs">
            {table.rows.map((post) => (
              <tr key={post.id} className="hover:bg-paper-2/60 dark:hover:bg-night-3/60 transition-colors">
                <td className="px-6 py-4">
                  <div>
                    <p className="font-bold text-ink dark:text-white truncate max-w-xs">
                      {post.title}
                    </p>
                    <p className="text-xs text-ink-3 dark:text-snow-3 truncate max-w-xs">{post.excerpt}</p>
                  </div>
                </td>
                <td data-label="Auteur" className="whitespace-nowrap px-6 py-4 text-ink-2 dark:text-snow-2 font-medium">
                  {post.author}
                </td>
                <td data-label="Catégorie" className="whitespace-nowrap px-6 py-4">
                  <span className="inline-flex rounded-full bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink-3 dark:text-snow-3">
                    {post.category}
                  </span>
                </td>
                <td data-label="Date" className="whitespace-nowrap px-6 py-4 text-ink-3 dark:text-snow-3 tabular-nums">
                  {post.dateLabel}
                </td>
                <td data-label="Statut" className="whitespace-nowrap px-6 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider border ${
                      post.isPublished
                        ? 'bg-vert/10 text-vert border-vert/30'
                        : 'bg-ambre/10 text-ambre border-ambre/30'
                    }`}
                  >
                    {post.isPublished ? 'Publié' : 'Brouillon'}
                  </span>
                </td>
                <td data-label="Actions" className="whitespace-nowrap px-6 py-4 text-right">
                  <AdminRowActions>
                    <AdminPublicLink href={`/blog/${post.slug}`} itemName={post.title} />
                    <AdminEditLink href={`/admin/blog/${post.id}/edit`} itemName={post.title} />
                    <DeleteBlogButton postId={post.id} postTitle={post.title} />
                  </AdminRowActions>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <TableSortStatus table={table} />
      </div>
    </div>
  );
}
