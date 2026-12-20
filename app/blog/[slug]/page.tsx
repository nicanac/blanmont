import React from 'react';
import { canOptimizeImage } from '@/app/lib/image-optimizable';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeftIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getBlogPostBySlug, getBlogPosts } from '../../lib/firebase';

import Image from 'next/image';
import { parseDateInfo } from '@/app/lib/carreVert';
import { sanitizeBlogHtml, isHtmlContent, demoteArticleHeadings } from '@/app/lib/sanitizeHtml';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { OG_IMAGE, SITE_URL } from '@/app/constants/site';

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
    // A long article title stands alone; a short one gets the club name from the layout template.
    title: post.title.length > 43 ? { absolute: post.title } : post.title,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      images: post.coverImage ? [post.coverImage] : [OG_IMAGE],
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
    `${post.title} — Club Cyclo Saint-Martin de Blanmont : ${SITE_URL}/blog/${post.slug}`
  );

  return (
    <div className="min-h-screen bg-paper dark:bg-night">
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
      {/* Same container as the SheetHeader cartouche, so the body fills the sheet like the header (#415). */}
      <article className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Cover Photo if present */}
        {hasCoverImage && (
          <figure className="mb-12">
            <div className="relative aspect-[16/9] w-full overflow-hidden border border-ink bg-paper-2 dark:border-night-line-strong dark:bg-night-3">
              <Image
                src={post.coverImage}
                alt={post.title}
                fill
                unoptimized={!canOptimizeImage(post.coverImage)}
                priority
                sizes="(max-width: 1280px) 100vw, 1216px"
                className="object-cover"
              />
            </div>
          </figure>
        )}

        {/* The header's 8 + 4 columns: the text runs under the title column, the share box under the
            legend column, so title, photo, text and share box share the header's edges (#348, #415). */}
        <div className="grid gap-y-14 lg:grid-cols-12 lg:gap-x-12">
          <div className="prose min-w-0 lg:col-span-8">
            {isHtmlContent(post.content) ? (
              <div
                dangerouslySetInnerHTML={{
                  __html: demoteArticleHeadings(sanitizeBlogHtml(post.content)),
                }}
              />
            ) : (
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ h1: 'h2' }}>
                {post.content}
              </ReactMarkdown>
            )}
          </div>

          {/* Share & Footer Strip */}
          <footer className="min-w-0 space-y-6 self-start border-t-2 border-ink pt-8 lg:col-span-4 dark:border-snow-2">
            <div className="flex flex-col gap-3 border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 lg:flex-col lg:items-stretch dark:border-night-line dark:bg-night-2">
              <div>
                <h2 className="text-sm font-bold text-ink dark:text-white">
                  Partager cette chronique
                </h2>
                <p className="text-xs text-ink-3 dark:text-snow-3">
                  Partagez le récit avec le groupe et vos amis cyclistes.
                </p>
              </div>
              <a
                href={`https://api.whatsapp.com/send?text=${encodedShareText}`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0 gap-2')}
              >
                <ChatBubbleLeftRightIcon className="size-4" aria-hidden="true" />
                <span>Partager sur WhatsApp</span>
              </a>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-stretch">
              <Link href="/blog" className={cn(buttonVariants({ variant: 'ghost' }), 'gap-2')}>
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                <span>Tous les articles</span>
              </Link>

              <Link
                href="/calendrier"
                className={cn(buttonVariants({ variant: 'outline' }), 'gap-2')}
              >
                <span>Consulter le calendrier des sorties</span>
              </Link>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}
