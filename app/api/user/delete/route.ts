import { accountAuthClient } from '../../../../lib/auth/server';
import { accountCacheControl, getAuthSettings } from '../../../../lib/auth/settings';
import { deleteAccountData } from '../../../../lib/user-data';

export const dynamic = 'force-dynamic';

/**
 * Right to erasure. This route only accepted DELETE, while the privacy page linked to it
 * with a plain anchor — a GET, so the browser received 405. The page now points at
 * `/account`, where the confirmation lives; this endpoint remains for tooling.
 *
 * It no longer reports success on failure: the old version deleted nothing (the schema is
 * closed to the Data API), ignored the error, signed the user out and answered
 * "Account data deleted".
 */
export async function DELETE() {
  const settings = getAuthSettings();
  if (!settings) return Response.json({ error: 'not-configured', message: 'Accounts are not enabled in this deployment.' }, { status: 503 });

  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return Response.json({ error: 'unauthorized', message: 'Sign in to delete your data.' }, { status: 401 });

  const result = await deleteAccountData(auth, () => auth.auth.signOut({ scope: 'global' }));
  return Response.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': accountCacheControl, 'Referrer-Policy': 'no-referrer' },
  });
}
