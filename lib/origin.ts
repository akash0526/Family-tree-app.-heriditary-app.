/**
 * One definition of "a usable absolute origin" for the whole app.
 *
 * `APP_ORIGIN` feeds three different things: OAuth redirects (lib/auth/settings.ts),
 * the sitemap and robots.txt (lib/site.ts), and the invitation links built on
 * /connections. Previously each of those parsed, or invented, its own origin, which is
 * how sitemap.xml ended up advertising http://localhost:3000 in production.
 */

/**
 * Returns the parsed origin, or null when the value is not a bare origin.
 *
 * Credentials, paths, queries and fragments are rejected deliberately: a value with a
 * path silently produces broken redirect URIs and nested links. Plain http is only
 * allowed on loopback, so a mistyped production origin fails closed instead of
 * downgrading every session cookie.
 */
export function parseOrigin(value: string | undefined | null): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * The public origin of this deployment, used for absolute URLs in metadata.
 *
 * `NEXT_PUBLIC_APP_URL` is accepted as a deprecated alias so an existing deployment
 * does not lose its sitemap on upgrade. Nothing else should read it: unlike
 * `NEXT_PUBLIC_*`, `APP_ORIGIN` stays server-side, which is what the auth settings need.
 */
export function siteOrigin(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  return (parseOrigin(env.APP_ORIGIN) ?? parseOrigin(env.NEXT_PUBLIC_APP_URL))?.origin ?? null;
}
