import React from 'react';
import { getAllBlogPosts } from '../../lib/firebase/blog';
import BlogPostsTable, { type BlogPostRow } from './components/BlogPostsTable';
import BlogIndexHeader from './components/BlogIndexHeader';
import { parseDateInfo } from '@/app/lib/carreVert';

export const metadata = { title: 'Articles & Blog · Admin' };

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
  const posts = await getAllBlogPosts();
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
      <BlogIndexHeader
        postCount={posts.length}
        publishedCount={posts.filter((p) => p.isPublished).length}
      />
      {/* The empty state is one line inside the list band (BlogPostsTable). */}
      <BlogPostsTable posts={rows} />
    </div>
  );
}
