import { cookies } from 'next/headers';
import { accountAuthClient } from '../../../lib/auth/server';
import { accountCacheControl, getAuthSettings } from '../../../lib/auth/settings';
import { inviteId, invitePath, inviteReturnCookie } from '../../../lib/invitations';

function finish(destination: string, status?: 'failed' | 'unavailable') {
  return new Response(null, {
    status: 303,
    headers: { Location: status ? `${destination}?status=${status}` : destination,
      'Cache-Control': accountCacheControl, 'Referrer-Policy': 'no-referrer' },
  });
}

export async function GET(request: Request) {
  const settings = getAuthSettings();
  if (!settings) return finish('/account', 'unavailable');
  const jar = await cookies();
  const id = inviteId(jar.get(inviteReturnCookie)?.value);
  if (jar.has(inviteReturnCookie)) jar.delete(inviteReturnCookie);
  const destination = id ? invitePath(id) : '/account';
  const query = new URL(request.url).searchParams;
  const code = query.get('code');
  if (!code || query.has('error')) return finish(destination, 'failed');

  const auth = await accountAuthClient(settings, 'write');
  const { error } = await auth.auth.exchangeCodeForSession(code);
  return finish(destination, error ? 'failed' : undefined);
}
