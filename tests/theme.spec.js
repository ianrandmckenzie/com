import { expect, test } from '@playwright/test';

test('theme toggle updates the page and persists across reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  const html = page.locator('html');
  const toggle = page.locator('#theme-toggle');
  await expect(html).not.toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute('aria-label', /currently Light/);

  await toggle.click();
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute('aria-label', /currently Dark/);
  expect(await page.evaluate(() => localStorage.getItem('theme-preference'))).toBe('dark');

  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-label', /currently Dark/);

  await page.locator('#theme-toggle').click();
  await expect(html).not.toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem('theme-preference'))).toBe('light');
});
