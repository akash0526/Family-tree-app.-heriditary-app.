import { MetadataRoute } from 'next';
import { siteOrigin } from '../lib/origin';

/**
 * `/privacy` is a real, indexable page and must be allowed here; the account, connection
 * and invitation routes stay disallowed because their URLs carry a UUID that is itself a
 * capability. The sitemap line is omitted when no origin is configured instead of pointing
 * crawlers at localhost.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/living-tree', '/builder', '/privacy'],
      disallow: ['/account', '/connections', '/invite/', '/auth/', '/api/'],
    },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
