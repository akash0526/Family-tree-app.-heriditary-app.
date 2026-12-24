import type { NextConfig } from 'next';

/**
 * Accepts only a bare https origin. An unparseable or path-bearing value returns null
 * rather than being pasted into a response header: environment values end up in CSP
 * directives, so this is both an injection guard and the reason a typo fails closed.
 */
function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The Content-Security-Policy is built from configuration, never hardcoded.
 *
 * This previously pinned `https://xpvagjjbscyalvpsppdh.supabase.co` in `connect-src`.
 * Because the app reads `SUPABASE_URL` at runtime, that broke every deployment using a
 * different project — the browser silently blocked all auth and data requests with no
 * server-side error — and it committed a live-looking project reference to git.
 *
 * `script-src`/`style-src` still carry `'unsafe-inline'` and `'unsafe-eval'` for Next's
 * bootstrap and the inline styles used by the canvas. Tightening them needs per-request
 * nonces plus a production smoke test, which is tracked in README "Before the beta".
 */
function contentSecurityPolicy(): string {
  const supabaseOrigin = httpsOrigin(process.env.SUPABASE_URL);
  const connectSources = ["'self'", 'https://www.googleapis.com', ...(supabaseOrigin ? [supabaseOrigin] : [])];
  const scriptSources = ["'self'", "'unsafe-inline'", 'https://apis.google.com'];
  // Preserved from the previous policy rather than tightened here: dropping it in
  // production cannot be verified by this repository's suite (the browser tests are the
  // only place CSP is exercised) and a wrong guess fails silently in the visitor's
  // console. Remove it as its own change with a production smoke test.
  scriptSources.push("'unsafe-eval'");

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src \'self\' https://fonts.gstatic.com',
    "img-src 'self' data: https:",
    `connect-src ${connectSources.join(' ')}`,
    'frame-src https://accounts.google.com',
    // All forms post to same-origin server actions; nothing embeds plugins.
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
}

const config: NextConfig = {
  devIndicators: false,
  distDir: process.env.ATLAS_E2E === '1' ? '.next-e2e' : '.next',

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
        ],
      },
    ];
  },
};

export default config;
