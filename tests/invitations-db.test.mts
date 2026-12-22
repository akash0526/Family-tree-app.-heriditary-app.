import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { relationshipOfInviter } from '../lib/invitations.ts';
import type { ConnectionsHome, InviteDetails } from '../lib/invitations.ts';

const sender = '00000000-0000-4000-8000-000000000001';
const relative = '00000000-0000-4000-8000-000000000002';
const outsider = '00000000-0000-4000-8000-000000000003';
const unverified = '00000000-0000-4000-8000-000000000004';
const grandparent = '00000000-0000-4000-8000-000000000005';
const grandchild = '00000000-0000-4000-8000-000000000006';

const migration = await readFile(new URL('../supabase/migrations/202612220001_relationship_invites.sql', import.meta.url), 'utf8');
const distantMigration = await readFile(new URL('../supabase/migrations/202612220002_grandfamily_invites.sql', import.meta.url), 'utf8');

test('private relationship lifecycle on PostgreSQL', async (t) => {
  const db = new PGlite();
  try {
    // Supply the roles and auth.uid() normally provided by a Supabase project.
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
    await db.exec(migration);

    async function asUser(id?: string) {
      await db.exec(`reset role; set role ${id ? 'authenticated' : 'anon'}`);
      await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? '']);
    }
    async function value<T>(sql: string, params: string[] = []) {
      return (await db.query<{ value: T }>(sql, params)).rows[0].value;
    }
    const create = (email: string, relation = 'parent', name = 'Rae') =>
      value<string>('select public.atlas_create_invite($1, $2, $3) as value', [email, relation, name]);
    const view = (id: string) => value<InviteDetails | null>('select public.atlas_read_invite($1) as value', [id]);
    const accept = (id: string) => value<boolean>('select public.atlas_accept_invite($1,$2) as value', [id, 'Jamie']);
    const revoke = (id: string) => value<boolean>('select public.atlas_revoke_invite($1) as value', [id]);
    const home = () => value<ConnectionsHome>('select public.atlas_connections_home() as value');

    await t.test('only an intended verified recipient can read or confirm', async () => {
      await asUser(sender);
      const id = await create(' Relative@Example.test ');
      assert.equal((await home()).pending[0].email, 'relative@example.test');
      assert.deepEqual((await home()).connections, []);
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
      assert.deepEqual(await view(id), { inviter_name: 'Rae', relation: 'parent' });
      assert.equal(await accept(id), true);
      assert.equal(await accept(id), false);
      assert.equal(await view(id), null);
      assert.deepEqual((await home()).connections.map(({ name, relation }) => [name, relation]), [['Rae', 'child']]);
      await asUser(sender);
      assert.deepEqual((await home()).pending, []);
      assert.deepEqual((await home()).connections.map(({ name, relation }) => [name, relation]), [['Jamie', 'parent']]);
      await asUser(outsider);
      assert.deepEqual((await home()).connections, []);
    });

    await t.test('revoked and expired links cannot be used', async () => {
      await asUser(sender);
      const id = await create('outsider@example.test');
      assert.equal(await revoke(id), true);
      const expired = await create('outsider@example.test');
      await db.exec('reset role');
      await db.query('update atlas_private.invites set expires_at = now() - interval \'1 day\' where id = $1', [expired]);
      await asUser(outsider);
      for (const link of [id, expired]) {
        assert.equal(await view(link), null);
        assert.equal(await accept(link), false);
      }
      await asUser(sender);
      assert.deepEqual((await home()).pending, []);
      assert.notEqual(await create('outsider@example.test'), expired);
    });

    await t.test('unverified email cannot be used to claim a link or send an invitation', async () => {
      await asUser(sender);
      const id = await create('pending@example.test');
      await asUser(unverified);
      assert.equal(await view(id), null);
      assert.equal(await accept(id), false);
      await assert.rejects(create('another@example.test'), { code: '42501' });
    });

    await t.test('an inverse invitation cannot overwrite a confirmed relationship', async () => {
      await asUser(relative);
      const id = await create('sender@example.test', 'partner', 'Jamie');
      await asUser(sender);
      await assert.rejects(accept(id), { code: '23505' });
      assert.deepEqual((await home()).connections.map(({ name, relation }) => [name, relation]), [['Jamie', 'parent']]);
    });
    await t.test('upgrades existing invitations and confirms only the two people on a distant link', async () => {
      await asUser(sender);
      const pendingBefore = (await home()).pending;
      assert.ok(pendingBefore.length > 0);
      await db.exec('reset role');
      await db.exec(distantMigration);
      const before = await value<number>('select count(*)::int as value from atlas_private.people');
      await asUser(sender);
      assert.deepEqual((await home()).pending, pendingBefore);
      assert.deepEqual((await home()).connections.map(({ relation }) => relation), ['parent']);
      await assert.rejects(create('grandparent@example.test', 'great-grandparent'), { code: '22023' });
      const toGrandparent = await create('grandparent@example.test', 'grandparent');
      const toGrandchild = await create('grandchild@example.test', 'grandchild');

      await asUser();
      await assert.rejects(create('grandparent@example.test', 'grandparent'), { code: '42501' });
      await assert.rejects(home(), { code: '42501' });
      await asUser(outsider);
      assert.equal(await view(toGrandparent), null);
      assert.equal(await accept(toGrandparent), false);
      assert.deepEqual((await home()).connections, []);
      await asUser(grandparent);
      const details = await view(toGrandparent);
      assert.deepEqual(details, { inviter_name: 'Rae', relation: 'grandparent' });
      assert.equal(relationshipOfInviter(details!.relation), 'grandchild');
      assert.equal(await view(toGrandchild), null);
      assert.equal(await accept(toGrandparent), true);
      assert.equal(await accept(toGrandparent), false);
      assert.deepEqual((await home()).connections.map(({ name, relation }) => [name, relation]), [['Rae', 'grandchild']]);
      await asUser(grandchild);
      assert.equal(relationshipOfInviter((await view(toGrandchild))!.relation), 'grandparent');
      assert.equal(await accept(toGrandchild), true);
      assert.deepEqual((await home()).connections.map(({ name, relation }) => [name, relation]), [['Rae', 'grandparent']]);
      await asUser(sender);
      assert.deepEqual((await home()).connections.map(({ relation }) => relation).sort(), ['grandchild', 'grandparent', 'parent']);
      await db.exec('reset role');
      assert.equal(await value<number>('select count(*)::int as value from atlas_private.people'), before + 2);
      assert.equal(await value<number>('select count(*)::int as value from atlas_private.connections'), 3);
    });
  } finally {
    await db.close();
  }
});
