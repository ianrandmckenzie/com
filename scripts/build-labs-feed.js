import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { decodeEntities } from './build-markdown.js';

const SITE_URL = 'https://www.ianrandmckenzie.com';

const EXCLUDED_PATHS = new Set(['/labs/tools']);

const escapeXml = value => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const text = html => decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function lastModified(file) {
  try {
    const iso = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { encoding: 'utf8' }).trim();
    if (iso) return new Date(iso);
  } catch {
    // Fall through to file mtime outside a git checkout.
  }
  return existsSync(file) ? statSync(file).mtime : new Date();
}

export function parseLabEntries(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;
  const entries = [];
  const seen = new Set();
  for (const [, href, body] of main.matchAll(/<a\b[^>]*href=["'](\/labs\/[^"'#?]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = body.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i)?.[1];
    const description = body.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];
    const ref = body.match(/REF:\s*([A-Z0-9-]+)/)?.[1];
    if (!title || !description || seen.has(href) || EXCLUDED_PATHS.has(href)) continue;
    seen.add(href);
    entries.push({ href, title: text(title), description: text(description), ref });
  }
  return entries;
}

export function buildLabsFeed({ root = process.cwd(), srcDir = join(root, 'src') } = {}) {
  const indexPath = join(srcDir, 'labs.html');
  const html = readFileSync(indexPath, 'utf8');
  const channelTitle = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? 'Technical Labs');
  const channelDescription = text(html.match(/<main\b[\s\S]*?<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '');

  const items = parseLabEntries(html).map(entry => ({
    ...entry,
    date: lastModified(join(srcDir, `${entry.href.replace(/^\//, '')}.html`)),
  })).sort((a, b) => b.date - a.date);

  const buildDate = items[0]?.date ?? lastModified(indexPath);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(channelTitle)} | Ian R. McKenzie</title>`,
    `    <link>${SITE_URL}/labs</link>`,
    `    <description>${escapeXml(channelDescription)}</description>`,
    '    <language>en</language>',
    `    <lastBuildDate>${buildDate.toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${SITE_URL}/labs.rss" rel="self" type="application/rss+xml" />`,
    ...items.flatMap(({ href, title, description, date }) => [
      '    <item>',
      `      <title>${escapeXml(title)}</title>`,
      `      <link>${SITE_URL}${href}</link>`,
      `      <guid isPermaLink="true">${SITE_URL}${href}</guid>`,
      `      <pubDate>${date.toUTCString()}</pubDate>`,
      `      <description>${escapeXml(description)}</description>`,
      '    </item>',
    ]),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return { xml, count: items.length };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const { xml, count } = buildLabsFeed();
  writeFileSync(join(process.cwd(), 'docs', 'labs.rss'), xml);
  writeFileSync(join(process.cwd(), 'docs', 'labs.xml'), xml);
  console.log(`Generated docs/labs.rss and docs/labs.xml with ${count} items`);
}
