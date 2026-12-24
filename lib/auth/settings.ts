import { parseOrigin } from '../origin.ts';

export const socialProviders = { google: 'Google', facebook: 'Facebook' } as const;
export type SocialProvider = keyof typeof socialProviders;
export const accountCacheControl = 'private, no-store';

/**
 * Reads only server-side environment values. `APP_ORIGIN` is shared with the sitemap and
 * robots.txt through lib/origin.ts, so one variable can no longer produce two different
 * public origins.
 */
export function getAuthSettings(env: Readonly<Record<string, string | undefined>> = process.env) {
  const app = parseOrigin(env.APP_ORIGIN);
  const supabase = parseOrigin(env.SUPABASE_URL);
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const providers = (Object.keys(socialProviders) as SocialProvider[]).filter((provider) =>
    env.AUTH_PROVIDERS?.split(',').some((entry) => entry.trim() === provider));
  if (!app || !supabase || !publishableKey?.startsWith('sb_publishable_') || !providers.length) return null;
  return {
    supabaseUrl: supabase.origin,
    publishableKey,
    providers,
    secure: app.protocol === 'https:',
    callbackUrl: new URL('/auth/callback', app).href,
  };
}

export type AuthSettings = NonNullable<ReturnType<typeof getAuthSettings>>;
