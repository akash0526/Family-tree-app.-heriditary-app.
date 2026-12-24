import { expect, test } from '@playwright/test';

test('the privacy page states only what this build can do', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: testInfo.outputPath('privacy.png'), fullPage: true, caret: 'initial' });

  // A pinned revision date. Rendering "today" would make every visit claim the policy had
  // just been rewritten.
  await expect(page.getByText(/^Last updated:/)).toContainText('December 2026');

  // No invented contact address when the operator has not configured SUPPORT_EMAIL.
  await expect(page.getByText('yourdomain.com')).toHaveCount(0);

  // The rights it lists must be routes that actually work: export is a GET, erasure lives on
  // the account page because /api/user/delete only accepts DELETE.
  await expect(page.getByRole('link', { name: 'download your data' })).toHaveAttribute('href', '/api/user/export?download=1');
  await expect(page.getByRole('link', { name: 'delete your Atlas data' })).toHaveAttribute('href', '/account');
  await expect(page.getByRole('link', { name: /remove a confirmed/ })).toHaveAttribute('href', '/connections');

  expect(errors).toEqual([]);
});

test('the privacy page is reachable from the public atlas', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Explore your family tree' })).toBeVisible();
  await page.getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await expect(page).toHaveURL(/\/privacy$/);
});
