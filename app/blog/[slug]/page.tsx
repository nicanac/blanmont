import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeftIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getBlogPostBySlug, getBlogPosts } from '../../lib/firebase';

import Image from 'next/image';
import { parseDateInfo } from '@/app/lib/carreVert';
import { sanitizeBlogHtml, isHtmlContent } from '@/app/lib/sanitizeHtml';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

function formatDate(dateString: string): string {
  const info = parseDateInfo(dateString);
  if (!info) return dateString;
  try {
    const utcDate = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return utcDate.toLocaleDateString('fr-FR', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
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

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const posts = await getBlogPosts();
  return posts.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);

  if (!post) {
    return {
      title: 'Article non trouvé | Club de Blanmont',
    };
  }

  return {
    title: `${post.title} | Club de Blanmont`,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      images: post.coverImage ? [post.coverImage] : [],
      type: 'article',
      publishedTime: post.publishedAt,
      authors: [post.author],
    },
  };
}

export default async function BlogPostPage({
  params,
}: BlogPostPageProps): Promise<React.ReactElement> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const hasCoverImage = isValidImageUrl(post.coverImage);

  // Compute estimated reading time (~200 words per minute)
  const wordCount = post.content ? post.content.trim().split(/\s+/).length : 0;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

  const encodedShareText = encodeURIComponent(
    `🚴‍♂️ ${post.title} — Club Cyclo Saint-Martin de Blanmont : https://blanmont.be/blog/${post.slug}`
  );

  return (
    <main className="min-h-screen bg-paper dark:bg-night">
      <SheetHeader
        sheet="Carnet de route"
        focus={{ x: 56, y: 42 }}
        title={post.title}
        description={post.excerpt || undefined}
        legend={[
          { term: 'Auteur', value: post.author, hint: 'Membre du Club de Blanmont' },
          { term: 'Publié le', value: formatDate(post.publishedAt) },
          { term: 'Lecture', value: `${readingTimeMinutes} min` },
          { term: 'Rubrique', value: post.category || 'Actualité' },
        ]}
        actions={
          <Link href="/blog" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            Retour aux actualités
          </Link>
        }
      />

      {/* ──── Article Body (Paper) ──── */}
      <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Cover Photo if present */}
        {hasCoverImage && (
          <figure className="mb-12">
            <div className="relative aspect-[16/9] w-full overflow-hidden border border-ink bg-paper-2 dark:border-night-line-strong dark:bg-night-3">
              <Image
                src={post.coverImage}
                alt={post.title}
                fill
                unoptimized
                priority
                sizes="(max-width: 1024px) 100vw, 896px"
                className="object-cover"
              />
            </div>
          </figure>
        )}

        {/* Reading measure, flush left with the header and the cover so title, photo, text and share box share one left edge (#348) */}
        <div className="prose max-w-[68ch]">
          {isHtmlContent(post.content) ? (
            <div
              dangerouslySetInnerHTML={{
                __html: sanitizeBlogHtml(post.content),
              }}
            />
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {post.content}
            </ReactMarkdown>
          )}
        </div>

        {/* Share & Footer Strip */}
        <footer className="mt-14 max-w-[68ch] space-y-6 border-t-2 border-ink pt-8 dark:border-snow-2">
          <div className="flex flex-col gap-3 border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-night-line dark:bg-night-2">
            <div>
              <h3 className="text-sm font-bold text-ink dark:text-white">Partager cette chronique</h3>
              <p className="text-xs text-ink-3 dark:text-snow-3">Partagez le récit avec le groupe et vos amis cyclistes.</p>
            </div>
            <a
              href={`https://api.whatsapp.com/send?text=${encodedShareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-vert px-5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-vert-strong"
            >
              <ChatBubbleLeftRightIcon className="size-4" aria-hidden="true" />
              <span>Partager sur WhatsApp</span>
            </a>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/blog"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-6 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong"
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              <span>Tous les articles</span>
            </Link>

            <Link
              href="/calendrier"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-ink px-6 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
            >
              <span>Consulter le calendrier des sorties</span>
            </Link>
          </div>
        </footer>
      </article>
    </main>
  );
}
