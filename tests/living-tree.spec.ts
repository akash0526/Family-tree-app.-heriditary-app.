import { expect, test } from '@playwright/test';

test('opens the Living Tree and invites a relative several generations away', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.getByRole('link', { name: 'Try Living Tree' }).click();
  await expect(page.getByRole('heading', { name: 'Into the Living Tree' })).toBeVisible({ timeout: 20_000 });
  const tree = page.getByRole('region', { name: 'Scrollable family tree' });
  await expect(tree.getByRole('button', { name: 'Mira Wren You' })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: testInfo.outputPath('living-branch.png'), fullPage: true, caret: 'initial' });
  await page.getByRole('button', { name: 'See whole tree' }).click();
  await expect(tree).toHaveAttribute('data-distance', 'canopy');
  await expect(tree.getByRole('button', { name: /^Nora Hart/ })).toBeInViewport();
  await expect(tree.getByRole('button', { name: /^Ivy Reed/ })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('whole-canopy.png'), fullPage: true, caret: 'initial' });
  await page.getByRole('button', { name: 'Back to me' }).click();
  await expect(tree).toHaveAttribute('data-distance', 'branch');

  await page.getByRole('button', { name: 'Try an invitation' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Relationship to Mira Wren' }).selectOption('grandparent');
  await expect(dialog.getByRole('combobox', { name: 'Who is in between?' })).toHaveValue('');
  await dialog.getByRole('textbox', { name: 'Person’s name' }).fill('Jamie Example');
  await dialog.getByRole('button', { name: 'Create practice invite' }).click();
  await expect(dialog.getByRole('heading', { name: 'Invitation pending' })).toBeVisible();
  await expect(dialog.getByText(/person in between isn’t recorded/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Return to the tree' }).click();
  await expect(tree.getByRole('button', { name: 'Jamie Example Practice invite pending' })).toBeInViewport();
  await tree.getByRole('button', { name: 'Jamie Example Practice invite pending' }).click();
  await dialog.getByRole('button', { name: 'Simulate acceptance' }).click();
  await expect(dialog.getByRole('heading', { name: 'Demo spot claimed' })).toBeVisible();
  await expect(dialog.getByText(/intervening relationships are not confirmed/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Return to the tree' }).click();
  await expect(tree.getByRole('button', { name: 'Jamie Example Claimed · links unconfirmed' })).toBeVisible();
  await page.reload();
  await expect(tree.getByRole('button', { name: /^Jamie Example/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('can start a descendant invitation from another person’s branch', async ({ page }) => {
  await page.goto('/living-tree');
  const tree = page.getByRole('region', { name: 'Scrollable family tree' });
  await tree.getByRole('button', { name: 'Alex Reed Wife' }).click();
  await page.getByRole('button', { name: 'Invite from Alex’s branch' }).click();
  const dialog = page.getByRole('dialog');
  const relationship = dialog.getByRole('combobox', { name: 'Relationship to Alex Reed' });
  await relationship.selectOption('grandchild');
  await dialog.getByRole('combobox', { name: 'Who is in between?' }).selectOption('Ada Wren');
  await dialog.getByRole('textbox', { name: 'Person’s name' }).fill('Casey Example');
  await dialog.getByRole('button', { name: 'Create practice invite' }).click();
  await expect(dialog.getByText(/Via Ada Wren/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Return to the tree' }).click();
  await expect(tree.getByRole('button', { name: 'Casey Example Practice invite pending' })).toHaveCount(1);
});