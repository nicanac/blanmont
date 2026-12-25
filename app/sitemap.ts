import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/app/constants/site';
import { getBlogPosts, getTraceCatalogue } from '@/app/lib/firebase';
import { defaultReviewYear } from '@/app/lib/year-review';

export const revalidate = 3600;

const STATIC_ROUTES: ReadonlyArray<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '', changeFrequency: 'daily', priority: 1.0 },
  { path: '/calendrier', changeFrequency: 'daily', priority: 0.9 },
  { path: '/traces', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/sondage', changeFrequency: 'daily', priority: 0.8 },
  { path: '/saturday-ride', changeFrequency: 'daily', priority: 0.8 },
  { path: '/le-club', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/rejoindre', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/affiliation', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/le-club/equipement', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/securite', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/blog', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/galerie', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/members', changeFrequency: 'weekly', priority: 0.5 },
  { path: '/brevet', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/contact', changeFrequency: 'yearly', priority: 0.5 },
  { path: '/nouveautes', changeFrequency: 'weekly', priority: 0.4 },
  { path: '/confidentialite', changeFrequency: 'yearly', priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  staticEntries.push({
    url: `${SITE_URL}/annee/${defaultReviewYear()}`,
    changeFrequency: 'weekly',
    priority: 0.6,
  });

  const [catalogue, posts] = await Promise.all([
    getTraceCatalogue().catch(() => ({ traces: [], failed: true })),
    getBlogPosts().catch(() => []),
  ]);

  const traceEntries: MetadataRoute.Sitemap = catalogue.traces
    .filter((t) => Boolean(t.id))
    .map((t) => ({
      url: `${SITE_URL}/traces/${encodeURIComponent(t.id)}`,
      changeFrequency: 'monthly',
      priority: 0.6,
    }));

  const blogEntries: MetadataRoute.Sitemap = posts
    .filter((p) => Boolean(p.slug) && p.isPublished !== false)
    .map((p) => ({
      url: `${SITE_URL}/blog/${encodeURIComponent(p.slug)}`,
      ...(p.publishedAt ? { lastModified: new Date(p.publishedAt) } : {}),
      changeFrequency: 'monthly',
      priority: 0.5,
    }));

  return [...staticEntries, ...traceEntries, ...blogEntries];
}
