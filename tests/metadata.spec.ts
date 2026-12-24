import { expect, test } from '@playwright/test';

/**
 * The e2e server starts with `APP_ORIGIN=http://127.0.0.1:3100` (playwright.config.ts), so
 * these assert that metadata is built from the configured origin. Both files used to read
 * `NEXT_PUBLIC_APP_URL`, which nothing in the repository defines, and quietly published
 * http://localhost:3000 in production.
 */
const origin = 'http://127.0.0.1:3100';

test('the sitemap lists this deployment, not a hardcoded fallback', async ({ request }) => {
  const response = await request.get('/sitemap.xml');
  expect(response.ok()).toBeTruthy();
  const xml = await response.text();
  expect(xml).toContain(`${origin}/`);
  expect(xml).toContain(`${origin}/living-tree`);
  expect(xml).toContain(`${origin}/builder`);
  expect(xml).toContain(`${origin}/privacy`);
  expect(xml).not.toContain('localhost:3000');
});

test('robots.txt points at the real sitemap and keeps private routes out of search', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.ok()).toBeTruthy();
  const text = await response.text();
  expect(text).toContain(`${origin}/sitemap.xml`);
  expect(text).toContain('Allow: /privacy');
  for (const privatePath of ['/account', '/connections', '/invite/', '/auth/', '/api/']) {
    expect(text).toContain(`Disallow: ${privatePath}`);
  }
  expect(text).not.toContain('localhost:3000');
});
