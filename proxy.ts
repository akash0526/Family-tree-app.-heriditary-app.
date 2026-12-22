import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createAuthClient } from './lib/auth/server';
import { accountCacheControl, getAuthSettings } from './lib/auth/settings';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const settings = getAuthSettings();
  if (settings && request.method === 'GET') {
    const auth = createAuthClient(settings, {
      getAll: () => request.cookies.getAll(),
      setAll: (changes, headers) => {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    });
    await auth.auth.getClaims();
  }
  response.headers.set('Cache-Control', accountCacheControl);
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

export const config = { matcher: ['/account', '/connections', '/invite/:id'] };
