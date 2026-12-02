'use client';

import React from 'react';
import Link from 'next/link';
import DeleteBlogButton from './DeleteBlogButton';
import AdminSection from '../../components/AdminSection';
import {
  adminQuietLinkClass,
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminTheadClass,
  adminThClass,
} from '../../components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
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

export default function BlogPostsTable({ posts }: { posts: BlogPostRow[] }): React.ReactElement {
  const table = useTableSort({
    rows: posts,
    columns: BLOG_SORT_COLUMNS,
    defaultSort: BLOG_DEFAULT_SORT,
  });

  return (
    <AdminSection
      id="blog-table-section"
      tone="band"
      flush
      title="Carnet de route"
      aside={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link
            href="/blog"
            target="_blank"
            rel="noopener noreferrer"
            className={adminQuietLinkClass}
          >
            Voir la rubrique News
          </Link>
          <Link href="/admin/galerie" className={adminQuietLinkClass}>
            Galeries photos
          </Link>
        </div>
      }
    >
      {posts.length === 0 ? (
        <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">
          Aucun article publié pour le moment.{' '}
          <Link
            href="/admin/blog/new"
            className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
          >
            Rédiger le premier article
          </Link>
        </p>
      ) : (
        <div className={cn(adminTableFrameClass, 'table-stack')}>
          <TableSortPicker table={table} />
          <table className={adminTableClass}>
            <caption className="sr-only">Articles du blog, publiés et brouillons</caption>
            <thead className={adminTheadClass}>
              <tr>
                <SortableTh table={table} column="article" className={adminThClass} />
                <SortableTh table={table} column="auteur" className={adminThClass} />
                <SortableTh table={table} column="categorie" className={adminThClass} />
                <SortableTh table={table} column="date" className={adminThClass} />
                <SortableTh table={table} column="statut" className={adminThClass} />
                <th scope="col" className={cn(adminThClass, 'text-right')}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className={adminTbodyClass}>
              {table.rows.map((post) => (
                <tr key={post.id} className={adminRowClass}>
                  <td className={adminTdClass}>
                    <p className="max-w-sm truncate font-bold text-ink dark:text-snow">
                      {post.title}
                    </p>
                    <p className="max-w-sm truncate text-ink-3 dark:text-snow-3">{post.excerpt}</p>
                  </td>
                  <td
                    data-label="Auteur"
                    className={cn(adminTdClass, 'whitespace-nowrap text-ink-2 dark:text-snow-2')}
                  >
                    {post.author}
                  </td>
                  <td
                    data-label="Catégorie"
                    className={cn(adminTdClass, 'whitespace-nowrap text-ink-2 dark:text-snow-2')}
                  >
                    {post.category}
                  </td>
                  <td
                    data-label="Date"
                    className={cn(
                      adminTdClass,
                      'whitespace-nowrap tabular-nums text-ink-3 dark:text-snow-3'
                    )}
                  >
                    {post.dateLabel}
                  </td>
                  <td data-label="Statut" className={cn(adminTdClass, 'whitespace-nowrap')}>
                    <Badge variant={post.isPublished ? 'success' : 'warning'} size="sm">
                      {post.isPublished ? 'Publié' : 'Brouillon'}
                    </Badge>
                  </td>
                  <td
                    data-label="Actions"
                    className={cn(adminTdClass, 'whitespace-nowrap text-right')}
                  >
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
      )}
    </AdminSection>
  );
}
