import { expect, test } from '@playwright/test';

const invite = '00000000-0000-4000-8000-000000000012';
const path = `/invite/${invite}`;
const testAuth = process.env.ATLAS_TEST_AUTH === '1';

test('invite details stay private until the recipient signs in', async ({ page }) => {
  const response = await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Open a family invitation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm connection' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(response?.headers()['cache-control']).toContain('no-store');
  expect(response?.headers()['referrer-policy']).toBe('no-referrer');
  if (testAuth) {
    await expect(page.getByText('Sign in with the email address', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  } else {
    await expect(page.getByText('Invitations aren’t configured in this environment.')).toBeVisible();
  }
  await page.goto('/connections');
  await expect(page.getByRole('heading', { name: 'Sign in to Family Atlas' })).toBeVisible();
});

test('the social sign-in callback returns to the invitation on a cancelled attempt', async ({ page, context, baseURL }) => {
  test.skip(!testAuth, 'Run with ATLAS_TEST_AUTH=1 to enable a synthetic provider endpoint.');
  await page.route('http://127.0.0.1:3101/auth/v1/authorize?**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/plain', body: 'Mock authorization endpoint' }));
  await page.goto(path);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Mock authorization endpoint')).toBeVisible();
  expect((await context.cookies(baseURL)).find(({ name }) => name === 'atlas-invite-return')).toMatchObject({ httpOnly: true, value: invite });
  await page.goto('/auth/callback?error=access_denied');
  await expect(page).toHaveURL(`${baseURL}${path}?status=failed`);
  await expect(page.getByRole('region', { name: 'Open a family invitation' }).getByRole('alert')).toHaveText('Sign-in wasn’t completed. Try again with the invited account.');
  expect((await context.cookies(baseURL)).some(({ name }) => name === 'atlas-invite-return')).toBe(false);
});
