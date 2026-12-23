import { accountAuthClient } from '../../../../lib/auth/server';
import { getAuthSettings } from '../../../../lib/auth/settings';

export async function GET() {
  const settings = getAuthSettings();
  if (!settings) return Response.json({ error: 'Not configured' }, { status: 500 });

  const auth = await accountAuthClient(settings, 'read');
  const { data: { user } } = await auth.auth.getUser();

  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await auth.from('atlas_private.people').select('*').eq('user_id', user.id).single();
  const { data: connections } = await auth.from('atlas_private.connections').select('*').or(`inviter_id.eq.${user.id},recipient_id.eq.${user.id}`);
  const { data: invites } = await auth.from('atlas_private.invites').select('*').eq('inviter_id', user.id);

  return Response.json({
    profile,
    connections,
    invites,
    exportedAt: new Date().toISOString(),
  }, {
    headers: {
      'Content-Disposition': `attachment; filename="family-atlas-export-${user.id}.json"`,
      'Content-Type': 'application/json',
    },
  });
}