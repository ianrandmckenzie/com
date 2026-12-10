import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

export function decodeEntities(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/gi, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)));
}

function inlineMarkdown(html) {
  return decodeEntities(html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
      const label = text.replace(/<[^>]+>/g, '').trim();
      return label ? `[${label}](${href})` : href;
    })
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(code)\b[^>]*>([\s\S]*?)<\/\1>/gi, '`$2`')
    .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function htmlToMarkdown(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descriptionMatch = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1].trim()) : '';
  const description = descriptionMatch ? decodeEntities(descriptionMatch[1].trim()) : '';
  let main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;

  main = main
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, '')
    .replace(/<(header|footer)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<(img|picture)\b[^>]*>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) => `${'#'.repeat(Number(level))} ${inlineMarkdown(text)}\n\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, text) => `- ${inlineMarkdown(text)}\n`)
    .replace(/<(ul|ol)\b[^>]*>/gi, '\n')
    .replace(/<\/(?:ul|ol)>/gi, '\n')
    .replace(/<(p|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, text) => `${inlineMarkdown(text)}\n\n`)
    .replace(/<(section|article|div|figure)\b[^>]*>/gi, '\n')
    .replace(/<\/(?:section|article|div|figure)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/^\s+|\s+$/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');

  main = decodeEntities(main).trim();

  return [
    title ? `# ${title}` : '',
    description ? `\n> ${description}\n` : '',
    main,
  ].filter(Boolean).join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function findHtmlFiles(directory) {
  const files = [];
  if (!existsSync(directory)) return files;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...findHtmlFiles(absolute));
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(absolute);
  }
  return files;
}

const SITE_URL = 'https://www.ianrandmckenzie.com';
// Duplicated or embedded-app HTML that is not a canonical site page.
const NON_PAGE_PATTERN = /^(?:html|cc_simulator|roadmap|voxel_json)\/|\/index\.html$/;

export function collectSitePages(inputDir) {
  const input = resolve(inputDir);
  return findHtmlFiles(input)
    .map(htmlPath => {
      const file = relative(input, htmlPath).split('\\').join('/');
      const html = readFileSync(htmlPath, 'utf8');
      const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
      const description = decodeEntities(html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1] ?? '').trim();
      const route = file === 'index.html' ? '' : file.replace(/\.html$/, '');
      return { file, route, title, description };
    })
    .filter(({ file }) => file === 'index.html' || !NON_PAGE_PATTERN.test(file))
    .sort((a, b) => a.route.localeCompare(b.route));
}

export function renderLlmsTxt(pages) {
  return [
    '# Ian R. McKenzie',
    '',
    '> Portfolio of Ian R. McKenzie: web and app development, SEO, technical research labs, illustration, and stand-up comedy. Each page below has a parallel Markdown version; prefer those over the HTML pages.',
    '',
    '## Pages',
    '',
    ...pages.map(({ route, title, description }) => {
      const url = `${SITE_URL}/${route || 'index'}.md`;
      return `- [${title || route || 'Home'}](${url})${description ? `: ${description}` : ''}`;
    }),
    '',
    '## Feeds',
    '',
    `- [Technical Labs RSS](${SITE_URL}/labs.xml)`,
    '',
  ].join('\n');
}

export function renderSitemap(pages) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(({ route }) => `  <url><loc>${SITE_URL}/${route}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
}

export function buildMarkdown({ inputDir, outputDir = inputDir } = {}) {
  const input = resolve(inputDir ?? join(process.cwd(), 'docs'));
  const output = resolve(outputDir);
  const pages = [];

  for (const htmlPath of findHtmlFiles(input)) {
    const relativePath = relative(input, htmlPath).split('\\').join('/');
    const markdownPath = relativePath.replace(/\.html$/, '.md');
    const destination = join(output, markdownPath);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, htmlToMarkdown(readFileSync(htmlPath, 'utf8')));
    pages.push(markdownPath);
  }

  const sitePages = collectSitePages(input);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'llms.txt'), renderLlmsTxt(sitePages));
  writeFileSync(join(output, 'sitemap.xml'), renderSitemap(sitePages));

  return pages;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const pages = buildMarkdown({ inputDir: join(process.cwd(), 'docs') });
  console.log(`Generated ${pages.length} Markdown pages and docs/llms.txt`);
}
