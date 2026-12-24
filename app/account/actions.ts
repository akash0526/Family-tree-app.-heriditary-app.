'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import { inviteId, invitePath, inviteReturnCookie } from '../../lib/invitations';
import { deleteAccountData } from '../../lib/user-data';

export async function signIn(formData: FormData) {
  const settings = getAuthSettings();
  const invite = inviteId(formData.get('invitation'));
  const destination = invite ? invitePath(invite) : '/account';
  const provider = settings?.providers.find((option) => option === formData.get('provider'));
  if (!settings || !provider) redirect(`${destination}?status=unavailable`);

  const auth = await accountAuthClient(settings, 'write');
  const { data, error } = await auth.auth.signInWithOAuth({
    provider,
    options: { redirectTo: settings.callbackUrl, skipBrowserRedirect: true },
  });
  if (error || !data.url) redirect(`${destination}?status=failed`);
  const jar = await cookies();
  if (invite) {
    jar.set(inviteReturnCookie, invite, { httpOnly: true, sameSite: 'lax', secure: settings.secure, path: '/', maxAge: 15 * 60 });
  } else if (jar.has(inviteReturnCookie)) {
    jar.delete(inviteReturnCookie);
  }
  redirect(data.url);
}

export async function signOut(formData: FormData) {
  const settings = getAuthSettings();
  const invite = inviteId(formData.get('invitation'));
  const destination = invite ? invitePath(invite) : '/account';
  if (!settings) redirect(destination);
  const auth = await accountAuthClient(settings, 'write');
  const { error } = await auth.auth.signOut({ scope: 'local' });
  redirect(error ? `${destination}?status=sign-out-failed` : destination);
}

/**
 * Erasure from the account screen. The same logic is reachable as
 * `DELETE /api/user/delete` for tooling and for the privacy page's documentation; both
 * funnel into lib/user-data.ts so a failure cannot be reported as a success in one path
 * and handled in the other.
 */
export async function deleteAccount() {
  const settings = getAuthSettings();
  if (!settings) redirect('/account?status=unavailable');
  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect('/account?status=delete-failed');
  const result = await deleteAccountData(auth, () => auth.auth.signOut({ scope: 'global' }));
  redirect(result.status === 200 ? '/account?status=deleted' : '/account?status=delete-failed');
}
