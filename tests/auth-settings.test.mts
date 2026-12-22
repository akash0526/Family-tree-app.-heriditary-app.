import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getAuthSettings } from '../lib/auth/settings.ts';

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
