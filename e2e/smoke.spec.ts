import { expect, test } from '@playwright/test';

test('build a base, add and drag a magnet, download it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('./');
  await expect(page.getByTestId('summary')).toContainText('Watertight', { timeout: 30_000 });
  await expect(page.getByTestId('magnet-item')).toHaveCount(1);

  // add a second 5x2 magnet: it is placed off-centre, so the two don't overlap
  await page.getByTestId('add-5x2').click();
  await expect(page.getByTestId('magnet-item')).toHaveCount(2);
  await expect(page.locator('.magnet.error')).toHaveCount(0);

  // select the first magnet (centre) and drag it far to the right in the top-down view:
  // it must stop at the wall, never leave the plane
  await page.getByTestId('magnet-item').nth(1).getByTestId('magnet-delete').click();
  await expect(page.getByTestId('magnet-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Top-down' }).click();
  await page.waitForTimeout(500);
  const box = (await page.locator('.viewport-canvas canvas').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cx + i * 60, cy, { steps: 2 });
  await page.mouse.up();
  const x = Number(await page.getByTestId('magnet-x').inputValue());
  const y = Number(await page.getByTestId('magnet-y').inputValue());
  expect(x).toBeGreaterThan(5); // it moved
  expect(x).toBeLessThan(11.5); // and was clamped inside a 32 mm base (pocket r 2.6, wall 1.2)
  expect(Math.abs(y)).toBeLessThan(0.6);
  await expect(page.locator('.magnet.error')).toHaveCount(0);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ]);
  expect(download.suggestedFilename()).toBe('base-32mm-1x5x2.stl');
  expect(errors).toEqual([]);
});

test('a downloaded STL / 3MF can be opened again to keep editing', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('summary')).toContainText('Watertight', { timeout: 30_000 });
  await page.getByTestId('add-5x2').click();
  await expect(page.getByTestId('magnet-item')).toHaveCount(2);

  for (const format of ['stl', '3mf'] as const) {
    await page.getByLabel('File format').selectOption(format);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download').click(),
    ]);
    const path = await download.path();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByTestId('magnet-item')).toHaveCount(1);

    await page.getByTestId('open-file').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/octet-stream',
      buffer: (await import('node:fs')).readFileSync(path),
    });
    await expect(page.getByTestId('magnet-item')).toHaveCount(2);
    await expect(page.getByRole('status')).toContainText('Opened');
  }

  // a file that wasn't made by the app is refused with a message
  await page.getByTestId('open-file').setInputFiles({
    name: 'other.stl',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(184),
  });
  await expect(page.getByRole('status')).toContainText('no saved design');
  await expect(page.getByTestId('magnet-item')).toHaveCount(2);
});

test('a Star Wars: Legion base with notches and quadrant lines builds and downloads', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.getByTestId('summary')).toContainText('Watertight', { timeout: 30_000 });
  await page.getByRole('radio', { name: 'SW-Legion' }).click();
  await page.getByTestId('base-preset').selectOption('l100');
  await expect(page.getByTestId('legion-notches')).toBeVisible();
  await expect(page.getByTestId('summary')).toContainText('Watertight', { timeout: 30_000 });
  await page.screenshot({ path: 'test-results/legion-100.png' });

  // 4 notches still build
  await page.getByTestId('legion-notches').getByRole('radio', { name: '4' }).click();
  await expect(page.getByTestId('summary')).toContainText('Watertight', { timeout: 30_000 });

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ]);
  expect(download.suggestedFilename()).toBe('base-legion-100mm-1x5x2.stl');
});
