export const socialProviders = { google: 'Google', facebook: 'Facebook' } as const;
export type SocialProvider = keyof typeof socialProviders;
export const accountCacheControl = 'private, no-store';

function parseOrigin(value: string | undefined) {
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
