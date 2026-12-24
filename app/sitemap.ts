import { MetadataRoute } from 'next';
import { siteOrigin } from '../lib/origin';

const lastModified = new Date();
type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;

/**
 * Uses `APP_ORIGIN`, the same variable that authorises OAuth redirects. This previously
 * read `NEXT_PUBLIC_APP_URL`, which nothing else in the repository or `.env.example`
 * defines, so production crawlers were handed a sitemap of http://localhost:3000 URLs.
 *
 * An unconfigured origin returns an empty sitemap rather than guessing: a wrong absolute
 * URL is worse than none, because it trains crawlers on a host we do not control.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  if (!origin) return [];
  const page = (path: string, changeFrequency: ChangeFrequency, priority: number): MetadataRoute.Sitemap[number] => ({
    url: `${origin}${path}`, lastModified, changeFrequency, priority,
  });
  return [page('/', 'weekly', 1), page('/living-tree', 'monthly', 0.8), page('/builder', 'monthly', 0.7), page('/privacy', 'yearly', 0.4)];
}
