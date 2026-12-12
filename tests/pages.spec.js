import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');

function findHtmlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? findHtmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
  });
}

function routeFromFile(file) {
  const fromRoot = relative(root, file).replaceAll('\\', '/');
  const fromContentRoot = fromRoot.replace(/^(src|public)\//, '');
  const route = fromContentRoot.replace(/\/?index\.html$/, '').replace(/\.html$/, '');
  return route ? `/${route}` : '/';
}

const contentRoots = ['src', 'public']
  .map(directory => resolve(root, directory))
  .filter(existsSync);
const pages = [...new Set(contentRoots.flatMap(findHtmlFiles).map(routeFromFile))].sort();

test.describe('site pages', () => {
  for (const route of pages) {
    test(`${route} renders`, async ({ page }) => {
      const pageErrors = [];
      const failedResources = [];

      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('response', response => {
        if (response.url().startsWith('http://127.0.0.1:4173') && response.status() >= 400) {
          failedResources.push(`${response.status()} ${new URL(response.url()).pathname}`);
        }
      });

      const response = await page.goto(route, { waitUntil: 'networkidle' });

      expect(response, `No response received for ${route}`).not.toBeNull();
      expect(response.status(), `Expected ${route} to load successfully`).toBe(200);
      await expect(page).toHaveTitle(/\S/);
      await expect(page.locator('body')).toBeVisible();
      await expect(page.locator('h1, h2').first()).toBeVisible();
      expect(pageErrors, `Client-side errors on ${route}`).toEqual([]);
      expect(failedResources, `Broken local resources on ${route}`).toEqual([]);
    });
  }

  test('unknown routes render the 404 page instead of the home page', async ({ page }) => {
    const response = await page.goto('/page-that-does-not-exist', { waitUntil: 'networkidle' });

    expect(response, 'No response received for unknown route').not.toBeNull();
    expect(response.status()).toBe(404);
    await expect(page).toHaveTitle(/404.*Page Not Found/);
    await expect(page.locator('#not-found-heading')).toHaveText('This page went off-script.');
    await expect(page.locator('body')).not.toContainText('Practical help for the work');
  });
});
