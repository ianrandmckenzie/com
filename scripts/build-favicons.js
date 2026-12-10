import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = process.cwd();
const SOURCE = join(ROOT, 'public', 'logos', 'flair.svg');
const STAMP = join(ROOT, 'public', 'favicons', 'flair.sha256');

const SIZES = {
  ico: [16, 32, 48],
};

// Outputs relative to public/. Transparent icons use the logo as-is; the
// apple-touch and maskable icons get an opaque white background (iOS fills
// transparency with black) and extra padding so launchers can crop them.
const PNG_OUTPUTS = [
  { file: 'apple-touch-icon.png', size: 180, padding: 0.12, background: '#ffffff' },
  { file: 'favicons/icon-192.png', size: 192, padding: 0.06 },
  { file: 'favicons/icon-512.png', size: 512, padding: 0.06 },
  { file: 'favicons/icon-maskable-512.png', size: 512, padding: 0.2, background: '#ffffff' },
];

const MANIFEST = {
  name: 'Ian R. McKenzie',
  short_name: 'Ian R. McKenzie',
  icons: [
    { src: '/favicons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/favicons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/favicons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  theme_color: '#0f172a',
  background_color: '#ffffff',
  display: 'browser',
};

const OUTPUT_FILES = [
  'favicon.svg',
  'favicon.ico',
  'site.webmanifest',
  ...PNG_OUTPUTS.map(({ file }) => file),
];

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

export function currentFaviconVersion(root = ROOT) {
  const stamp = join(root, 'public', 'favicons', 'flair.sha256');
  return existsSync(stamp) ? readFileSync(stamp, 'utf8').trim().slice(0, 8) : '';
}

// Head metadata shared by every page; injected by the Vite plugin.
export function faviconTags(version = currentFaviconVersion()) {
  const query = version ? `?v=${version}` : '';
  return [
    `<link rel="icon" href="/favicon.ico${query}" sizes="48x48">`,
    `<link rel="icon" href="/favicon.svg${query}" type="image/svg+xml">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png${query}">`,
    `<link rel="manifest" href="/site.webmanifest${query}">`,
    '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="#0f172a" media="(prefers-color-scheme: dark)">',
  ].join('\n    ');
}

// Place the (non-square) logo in a padded square canvas, optionally on a solid background.
function squareSvg(svg, { padding = 0, background } = {}) {
  const [, width, height] = svg.match(/viewBox="\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/) ?? [];
  const w = Number(width);
  const h = Number(height);
  if (!w || !h) throw new Error('Could not read the flair logo viewBox.');
  const inner = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  const side = Math.max(w, h) / (1 - 2 * padding);
  const fill = background ? `<rect width="${side}" height="${side}" fill="${background}"/>` : '';
  return {
    side,
    markup: `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${side} ${side}">${fill}<g transform="translate(${(side - w) / 2} ${(side - h) / 2})">${inner}</g></svg>`,
  };
}

function hasCommand(command) {
  try {
    execFileSync('which', [command], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function rasterize(markup, side, size) {
  const options = { input: markup, maxBuffer: 64 * 1024 * 1024 };
  if (hasCommand('rsvg-convert')) {
    return execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), '-f', 'png'], options);
  }
  const magick = ['magick', 'convert'].find(hasCommand);
  if (magick) {
    const density = Math.ceil((72 * size) / side) * 2;
    return execFileSync(magick, ['-background', 'none', '-density', String(density), 'svg:-', '-resize', `${size}x${size}`, 'png32:-'], options);
  }
  throw new Error('Favicon generation requires rsvg-convert or ImageMagick (magick/convert).');
}

// ICO container with PNG-compressed images (supported by all current browsers).
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + images.length * 16;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

function write(file, data) {
  const destination = join(ROOT, 'public', file);
  mkdirSync(join(destination, '..'), { recursive: true });
  writeFileSync(destination, data);
}

export function buildFavicons({ force = false } = {}) {
  const svg = readFileSync(SOURCE);
  const hash = sha256(svg);
  const missing = OUTPUT_FILES.filter(file => !existsSync(join(ROOT, 'public', file)));
  const previous = existsSync(STAMP) ? readFileSync(STAMP, 'utf8').trim() : '';

  if (!force && missing.length === 0 && previous === hash) {
    return { generated: false, reason: 'up to date' };
  }

  const source = svg.toString('utf8');
  write('favicon.svg', svg);

  const icoImages = SIZES.ico.map(size => {
    const { side, markup } = squareSvg(source, { padding: 0.04 });
    return { size, data: rasterize(markup, side, size) };
  });
  write('favicon.ico', buildIco(icoImages));

  for (const { file, size, padding, background } of PNG_OUTPUTS) {
    const { side, markup } = squareSvg(source, { padding, background });
    write(file, rasterize(markup, side, size));
  }

  write('site.webmanifest', `${JSON.stringify(MANIFEST, null, 2)}\n`);
  write('favicons/flair.sha256', `${hash}\n`);
  return {
    generated: true,
    reason: force ? 'forced' : missing.length ? `missing: ${missing.join(', ')}` : 'flair logo changed',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const { generated, reason } = buildFavicons({ force: process.argv.includes('--force') });
  console.log(generated ? `Generated favicons (${reason})` : `Favicons ${reason}; skipped`);
}
