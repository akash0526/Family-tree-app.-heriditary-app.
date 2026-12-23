import { accountAuthClient } from '../../../../lib/auth/server';
import { getAuthSettings } from '../../../../lib/auth/settings';

export async function DELETE() {
  const settings = getAuthSettings();
  if (!settings) return Response.json({ error: 'Not configured' }, { status: 500 });

  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();

  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  // Delete user data (cascades via FK: connections, invites, people)
  await auth.from('atlas_private.people').delete().eq('user_id', user.id);

  // Sign out (auth user deletion requires service role; user can request via support)
  await auth.auth.signOut({ scope: 'global' });

  return Response.json({ success: true, message: 'Account data deleted. Contact support for full auth account removal.' });
}