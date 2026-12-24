import { createServerClient } from '@supabase/ssr';
import type { CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cookieAdapter } from './cookies.ts';
import type { AuthSettings } from './settings.ts';

export function createAuthClient(settings: AuthSettings, adapter: CookieMethodsServer) {
  return createServerClient(settings.supabaseUrl, settings.publishableKey, {
    cookies: adapter,
    cookieOptions: { httpOnly: true, secure: settings.secure, sameSite: 'lax', path: '/' },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}

export async function accountAuthClient(settings: AuthSettings, mode: 'read' | 'write') {
  const jar = await cookies();
  return createAuthClient(settings, cookieAdapter(jar, mode === 'write'));
}

export { cookieAdapter };
export type { CookieStore } from './cookies.ts';
