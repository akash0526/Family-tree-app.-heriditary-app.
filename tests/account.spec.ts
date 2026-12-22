import { expect, test } from '@playwright/test';

const testAuth = process.env.ATLAS_TEST_AUTH === '1';

test('account screen renders and the sample atlas remains available', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Account' }).click();
  await page.waitForURL('**/account', { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Sign in to Family Atlas' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (testAuth) {
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Facebook' })).toBeVisible();
  } else {
    await expect(page.getByText('Social sign-in isn’t configured', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: /Continue with/ })).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Back to the atlas' }).click();
  await expect(page.getByRole('heading', { name: 'Explore your family tree' })).toBeVisible();
});

test('an incomplete callback returns to the account screen without caching', async ({ request }) => {
  const response = await request.get('/auth/callback', { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe(`/account?status=${testAuth ? 'failed' : 'unavailable'}`);
  expect(response.headers()['cache-control']).toContain('no-store');
});

for (const provider of ['Google', 'Facebook']) {
  test(`${provider} starts a PKCE flow through Supabase with the configured callback`, async ({ page, context, baseURL }) => {
    test.skip(!testAuth, 'Run with ATLAS_TEST_AUTH=1 to enable the synthetic provider endpoint.');
    await page.route('http://127.0.0.1:3101/auth/v1/authorize?**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/plain', body: 'Mock authorization endpoint' }));
    await page.goto('/account');
    await page.getByRole('button', { name: `Continue with ${provider}` }).click();
    await expect(page.getByText('Mock authorization endpoint')).toBeVisible();
    const target = new URL(page.url());
    expect(target.searchParams.get('provider')).toBe(provider.toLowerCase());
    expect(target.searchParams.get('redirect_to')).toBe(`${baseURL}/auth/callback`);
    expect(target.searchParams.get('code_challenge_method')?.toLowerCase()).toBe('s256');
    expect(target.searchParams.get('code_challenge')).toBeTruthy();
    const cookie = (await context.cookies(baseURL)).find(({ name }) => name.endsWith('-code-verifier'));
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  });
}
