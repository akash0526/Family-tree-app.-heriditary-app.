import type { CookieMethodsServer } from '@supabase/ssr';

/** The subset of Next's cookie store that Supabase's SSR client needs. */
export type CookieStore = {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options: Record<string, unknown>): void;
};

/**
 * Adapts a cookie jar for `@supabase/ssr`.
 *
 * `persist: false` is the read-only mode used by pages that must not mutate the response
 * while they render: proxy.ts has already refreshed and stored the session before they run.
 * Dropping writes silently is Supabase's documented guidance for that case, and it is a
 * footgun — a page in read mode that *needs* to persist a refresh loses sessions without any
 * error. Hence its own module, so tests/auth-settings.test.mts can pin the behaviour without
 * importing `next/headers`.
 */
export function cookieAdapter(jar: CookieStore, persist: boolean): CookieMethodsServer {
  return {
    getAll: () => jar.getAll(),
    setAll: (changes) => {
      if (!persist) return;
      for (const { name, value, options } of changes) jar.set(name, value, options);
    },
  };
}
