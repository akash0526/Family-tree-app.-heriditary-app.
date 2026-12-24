import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { deleteAccountData, exportAccountData } from '../lib/user-data.ts';
import type { RpcClient } from '../lib/user-data.ts';

const clientReturning = (response: { data: unknown; error: { code?: string } | null }): RpcClient => ({
  rpc: async () => response,
});

const payload = {
  profile: { user_id: 'u1', display_name: 'Rae' },
  connections: [{ id: 'c1', relation: 'parent', from_me: true }],
  invites: [{ id: 'i1', state: 'pending' }],
  format: 'family-atlas/1',
};

test('export returns the stored payload with a timestamp', async () => {
  const result = await exportAccountData(clientReturning({ data: payload, error: null }), () => new Date('2026-12-24T00:00:00.000Z'));
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ...payload, exportedAt: '2026-12-24T00:00:00.000Z' });
});

test('a storage failure is not reported as an empty export', async () => {
  // The regression this guards: the route used to drop the error and answer 200 with three
  // null fields, so a portability request looked successful while returning nothing.
  const result = await exportAccountData(clientReturning({ data: null, error: { code: '42501' } }));
  assert.equal(result.status, 503);
  assert.equal((result.body as { error: string }).error, 'storage-unavailable');
});

test('a null payload without an error is still a failure', async () => {
  // atlas_export_data always builds an object, so null means the RPC did not run — a missing
  // migration or grant — and must never be dressed up as "you have no data".
  const result = await exportAccountData(clientReturning({ data: null, error: null }));
  assert.equal(result.status, 503);
});

test('deletion signs the caller out only once the rows are gone', async () => {
  const calls: string[] = [];
  const result = await deleteAccountData(
    { rpc: async () => { calls.push('rpc'); return { data: { profile_removed: 1, connections_removed: 2, invites_removed: 3, auth_user_removed: false }, error: null }; } },
    async () => { calls.push('signOut'); },
  );
  assert.deepEqual(calls, ['rpc', 'signOut']);
  assert.equal(result.status, 200);
  assert.equal((result.body as { success: boolean }).success, true);
  assert.equal((result.body as { connections_removed: number }).connections_removed, 2);
});

test('a failed deletion keeps the session and refuses to claim success', async () => {
  let signedOut = false;
  const result = await deleteAccountData(
    clientReturning({ data: null, error: { code: '42501' } }),
    async () => { signedOut = true; },
  );
  assert.equal(signedOut, false, 'a user must not be logged out by a deletion that failed');
  assert.equal(result.status, 502);
  assert.equal((result.body as { error: string }).error, 'delete-failed');
  assert.equal(result.body.success, undefined);
});

test('deletion never overstates its scope', async () => {
  const result = await deleteAccountData(
    clientReturning({ data: { profile_removed: 1, connections_removed: 0, invites_removed: 0, auth_user_removed: false }, error: null }),
    async () => undefined,
  );
  // The upstream identity needs a service-role key, which this app deliberately does not hold.
  assert.equal(result.body.auth_user_removed, false);
  assert.match(String(result.body.message), /support/i);
});
