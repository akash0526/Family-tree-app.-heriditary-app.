import { expect, test } from '@playwright/test';

test('explores the sample tree and searches by name', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/builder');
  await expect(page.getByRole('heading', { name: 'The Wren family' })).toBeVisible();
  const tree = page.getByRole('region', { name: 'Family connections' });
  await expect(tree.getByRole('heading', { name: 'Mira Wren' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: testInfo.outputPath('sample-tree.png'), fullPage: true, caret: 'initial' });

  await tree.getByRole('button', { name: 'Noah Reed' }).click();
  await expect(tree.getByRole('heading', { name: 'Noah Reed' })).toBeFocused();
  const parents = tree.getByRole('list', { name: 'Parents' });
  await expect(parents.getByRole('button', { name: 'Mira Wren' })).toBeVisible();
  await expect(parents.getByRole('button', { name: 'Alex Reed' })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Find someone by name' });
  const directory = page.getByRole('complementary', { name: 'People' });
  await search.fill('nothing matches');
  await expect(directory.getByText('No people match that name.')).toBeVisible();
  await search.fill('elena');
  await expect(directory.getByRole('button')).toHaveCount(1);
  await directory.getByRole('button', { name: 'Elena Wren' }).click();
  await expect(tree.getByRole('heading', { name: 'Elena Wren' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('starts a tree and adds an adoptive parent', async ({ page }) => {
  await page.goto('/builder');
  await page.getByRole('button', { name: 'Start a tree' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tree name').fill('A new tree');
  await dialog.getByLabel('Starting person’s name').fill('Taylor');
  await dialog.getByRole('button', { name: 'Create tree' }).click();
  await expect(page.getByRole('heading', { name: 'A new tree' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Taylor' })).toBeFocused();

  const add = page.getByRole('button', { name: 'Add relative' });
  await add.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  await add.click();
  await dialog.getByLabel('Person’s name').fill('Rae');
  const relationship = dialog.getByRole('combobox', { name: 'Relationship', exact: true });
  const parentage = dialog.getByRole('combobox', { name: 'Type of parent-child relationship' });
  await relationship.selectOption('partner');
  await expect(parentage).toBeHidden();
  await relationship.selectOption('parent');
  await parentage.selectOption('adoptive');
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await page.getByRole('list', { name: 'Parents' }).getByRole('button', { name: 'Rae Adoptive' }).click();
  await expect(page.getByRole('list', { name: 'Children' }).getByRole('button', { name: 'Taylor Adoptive' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'The Wren family' })).toBeVisible();
});
