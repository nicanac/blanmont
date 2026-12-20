import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/app/constants/site';

/**
 * Search-engine crawl rules for the public club sheet.
 * Private member areas, admin routes, APIs and auth endpoints stay out of search indexes.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/admin/',
          '/api/',
          '/profile',
          '/profile/',
          '/messages',
          '/messages/',
          '/checkout',
          '/mon-tableau',
          '/retours',
          '/login',
          '/auth/',
          '/import/',
          '/accueil-visiteur',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
