import { strict as assert } from 'node:assert';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { relationshipOfInviter, viewerRole } from '../lib/invitations.ts';
import type { ConnectionsHome, InviteDetails } from '../lib/invitations.ts';

const sender = '00000000-0000-4000-8000-000000000001';
const relative = '00000000-0000-4000-8000-000000000002';
const outsider = '00000000-0000-4000-8000-000000000003';
const unverified = '00000000-0000-4000-8000-000000000004';
const grandparent = '00000000-0000-4000-8000-000000000005';
const grandchild = '00000000-0000-4000-8000-000000000006';

const migrationDir = new URL('../supabase/migrations/', import.meta.url);
const migrationFiles = (await readdir(fileURLToPath(migrationDir))).filter((name) => name.endsWith('.sql')).sort();

/**
 * Every migration is applied, in name order, exactly as a deployer would.
 *
 * This is the structural fix for the shareable-invite defect. The suite used to read two
 * hard-coded files, so the third migration never ran and the feature it introduced was
 * completely broken while `npm test` stayed green. Adding a migration now widens coverage
 * without touching this file.
 */
async function freshDatabase() {
  const db = new PGlite();
  // Supply the roles and auth.uid()/auth.users normally provided by a Supabase project.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    insert into auth.users values
      ('${sender}', 'sender@example.test', now()),
      ('${relative}', 'relative@example.test', now()),
      ('${outsider}', 'outsider@example.test', now()),
      ('${unverified}', 'pending@example.test', null),
      ('${grandparent}', 'grandparent@example.test', now()),
      ('${grandchild}', 'grandchild@example.test', now());
  `);
  for (const name of migrationFiles) await db.exec(await readFile(new URL(name, migrationDir), 'utf8'));
  return db;
}

/**
 * A session is one database. Sharing a single instance across subtests looked cheaper but
 * failed for a real reason: `atlas_one_connection_per_pair` allows one confirmed
 * relationship per pair of accounts, so unrelated subtests silently depended on each
 * other's ordering. Each one now starts from the same migrations and nothing else.
 */
async function session(t: { after(fn: () => unknown): void }) {
  const db = await freshDatabase();
  t.after(() => db.close());

  async function asUser(id?: string) {
    await db.exec(`reset role; set role ${id ? 'authenticated' : 'anon'}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? '']);
  }
  /** Step outside the grants, as an operator in the SQL editor would. Restores sender's session. */
  async function asOwner<T>(run: () => Promise<T>): Promise<T> {
    await db.exec('reset role');
    try {
      return await run();
    } finally {
      await asUser(sender);
    }
  }
  async function value<T>(sql: string, params: unknown[] = []) {
    return (await db.query<{ value: T }>(sql, params)).rows[0].value;
  }
  return {
    db,
    asUser,
    asOwner,
    value,
    exec: (sql: string, params: unknown[] = []) => db.query(sql, params).then(() => undefined),
    create: (email: string, relation = 'parent', name = 'Rae') =>
      value<string>('select public.atlas_create_invite($1, $2, $3) as value', [email, relation, name]),
    createShareable: (relation = 'parent', name = 'Rae') =>
      value<string>('select public.atlas_create_shareable_invite($1, $2) as value', [relation, name]),
    view: (id: string) => value<InviteDetails | null>('select public.atlas_read_invite($1) as value', [id]),
    accept: (id: string, name = 'Jamie') => value<boolean>('select public.atlas_accept_invite($1,$2) as value', [id, name]),
    revoke: (id: string) => value<boolean>('select public.atlas_revoke_invite($1) as value', [id]),
    dropConnection: (id: string) => value<boolean>('select public.atlas_revoke_connection($1) as value', [id]),
    home: () => value<ConnectionsHome>('select public.atlas_connections_home() as value'),
    exportData: () => value<Record<string, unknown>>('select public.atlas_export_data() as value'),
    wipe: () => value<{ invites_removed: number; connections_removed: number; profile_removed: number; auth_user_removed: boolean }>('select public.atlas_delete_account() as value'),
    sweep: () => value<number>('select public.atlas_retention_sweep() as value'),
    /** The role a viewer sees next to the other person's name, e.g. "child" for a recipient. */
    roles: async () => (await value<ConnectionsHome>('select public.atlas_connections_home() as value'))
      .connections.map(({ relation, from_me }) => viewerRole(relation, from_me)),
  };
}

