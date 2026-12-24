/**
 * Account data export and erasure, as pure logic over an injected RPC client.
 *
 * The route handlers used to issue `auth.from('atlas_private…')` queries, which the
 * database rejects by design (the schema is not exposed to the Data API and has no RLS
 * policies), while the handlers ignored the error and answered HTTP 200 — so a GDPR
 * portability request returned `{ "profile": null }` and a deletion request promised
 * "Account data deleted" having deleted nothing. Everything now goes through
 * security-definer RPCs and every failure becomes a non-2xx response.
 *
 * Keeping this file free of `next/headers` and `@supabase/supabase-js` is what makes the
 * behaviour testable: tests/user-data.test.mts drives it with a stub client.
 */

export type RpcFailure = { code?: string | null; message?: string } | null;
/**
 * `rpc()` returns a PostgrestFilterBuilder, which is thenable but not a real Promise (it has
 * no `finally`), so the contract is written against `await` rather than `Promise`.
 */
export type RpcClient = {
  rpc(name: string, params?: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcFailure }>;
};

export type DataResult = { status: number; body: Record<string, unknown> };

/** A failure that is the operator's problem (misconfiguration, database unavailable). */
const unavailable: DataResult = {
  status: 503,
  body: { error: 'storage-unavailable', message: 'Your Atlas data could not be reached. Please try again shortly.' },
};

export async function exportAccountData(db: RpcClient, exportedAt: () => Date = () => new Date()): Promise<DataResult> {
  const { data, error } = await db.rpc('atlas_export_data');
  if (error) return unavailable;
  // `atlas_export_data` always builds an object; a null here means the RPC did not run
  // (missing migration, or the grant is absent) and must never look like an empty account.
  if (!data || typeof data !== 'object') return unavailable;
  return { status: 200, body: { ...(data as Record<string, unknown>), exportedAt: exportedAt().toISOString() } };
}

export async function deleteAccountData(db: RpcClient, signOut: () => Promise<unknown>): Promise<DataResult> {
  const { data, error } = await db.rpc('atlas_delete_account');
  if (error) {
    return {
      status: 502,
      body: { error: 'delete-failed', message: 'We could not delete your Atlas data. Nothing was removed — please try again.' },
    };
  }
  if (!data || typeof data !== 'object') {
    return { status: 502, body: { error: 'delete-failed', message: 'We could not confirm the deletion. Please try again.' } };
  }
  const counts = data as Record<string, unknown>;
  // Only sign the user out once the rows are gone: a session that outlives its data is
  // confusing, but a silent failure that also logs them out hides the problem.
  await signOut();
  return {
    status: 200,
    body: {
      success: true,
      ...counts,
      // Honest scope: atlas_delete_account removes Atlas rows only. Removing the upstream
      // identity (the Google/Facebook sign-in record) needs a service-role call, which this
      // app deliberately does not hold — README "Before the beta" keeps that as an operator step.
      message: 'Your Family Atlas data has been deleted. Ask support to also remove your sign-in record.',
    },
  };
}
