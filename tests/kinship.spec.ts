import { expect, test } from '@playwright/test';

test('switches the relationship language without changing the viewer or graph', async ({ page }) => {
  await page.goto('/living-tree');
  const tree = page.getByRole('region', { name: 'Scrollable family tree' });
  const language = page.getByRole('combobox', { name: /Relationship language/ });
  await expect(tree.getByRole('button', { name: 'Elena Hart Mother' })).toBeInViewport();
  await expect(tree.getByRole('button', { name: /^Julian Wren Father$/ })).toHaveCount(1);
  await language.selectOption('ne');
  const elena = tree.getByRole('button', { name: 'Elena Hart आमा' });
  const father = tree.getByRole('button', { name: 'Julian Wren बुबा' });
  await expect(elena).toHaveCount(1);
  await expect(father.locator('small')).toHaveAttribute('lang', 'ne');
  await expect(tree.getByRole('button', { name: 'Arjun Hart मामा' })).toHaveCount(1);
  await expect(tree.getByRole('button', { name: 'आमा वा बुबा', exact: true })).toHaveCount(1);
  await elena.click();
  await expect(page.getByRole('complementary', { name: 'Elena Hart' }).getByText('आमा', { exact: true })).toBeVisible();
  await expect(father).toHaveCount(1);
  await language.selectOption('en');
  await expect(tree.getByRole('button', { name: 'Elena Hart Mother' })).toHaveAttribute('aria-current', 'true');
  await expect(tree.getByRole('button', { name: /Sam Reed Wife’s sister/ })).toHaveCount(1);
  await language.selectOption('ne');
  await page.reload();
  await expect(language).toHaveValue('ne');
  await page.getByRole('link', { name: 'Real Oak', exact: true }).click();
  await expect(tree.getByRole('button', { name: 'Julian Wren बुबा' })).toHaveCount(1);
});