test('migrations apply in order onto an empty database', async (t) => {
  assert.ok(migrationFiles.length >= 5, 'expected the invite, grandfamily, shareable, retention and account-data migrations');
  const { asUser, asOwner, value, exec, createShareable } = await session(t);

  // The regression itself: this is the row every shareable invitation tried to write, and it
  // used to fail with SQLSTATE 23514 on the unnamed `recipient_email is not null = pending`
  // check that the shareable migration left in place.
  await asUser(sender);
  assert.match(await createShareable('child'), /^[\da-f-]{36}$/);
  await asOwner(async () => {
    assert.equal(await value<number>(
      'select count(*)::int as value from atlas_private.invites where shareable'), 1);
  });

  const insertInvite = (email: string | null, state: string, shareable: boolean) =>
    exec(`insert into atlas_private.invites (inviter_id, recipient_email, relation, state, shareable)
          values ($1, $2, 'parent', $3, $4)`, [sender, email, state, shareable]);

  await asOwner(async () => {
    // Privacy: an address may not survive on a closed invitation.
    await assert.rejects(insertInvite('kept@example.test', 'revoked', false), /invites_email_cleared_when_closed/);
    // Model: an address-bound link and a shareable link are mutually exclusive.
    await assert.rejects(insertInvite('both@example.test', 'pending', true), /invites_one_recipient_model/);
    await assert.rejects(insertInvite(null, 'pending', false), /invites_one_recipient_model/);
    // And the shape that used to be impossible now writes cleanly.
    await insertInvite(null, 'pending', true);
  });
});

test('only an intended verified recipient can read or confirm', async (t) => {
  const { db, asUser, create, view, accept, revoke, home, roles } = await session(t);

  await asUser(sender);
  const id = await create(' Relative@Example.test ');
  assert.equal((await home()).pending[0].email, 'relative@example.test');
  assert.equal((await home()).pending[0].is_shareable, false);
  assert.deepEqual((await home()).connections, []);
  // The sender is not the recipient, so their own link is not open to them as a claim.
  assert.equal(await view(id), null);
  assert.equal(await accept(id), false);
  await assert.rejects(create('relative@example.test'), { code: '23505' });
  await assert.rejects(create('sender@example.test'), { code: '22023' });

  await asUser(outsider);
  assert.equal(await view(id), null);
  assert.equal(await accept(id), false);
  assert.equal(await revoke(id), false);
  assert.deepEqual((await home()).pending, []);
  await assert.rejects(db.exec('select * from atlas_private.invites'), { code: '42501' });

  await asUser();
  await assert.rejects(view(id), { code: '42501' });
  await assert.rejects(home(), { code: '42501' });

  await asUser(relative);
  assert.deepEqual(await view(id), { inviter_name: 'Rae', relation: 'parent', is_shareable: false });
  assert.equal(await accept(id), true);
  assert.equal(await accept(id), false);
  assert.equal(await view(id), null);
  assert.deepEqual((await home()).connections.map(({ name }) => name), ['Rae']);
  // The RPC returns the stored perspective plus which side the viewer was on, and
  // viewerRole mirrors it: a recipient sees "child" beside the inviter's name.
  assert.deepEqual((await home()).connections.map(({ relation, from_me }) => [relation, from_me]), [['parent', false]]);
  assert.deepEqual(await roles(), ['child']);

  await asUser(sender);
  assert.deepEqual((await home()).pending, []);
  assert.deepEqual((await home()).connections.map(({ relation, from_me }) => [relation, from_me]), [['parent', true]]);
  assert.deepEqual(await roles(), ['parent']);
});

test('a shareable link is open to any verified account and used only once', async (t) => {
  const { asUser, createShareable, view, accept, home } = await session(t);

  await asUser(sender);
  const id = await createShareable('grandparent');
  const listed = (await home()).pending.find((invite) => invite.id === id)!;
  assert.equal(listed.is_shareable, true);
  assert.equal(listed.email, null);

  await asUser(outsider);
  assert.deepEqual(await view(id), { inviter_name: 'Rae', relation: 'grandparent', is_shareable: true });
  assert.equal(relationshipOfInviter('grandparent'), 'grandchild');
  assert.equal(await accept(id), true);
  assert.deepEqual((await home()).connections.map(({ relation, from_me }) => [relation, from_me]), [['grandparent', false]]);

  // A second account that opens the same link is refused rather than queued behind the first.
  await asUser(grandchild);
  assert.equal(await view(id), null);
  assert.equal(await accept(id), false);
});

