import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getAuthSettings } from '../lib/auth/settings.ts';
import { cookieAdapter } from '../lib/auth/cookies.ts';

const env = {
  APP_ORIGIN: 'https://atlas.example.test',
  SUPABASE_URL: 'https://project.example.test',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_only',
  AUTH_PROVIDERS: 'google, facebook, unsupported',
};

test('enables only supported social providers and uses a fixed callback', () => {
  const settings = getAuthSettings(env);
  assert.equal(settings?.callbackUrl, 'https://atlas.example.test/auth/callback');
  assert.deepEqual(settings?.providers, ['google', 'facebook']);
  assert.equal(settings?.secure, true);
});

test('requires a publishable key, configured provider and safe origins', () => {
  assert.equal(getAuthSettings({}), null);
  assert.equal(getAuthSettings({ ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fake' }), null);
  assert.equal(getAuthSettings({ ...env, AUTH_PROVIDERS: 'unsupported' }), null);
  assert.equal(getAuthSettings({ ...env, SUPABASE_URL: 'https://example.test/path' }), null);
  assert.equal(getAuthSettings({ ...env, APP_ORIGIN: 'http://atlas.example.test' }), null);
});

test('allows HTTP on loopback so OAuth can be tried locally', () => {
  const settings = getAuthSettings({ ...env, APP_ORIGIN: 'http://localhost:3000' });
  assert.equal(settings?.callbackUrl, 'http://localhost:3000/auth/callback');
  assert.equal(settings?.secure, false);
});

// ---------------------------------------------------------------------------
// Cookie persistence. Pages render in read mode because proxy.ts has already
// refreshed and stored the session; a page that silently needs write mode loses
// sessions with no error at all, so the guard needs a test of its own.
// lib/auth/cookies.ts exists as its own module so this runs without importing
// next/headers into the test process.
// ---------------------------------------------------------------------------

function fakeJar() {
  const store = new Map<string, string>();
  return {
    store,
    getAll: () => [...store].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => { store.set(name, value); },
  };
}

test('read mode leaves the jar untouched and write mode persists the refresh', () => {
  const changes = [{ name: 'sb-refresh-token', value: 'new', options: { path: '/' } }];

  const readOnly = fakeJar();
  cookieAdapter(readOnly, false).setAll?.(changes, {});
  assert.deepEqual([...readOnly.store], [], 'a read-only client must not write cookies');

  const writable = fakeJar();
  cookieAdapter(writable, true).setAll?.(changes, {});
  assert.equal(writable.store.get('sb-refresh-token'), 'new');
});

test('the adapter still reads every cookie in both modes', () => {
  const jar = fakeJar();
  jar.store.set('sb-access-token', 'a');
  jar.store.set('other', 'b');
  for (const persist of [false, true]) {
    assert.deepEqual(cookieAdapter(jar, persist).getAll(), [{ name: 'sb-access-token', value: 'a' }, { name: 'other', value: 'b' }]);
  }
});
