import { createServerClient } from '@supabase/ssr';
import type { CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { AuthSettings } from './settings';

export function createAuthClient(settings: AuthSettings, adapter: CookieMethodsServer) {
  return createServerClient(settings.supabaseUrl, settings.publishableKey, {
    cookies: adapter,
    cookieOptions: { httpOnly: true, secure: settings.secure, sameSite: 'lax', path: '/' },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}

export async function accountAuthClient(settings: AuthSettings, mode: 'read' | 'write') {
  const jar = await cookies();
  return createAuthClient(settings, {
    getAll: () => jar.getAll(),
    // The proxy persists session refreshes before the read-only account page renders.
    setAll: (changes) => {
      if (mode === 'write') {
        for (const { name, value, options } of changes) jar.set(name, value, options);
      }
    },
  });
}