test('two accounts claiming one shareable link produce one connection', async (t) => {
  const { asUser, asOwner, value, createShareable, accept } = await session(t);

  await asUser(sender);
  const id = await createShareable('sibling');
  await asUser(grandparent);
  assert.equal(await accept(id), true);
  await asUser(grandchild);
  assert.equal(await accept(id), false);
  await asOwner(async () => {
    assert.equal(await value<number>(
      'select count(*)::int as value from atlas_private.connections where $1 in (inviter_id, recipient_id)', [sender]), 1);
  });
  await asUser(sender);
  assert.notEqual(await createShareable('sibling'), id);
});

test('revoked and expired links cannot be used, and expiry clears the address', async (t) => {
  const { asUser, asOwner, value, exec, create, view, accept, revoke, home } = await session(t);

  await asUser(sender);
  const closed = await create('outsider@example.test');
  assert.equal(await revoke(closed), true);
  const expired = await create('outsider@example.test');
  await asOwner(async () => {
    await exec(`update atlas_private.invites set expires_at = now() - interval '1 day' where id = $1`, [expired]);
  });

  await asUser(outsider);
  for (const link of [closed, expired]) {
    assert.equal(await view(link), null);
    assert.equal(await accept(link), false);
  }
  // Opening an expired link closes it immediately instead of waiting for the inviter's next
  // write, so the address is not retained for a link nobody can use.
  await asOwner(async () => {
    assert.deepEqual(
      await value<{ state: string; recipient_email: string | null }>(
        `select jsonb_build_object('state', state, 'recipient_email', recipient_email) as value
           from atlas_private.invites where id = $1`, [expired]),
      { state: 'expired', recipient_email: null });
  });

  await asUser(sender);
  assert.deepEqual((await home()).pending, []);
  assert.notEqual(await create('outsider@example.test'), expired);
});

test('an unverified account can neither claim nor send', async (t) => {
  const { asUser, create, createShareable, view, accept } = await session(t);
  await asUser(sender);
  const id = await create('pending@example.test');
  await asUser(unverified);
  // Reading gives nothing; claiming is rejected with the SQLSTATE the action maps to the
  // "use a verified email" message, which is truer than a bare "link unavailable".
  assert.equal(await view(id), null);
  await assert.rejects(accept(id), { code: '42501' });
  await assert.rejects(create('another@example.test'), { code: '42501' });
  await assert.rejects(createShareable(), { code: '42501' });
});

test('an inverse invitation cannot overwrite a confirmed relationship', async (t) => {
  const { asUser, create, accept, roles } = await session(t);
  await asUser(sender);
  const first = await create('relative@example.test', 'parent');
  await asUser(relative);
  assert.equal(await accept(first), true);
  // Now the recipient tries to claim the opposite relationship for the same pair.
  const back = await create('sender@example.test', 'partner', 'Jamie');
  await asUser(sender);
  await assert.rejects(accept(back), { code: '23505' });
  assert.deepEqual(await roles(), ['parent']);
});

test('distant invitations confirm only the two accounts on the link', async (t) => {
  const { asUser, asOwner, value, create, view, accept, home, roles } = await session(t);
  await asUser(sender);
  await assert.rejects(create('grandparent@example.test', 'great-grandparent'), { code: '22023' });
  const toGrandparent = await create('grandparent@example.test', 'grandparent');
  const toGrandchild = await create('grandchild@example.test', 'grandchild');

  await asUser(grandparent);
  const details = await view(toGrandparent);
  assert.deepEqual(details, { inviter_name: 'Rae', relation: 'grandparent', is_shareable: false });
  assert.equal(relationshipOfInviter(details!.relation), 'grandchild');
  assert.equal(await view(toGrandchild), null);
  assert.equal(await accept(toGrandparent), true);
  assert.deepEqual(await roles(), ['grandchild']);

  await asUser(grandchild);
  assert.equal(viewerRole((await view(toGrandchild))!.relation, false), 'grandparent');
  assert.equal(await accept(toGrandchild), true);
  assert.deepEqual(await roles(), ['grandparent']);

  await asUser(sender);
  assert.equal((await home()).connections.length, 2);
  // No placeholder person for the generation in between, and no invented parent-child rows.
  await asOwner(async () => {
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.people'), 3);
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.connections'), 2);
  });
});

