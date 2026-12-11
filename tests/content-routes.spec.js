import { collectSitePages } from '../scripts/build-markdown.js';
import { expect, test } from '@playwright/test';

const markdownRoutes = collectSitePages('src').map(({ route }) => `/${route || 'index'}.md`);

test.describe('content representations', () => {
  for (const route of markdownRoutes) {
    test(`${route} serves Markdown`, async ({ request }) => {
      const response = await request.get(route);

      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('text/markdown');
      const body = await response.text();
      expect(body).toMatch(/^# .+\n/);
      expect(body.trim().length).toBeGreaterThan(100);
    });
  }

  test('/llms.txt describes the canonical pages and feed', async ({ request }) => {
    const response = await request.get('/llms.txt');
    const body = await response.text();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    expect(body).toContain('## Pages');
    expect(body).toContain('/labs.rss');
    for (const route of markdownRoutes) {
      expect(body).toContain(`https://www.ianrandmckenzie.com${route}`);
    }
  });

  test('/robots.txt exposes the public text and XML resources', async ({ request }) => {
    const response = await request.get('/robots.txt');
    const body = await response.text();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    expect(body).toContain('Allow: /*.md');
    expect(body).toContain('/llms.txt');
    expect(body).toContain('/labs.rss');
    expect(body).toContain('/sitemap.xml');
  });

  test('/sitemap.xml lists the canonical HTML pages', async ({ request }) => {
    const response = await request.get('/sitemap.xml');
    const body = await response.text();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/xml');
    expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    for (const { route } of collectSitePages('src')) {
      expect(body).toContain(`<loc>https://www.ianrandmckenzie.com/${route}</loc>`);
    }
  });

  for (const route of ['/labs.rss', '/labs.xml']) {
    test(`${route} serves a populated RSS feed`, async ({ request }) => {
      const response = await request.get(route);
      const body = await response.text();

      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/rss+xml');
      expect(body).toContain('<rss version="2.0"');
      expect(body).toContain('rel="self"');
      expect(body).toContain('https://www.ianrandmckenzie.com/labs.rss');
      expect(body.match(/<item>/g)?.length).toBeGreaterThan(0);
    });
  }
});
