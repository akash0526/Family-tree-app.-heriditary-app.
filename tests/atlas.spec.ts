import { expect, test } from '@playwright/test';

test('explores in-laws and ancestors on the same map without duplicating people', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Explore your family tree' })).toBeVisible();
  const tree = page.getByRole('region', { name: 'Scrollable family tree' });
  const mira = tree.getByRole('button', { name: 'Mira Wren You' });
  const alex = tree.getByRole('button', { name: /^Alex Reed/ });
  const nora = tree.getByRole('button', { name: /^Nora Hart/ });
  const ivy = tree.getByRole('button', { name: /^Ivy Reed/ });
  await expect(mira).toBeInViewport();
  await expect(alex).toBeInViewport();
  expect((await mira.boundingBox())?.y).toEqual((await alex.boundingBox())?.y);
  await expect(nora).toHaveCount(1);
  await expect(alex).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: testInfo.outputPath('real-oak.png'), fullPage: true, caret: 'initial' });

  await alex.click();
  const profile = page.getByRole('complementary', { name: 'Alex Reed' });
  await expect(profile.getByText('@alex.reed')).toBeVisible();
  await expect.poll(async () => {
    const node = (await alex.boundingBox())!;
    const frame = (await tree.boundingBox())!;
    return Math.abs(node.x + node.width / 2 - frame.x - frame.width / 2);
  }).toBeLessThan(12);
  await profile.getByRole('button', { name: /^Rowan Reed/ }).click();
  await page.getByRole('complementary', { name: 'Rowan Reed' }).getByRole('button', { name: /^Sam Reed/ }).click();
  await expect(page.getByRole('complementary', { name: 'Sam Reed' })).toBeVisible();
  await expect(tree.getByRole('button', { name: /^Sam Reed/ })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'One connected tree' })).toBeVisible();

  await page.getByRole('button', { name: 'See whole tree' }).click();
  await expect(nora).toBeInViewport();
  await expect(ivy).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('whole-tree.png'), fullPage: true, caret: 'initial' });
  await page.getByRole('button', { name: 'Back to me' }).click();
  await expect(mira).toHaveAttribute('aria-current', 'true');
  expect(errors).toEqual([]);
});

test('pans both axes, zooms, and resets view', async ({ page, isMobile }) => {
  await page.goto('/');
  const tree = page.getByRole('region', { name: 'Scrollable family tree' });
  const mira = tree.getByRole('button', { name: 'Mira Wren You' });
  const currentZoom = page.getByLabel('Zoom level');
  const zoom = await tree.evaluate((element) => `${Math.round(Math.min(1, Math.max(0.7, element.clientWidth / 415)) * 100)}%`);
  await expect(currentZoom).toHaveText(zoom);
  const start = (await mira.boundingBox())!;
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(currentZoom).not.toHaveText(zoom);
  await page.getByRole('button', { name: 'Back to me' }).click();
  await expect(currentZoom).toHaveText(zoom);

  // Read positions relative to the canvas rather than to the document scroll position.
  const relative = async () => {
    const person = (await mira.boundingBox())!;
    const frame = (await tree.boundingBox())!;
    return { x: person.x - frame.x, y: person.y - frame.y };
  };
  /**
   * Wait until the view has genuinely stopped moving.
   *
   * `Zoom level` is committed on every frame of the 420ms ease, and a trip home barely changes
   * zoom at all, so waiting on the percentage alone returns while the pan is still in flight —
   * the baseline was then a mid-animation position that no gesture can ever land on again. Two
   * identical consecutive reads means the camera is at rest. The comparisons below stay exact:
   * this removes a race in when the expectation is captured, not any of its precision.
   */
  const atRest = async () => {
    let previous = await relative();
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await page.waitForTimeout(60);
      const now = await relative();
      if (now.x === previous.x && now.y === previous.y) return now;
      previous = now;
    }
    return previous;
  };
  const origin = await atRest();
  await page.getByRole('button', { name: 'Move right' }).click();
  await expect.poll(async () => (await relative()).x).toBeLessThan(origin.x - 10);
  await page.getByRole('button', { name: 'Move down' }).click();
  await expect.poll(async () => (await relative()).y).toBeLessThan(origin.y - 10);
  await page.getByRole('button', { name: 'Back to me' }).click();
  await expect.poll(atRest, { timeout: 15_000 }).toEqual(origin);
  await expect.poll(async () => (await mira.boundingBox())?.width).toBeCloseTo(start.width, 0);

  await tree.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await relative()).x).toBeGreaterThan(origin.x + 10);
  await page.getByRole('button', { name: 'Back to me' }).click();
  await expect.poll(atRest, { timeout: 15_000 }).toEqual(origin);
  if (!isMobile) {
    await tree.scrollIntoViewIfNeeded();
    const frame = (await tree.boundingBox())!;
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2 + 20);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width / 2 - 75, frame.y + frame.height / 2 - 50, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await relative()).x).toBeLessThan(origin.x - 10);
    await expect.poll(async () => (await relative()).y).toBeLessThan(origin.y - 10);
  } else {
    await tree.scrollIntoViewIfNeeded();
    const frame = (await tree.boundingBox())!;
    const x = frame.x + frame.width / 2;
    const y = frame.y + frame.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 35, y, id: 1 }, { x: x + 35, y, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 63, y, id: 1 }, { x: x + 63, y, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(currentZoom).not.toHaveText(zoom);
  }
});

test('finds a path only after opening More', async ({ page }) => {
  await page.goto('/');
  const from = page.getByRole('combobox', { name: 'From', exact: true });
  await expect(from).toHaveCount(0);
  await page.getByRole('navigation').locator('summary').click();
  await page.getByRole('button', { name: 'Find a connection' }).click();
  const submit = page.getByRole('button', { name: 'Trace connection' });
  await submit.click();
  const path = page.getByRole('list', { name: 'People on the connection path' });
  await expect(path.getByRole('button')).toHaveText([/Mira Wren/, /Alex Reed/, /Sam Reed/]);
  await path.getByRole('button', { name: /Sam Reed/ }).click();
  await expect(page.getByRole('complementary', { name: 'Sam Reed' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Scrollable family tree' }).getByRole('button', { name: /^Sam Reed/ })).toHaveAttribute('aria-current', 'true');
  await from.selectOption('ivy');
  await page.getByRole('combobox', { name: 'To', exact: true }).selectOption('nora');
  await submit.click();
  await expect(path.getByRole('button')).toHaveText([/Ivy Reed/, /Sam Reed/, /Alex Reed/, /Mira Wren/, /Elena Hart/, /Nora Hart/]);
});