test('either side can remove a confirmed connection', async (t) => {
  const { asUser, create, accept, home, dropConnection } = await session(t);
  await asUser(sender);
  const id = await create('outsider@example.test', 'child', 'Rae');
  await asUser(outsider);
  assert.equal(await accept(id), true);
  const [connection] = (await home()).connections;
  assert.equal(connection.from_me, false);

  // A stranger cannot drop someone else's pair by guessing its id.
  await asUser(grandchild);
  assert.equal(await dropConnection(connection.id), false);

  await asUser(outsider);
  assert.equal(await dropConnection(connection.id), true);
  assert.deepEqual((await home()).connections, []);
  await asUser(sender);
  assert.deepEqual((await home()).connections, []);
});

test('export returns only the caller’s rows', async (t) => {
  const { asUser, create, accept, exportData } = await session(t);
  await asUser(sender);
  const id = await create('relative@example.test', 'parent', 'Rae');
  await asUser(relative);
  assert.equal(await accept(id), true);

  await asUser(sender);
  const mine = await exportData();
  assert.equal((mine.profile as { user_id: string }).user_id, sender);
  assert.ok(Array.isArray(mine.connections));
  assert.equal((mine.connections as unknown[]).length, 1);
  assert.equal(mine.format, 'family-atlas/1');

  await asUser(grandchild);
  const theirs = await exportData();
  assert.equal(theirs.profile, null);
  assert.deepEqual(theirs.connections, []);
  assert.deepEqual(theirs.invites, []);
});

test('deletion clears every row an account can reach', async (t) => {
  const { asUser, asOwner, value, create, accept, home, wipe, view } = await session(t);
  await asUser(sender);
  const pair = await create('relative@example.test', 'parent', 'Rae');
  await asUser(relative);
  await accept(pair);
  const pending = await create('outsider@example.test', 'child', 'Jamie');

  const result = await wipe();
  assert.deepEqual(result, { invites_removed: 1, connections_removed: 1, profile_removed: 1, auth_user_removed: false });

  await asOwner(async () => {
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.people where user_id = $1', [relative]), 0);
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.invites where inviter_id = $1', [relative]), 0);
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.connections where $1 in (inviter_id, recipient_id)', [relative]), 0);
    // Two accounts remain (sender and grandparent was never used here): nobody else's rows moved.
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.people'), 1);
  });

  await asUser(sender);
  assert.deepEqual((await home()).connections, []);
  await asUser(outsider);
  assert.equal(await view(pending), null);
});

test('retention removes closed invitations past their window', async (t) => {
  const { asUser, asOwner, value, exec, create, revoke, sweep, home } = await session(t);
  await asUser(sender);
  const doomed = await create('outsider@example.test', 'sibling');
  assert.equal(await revoke(doomed), true);
  await asOwner(async () => {
    await exec(`update atlas_private.invites set created_at = now() - interval '20 days', expires_at = now() - interval '13 days' where id = $1`, [doomed]);
  });

  assert.equal(await sweep(), 1);
  await asOwner(async () => {
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.invites where id = $1', [doomed]), 0);
  });

  // An open invitation is never swept, however the caller got here.
  await asUser(sender);
  const live = await create('outsider@example.test', 'partner');
  assert.equal(await sweep(), 0);
  assert.equal((await home()).pending.length, 1);
  await asOwner(async () => {
    assert.equal(await value<number>('select count(*)::int as value from atlas_private.invites where id = $1', [live]), 1);
  });
});

test('the per-account cap bounds invitations independently of the web tier', async (t) => {
  const { asUser, createShareable, home } = await session(t);
  await asUser(grandparent);
  let opened = 0;
  let code = '';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      await createShareable('parent', 'Rae');
      opened += 1;
    } catch (failure) {
      code = (failure as { code: string }).code;
      break;
    }
  }
  assert.equal(code, '54000', 'the cap must surface as a handled SQLSTATE');
  assert.equal(opened, 25);
  assert.equal((await home()).pending.length, 25);
});
