import React from 'react';
import { ArrowTopRightOnSquareIcon, DocumentTextIcon, PlusIcon } from '@heroicons/react/24/outline';
import { getBlogPosts } from '../../lib/firebase/blog';
import BlogPostsTable, { type BlogPostRow } from './components/BlogPostsTable';
import AdminEmptyState from '../components/AdminEmptyState';
import BlogIndexHeader from './components/BlogIndexHeader';
import { parseDateInfo } from '@/app/lib/carreVert';

export const dynamic = 'force-dynamic';

/** Publication day as a UTC timestamp, for sorting; null when the stored date cannot be read. */
function publishedTimestamp(dateString: string): number | null {
  const info = parseDateInfo(dateString);
  if (info) return Date.UTC(info.year, info.month - 1, info.day);
  const parsed = Date.parse(dateString);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatDate(dateString: string): string {
  const info = parseDateInfo(dateString);
  if (!info) return dateString;
  try {
    const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return utcDate.toLocaleDateString('fr-BE', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return info.displayDate;
  }
}

export default async function BlogAdminPage(): Promise<React.ReactElement> {
  const posts = await getBlogPosts();
  const rows: BlogPostRow[] = posts.map((post) => ({
    id: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    author: post.author,
    category: post.category || 'Actualité',
    isPublished: post.isPublished,
    publishedTs: publishedTimestamp(post.publishedAt),
    dateLabel: formatDate(post.publishedAt),
  }));

  return (
    <div className="space-y-6">
      {/* Header with Tutorial & New Post Actions */}
      <BlogIndexHeader postCount={posts.length} />

      {/* Posts Content */}
      {posts.length === 0 ? (
        <AdminEmptyState
          icon={DocumentTextIcon}
          title="Aucun article publié sur le blog"
          description="Rédigez les comptes-rendus de sorties, partagez les photos du peloton et diffusez les annonces officielles pour tous les membres du club."
          primaryAction={{
            label: 'Rédiger le premier article',
            href: '/admin/blog/new',
            icon: PlusIcon,
          }}
          secondaryAction={{
            label: 'Voir la rubrique News',
            href: '/blog',
            icon: ArrowTopRightOnSquareIcon,
          }}
          tip="Vous pouvez utiliser le format Markdown et insérer des photos pour enrichir la mise en page de vos chroniques."
        />
      ) : (
        <BlogPostsTable posts={rows} />
      )}
    </div>
  );
}
