import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectSitePages, htmlToMarkdown, renderLlmsTxt, renderSitemap } from '../scripts/build-markdown.js';
import { buildLabsFeed } from '../scripts/build-labs-feed.js';

test('renders semantic Markdown from a site page', () => {
  const markdown = htmlToMarkdown(`
    <title>Example &amp; Test</title>
    <meta name="description" content="A sample page">
    <main><h1>Example</h1><p>A <strong>useful</strong> paragraph.</p></main>
  `);

  assert.equal(markdown, '# Example & Test\n\n> A sample page\n\n# Example\n\nA **useful** paragraph.\n');
});

test('indexes canonical text and HTML representations without embedded apps', () => {
  const pages = collectSitePages('src');
  const llms = renderLlmsTxt(pages);
  const sitemap = renderSitemap(pages);

  assert.ok(pages.some(({ route }) => route === 'labs/asemia'));
  assert.ok(pages.every(({ route }) => !route.startsWith('html/')));
  assert.match(llms, /\/labs\.rss\)$/m);
  assert.ok(pages.every(({ route }) => sitemap.includes(`<loc>https://www.ianrandmckenzie.com/${route}</loc>`)));
});

test('builds a canonical RSS feed and keeps populated lab items', () => {
  const { xml, count } = buildLabsFeed();

  assert.ok(count > 0);
  assert.equal(xml.match(/<item>/g)?.length, count);
  assert.match(xml, /<atom:link href="https:\/\/www\.ianrandmckenzie\.com\/labs\.rss"/);
  assert.doesNotMatch(xml, /\/labs\/tools/);
});
