import { accountAuthClient } from '../../../../lib/auth/server';
import { accountCacheControl, getAuthSettings } from '../../../../lib/auth/settings';
import { exportAccountData } from '../../../../lib/user-data';

/** Reads the caller's session, so it must not be cached or prerendered. */
export const dynamic = 'force-dynamic';

/**
 * Data portability. Previously this selected from `atlas_private.*` through the Data API,
 * which the schema's grants forbid: the queries failed, the errors were discarded, and the
 * caller received HTTP 200 with three null fields. Everything now goes through the
 * `atlas_export_data` RPC and any storage failure is a 503.
 */
export async function GET(request: Request) {
  const settings = getAuthSettings();
  if (!settings) return Response.json({ error: 'not-configured', message: 'Accounts are not enabled in this deployment.' }, { status: 503 });

  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return Response.json({ error: 'unauthorized', message: 'Sign in to export your data.' }, { status: 401 });

  const result = await exportAccountData(auth);
  const headers = new Headers({ 'Cache-Control': accountCacheControl, 'Referrer-Policy': 'no-referrer' });
  if (result.status !== 200) return Response.json(result.body, { status: result.status, headers });

  // A browser following the privacy page's "Export your data" link gets a download; a tool
  // calling the endpoint gets the plain document.
  if (new URL(request.url).searchParams.has('download')) {
    headers.set('Content-Disposition', `attachment; filename="family-atlas-export-${user.id}.json"`);
  }
  return Response.json(result.body, { headers });
}
