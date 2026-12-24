import { strict as assert } from 'node:assert';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  acceptInviteErrors, accountMessages, connectionsMessages, createInviteErrors, failedOutcome,
  inviteMessages, outcomeForError, redirectFor, statusMessage,
} from '../lib/invite-status.ts';

const migrationDir = new URL('../supabase/migrations/', import.meta.url);
const migrations = await Promise.all(
  (await readdir(fileURLToPath(migrationDir))).filter((name) => name.endsWith('.sql')).sort()
    .map(async (name) => `${name}\n${await readFile(new URL(name, migrationDir), 'utf8')}`),
);
const sql = migrations.join('\n');

/** The last `create [or replace] function` body wins, which is the definition a deploy ends with. */
function definitionOf(name: string) {
  const marker = `function public.${name}(`;
  const at = sql.lastIndexOf(marker);
  assert.notEqual(at, -1, `${name} is not defined in any migration`);
  const start = sql.indexOf('$$', at) + 2;
  const end = sql.indexOf('$$;', start);
  return sql.slice(start, end === -1 ? undefined : end);
}

/** SQLSTATEs the function raises explicitly. A SQLSTATE is exactly five characters. */
function raisedCodes(body: string) {
  return [...body.matchAll(/errcode\s*=\s*'([0-9A-Za-z]{5})'/g)].map(([, code]) => code);
}

const tables: Record<string, Record<string, { status: string; on: string }>> = {
  atlas_create_invite: createInviteErrors,
  atlas_create_shareable_invite: createInviteErrors,
  atlas_accept_invite: acceptInviteErrors,
};

test('every SQLSTATE an invitation function raises is mapped', () => {
  // This is the check that would have caught the shipped defect: the shareable insert failed
  // with 23514, no table named it, and the user saw a generic "try again".
  for (const [name, table] of Object.entries(tables)) {
    const raised = raisedCodes(definitionOf(name));
    assert.ok(raised.length > 0, `${name} is expected to validate its input`);
    for (const code of raised) {
      assert.ok(table[code], `${name} raises ${code}, which lib/invite-status.ts does not map`);
    }
  }
});

test('codes that reach the app without an explicit RAISE are mapped too', () => {
  // Unique violations arrive from the indexes rather than from an errcode clause.
  assert.equal(createInviteErrors['23505'].status, 'duplicate', 'atlas_one_pending_invite_per_email');
  assert.equal(acceptInviteErrors['23505'].status, 'already-connected', 'atlas_one_connection_per_pair');
  assert.ok(sql.includes('atlas_one_pending_invite_per_email'));
  assert.ok(sql.includes('atlas_one_connection_per_pair'));
});

test('the database raises nothing the status tables do not know about', () => {
  const mapped = new Set(Object.values(tables).flatMap((table) => Object.keys(table)));
  // atlas_delete_account's guard is unreachable (both callers authenticate first) and its
  // failure path is an HTTP status, not a status token.
  const handledOutsideTheseTables = new Map([
    ['42501', 'public.atlas_delete_account only: accountAuthClient + getUser() run before the RPC, and lib/user-data.ts maps any error to 502'],
  ]);
  for (const code of new Set([...sql.matchAll(/errcode\s*=\s*'([0-9A-Za-z]{5})'/g)].map(([, c]) => c))) {
    const reachable = mapped.has(code) || handledOutsideTheseTables.has(code);
    assert.ok(reachable, `SQLSTATE ${code} is raised in a migration but never mapped`);
  }
  // Keep the allowlist honest: a code that is no longer raised must not linger in it.
  const actuallyRaised = new Set([...sql.matchAll(/errcode\s*=\s*'([0-9A-Za-z]{5})'/g)].map(([, c]) => c));
  for (const code of handledOutsideTheseTables.keys()) {
    assert.ok(actuallyRaised.has(code), `${code} is no longer raised; drop it from the allowlist`);
  }
});

test('every status token the actions can emit has copy on the page it lands on', () => {
  const pages: Record<string, Record<string, string>> = { connections: connectionsMessages, invite: inviteMessages };
  for (const table of Object.values(tables)) {
    for (const outcome of Object.values(table)) {
      const messages = pages[outcome.on];
      assert.ok(messages, `unknown page ${outcome.on}`);
      assert.ok(messages[outcome.status], `?status=${outcome.status} has no copy on /${outcome.on}`);
    }
  }
  assert.ok(connectionsMessages[failedOutcome.status]);
  // Tokens the pages accept directly from a redirect must not be orphaned either.
  for (const token of ['connected', 'rate-limited', 'removed', 'revoked']) {
    assert.ok(connectionsMessages[token], `${token} is linked by an action but has no copy`);
  }
  for (const token of ['expired', 'sign-out-failed', 'unavailable']) {
    assert.ok(inviteMessages[token], `${token} is linked but has no copy`);
  }
  for (const token of ['deleted', 'delete-failed']) {
    assert.ok(accountMessages[token], `${token} is redirected to /account but has no copy`);
  }
});

test('an unknown failure falls back to a token that always renders', () => {
  for (const error of [null, undefined, {}, { code: 'ZZZZZ' }, { code: '' }]) {
    assert.deepEqual(outcomeForError(error as never, createInviteErrors), failedOutcome);
  }
  assert.equal(outcomeForError({ code: '23514' }, createInviteErrors).status, 'failed');
});

test('the redirect lands on the page that owns the copy', () => {
  const urls = { connections: '/connections', invite: '/invite/00000000-0000-4000-8000-000000000012' };
  assert.equal(redirectFor(createInviteErrors['54000'], urls), '/connections?status=invite-limit');
  assert.equal(redirectFor(acceptInviteErrors['42501'], urls), `${urls.invite}?status=email`);
  assert.equal(redirectFor(acceptInviteErrors['23505'], urls), '/connections?status=already-connected');
  // Existing query strings and fragments survive.
  // A query must be added before the fragment, or the server never sees it.
  assert.equal(redirectFor(failedOutcome, { connections: '/connections?issued=abc#invite-abc', invite: '/invite/x' }),
    '/connections?issued=abc&status=failed#invite-abc');
});

test('a repeated query parameter cannot hide the message', () => {
  assert.equal(statusMessage(connectionsMessages, ['connected', 'failed']), connectionsMessages.connected);
  assert.equal(statusMessage(connectionsMessages, 'connected'), connectionsMessages.connected);
  assert.equal(statusMessage(connectionsMessages, 'not-a-status'), null);
  assert.equal(statusMessage(connectionsMessages, undefined), null);
  assert.equal(statusMessage(connectionsMessages, []), null);
});
