import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseOrigin, siteOrigin } from '../lib/origin.ts';

test('only a bare origin is accepted', () => {
  assert.equal(parseOrigin('https://atlas.example.test')?.origin, 'https://atlas.example.test');
  assert.equal(parseOrigin('https://atlas.example.test:8443')?.origin, 'https://atlas.example.test:8443');
  for (const rejected of [
    undefined, null, '', '   ', 'atlas.example.test', 'not a url',
    'http://atlas.example.test',            // plaintext off-loopback
    'https://user:pass@atlas.example.test', // credentials in an origin
    'https://atlas.example.test/app',       // a path silently produces nested redirects
    'https://atlas.example.test?x=1',
    'https://atlas.example.test#frag',
    'javascript:alert(1)',
  ]) {
    assert.equal(parseOrigin(rejected), null, `rejected ${JSON.stringify(rejected)}`);
  }
});

test('http is allowed on loopback so OAuth can be tried locally', () => {
  for (const local of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000']) {
    assert.equal(parseOrigin(local)?.origin, local, local);
  }
  assert.equal(parseOrigin('http://localhost.localdomain:3000'), null);
});

test('the public origin comes from the variable that authorises redirects', () => {
  // APP_ORIGIN is what lib/auth/settings.ts uses; a second source of truth is how the
  // sitemap ended up advertising localhost in production.
  assert.equal(siteOrigin({ APP_ORIGIN: 'https://atlas.example.test' }), 'https://atlas.example.test');
  assert.equal(siteOrigin({}), null);
  assert.equal(siteOrigin({ APP_ORIGIN: 'http://prod.example.test' }), null);
});

test('NEXT_PUBLIC_APP_URL is honoured only as a deprecated fallback', () => {
  assert.equal(siteOrigin({ NEXT_PUBLIC_APP_URL: 'https://legacy.example.test' }), 'https://legacy.example.test');
  assert.equal(siteOrigin({ APP_ORIGIN: 'https://primary.example.test', NEXT_PUBLIC_APP_URL: 'https://legacy.example.test' }),
    'https://primary.example.test');
  assert.equal(siteOrigin({ NEXT_PUBLIC_APP_URL: 'http://prod.example.test' }), null);
});

test('an unusable origin returns null rather than a guess', () => {
  // A trailing slash is the same origin and must still work…
  assert.equal(siteOrigin({ APP_ORIGIN: 'https://atlas.example.test/' }), 'https://atlas.example.test');
  // …while anything else makes callers omit absolute metadata instead of emitting a
  // localhost URL. sitemap.ts and robots.ts both branch on this null.
  assert.equal(siteOrigin({ APP_ORIGIN: 'https://atlas.example.test/app', NEXT_PUBLIC_APP_URL: '   ' }), null);
  assert.equal(siteOrigin({ APP_ORIGIN: undefined, NEXT_PUBLIC_APP_URL: undefined }), null);
});
