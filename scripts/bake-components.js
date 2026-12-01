#!/usr/bin/env node
/**
 * bake-components.js
 * Post-build script: injects static nav + footer HTML into every built HTML
 * file under docs/ so the browser never has to wait for JS to paint them
 * (eliminates nav/footer CLS).
 *
 * Interactivity (theme toggle, mobile menu) is still wired up by the existing
 * JS components, which now detect the pre-rendered elements and skip creation.
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, relative, dirname } from 'path';
import { fileURLToPath } from 'url';
import pkg from 'glob';
const { sync: globSync } = pkg;

const __dirname = dirname(fileURLToPath(import.meta.url));
const docsDir   = resolve(__dirname, '..', 'docs');

// ---------------------------------------------------------------------------
// SVG icons (kept in sync with src/components/nav.js)
// ---------------------------------------------------------------------------
const ICON_SYSTEM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" class="w-5 h-5" aria-hidden="true">
    <path class="fa-dt-secondary" d="M112 320C112 216.3 187.9 130.3 287.2 114.6C247.9 158.5 224 216.4 224 280C224 389.2 294.6 481.9 392.6 515C370 523.4 345.6 528 320 528C205.1 528 112 434.9 112 320z"/>
    <path class="fa-dt-primary" d="M347.5 65.5C374.3 68.4 400 75.4 423.7 85.9C399.9 91.8 377.8 102 358.2 115.5C306.1 151.6 272 211.8 272 280C272 384.4 351.9 470 453.9 479.2C459.9 479.7 465.9 480 472 480C490.5 480 508.4 477.5 525.4 472.8C510.3 493.1 492.3 511 472 526C471.1 526.7 470.2 527.3 469.3 528C427.3 558.2 375.7 576 320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64C329.3 64 338.5 64.5 347.5 65.5zM112 320C112 434.9 205.1 528 320 528C345.5 528 370 523.4 392.6 515C294.6 481.9 224 389.2 224 280C224 216.4 247.9 158.4 287.2 114.6C187.9 130.3 112 216.3 112 320zM435.2 300.8L352 272L435.2 243.2L464 160L492.8 243.2L576 272L492.8 300.8L464 384L435.2 300.8z"/>
  </svg>`;

// ---------------------------------------------------------------------------
// Nav HTML builder
// ---------------------------------------------------------------------------
function buildNavHtml(rel, htmlContent) {
  const pathSegments = rel.split(/[/\\]/).filter(Boolean);
  const sectionSegment = pathSegments[0] === 'html' ? pathSegments[1] : pathSegments[0];
  const filename = pathSegments.at(-1) ?? '';
  const metadataSection = htmlContent.match(/<meta\s+name="bc-section"\s+content="([^"]+)"/);
  const section = metadataSection?.[1] || (sectionSegment || filename).replace(/\.html$/, '');
  const isProofActive    = section === 'case-studies';
  const isAdvisoryActive = section === 'consulting';
  const isLabsActive     = section === 'labs' || section === 'game-labs';
  const isArticlesActive = section === 'articles';
  const isHomePage       = filename === 'index.html' || filename === '';

  const accentClass = isHomePage
    ? 'bg-gradient-to-r from-blue-500 to-green-500 bg-clip-text text-transparent'
    : isProofActive
      ? 'text-blue-600 dark:text-blue-400'
      : isAdvisoryActive
        ? 'text-green-600 dark:text-green-400'
        : isLabsActive
          ? 'text-purple-600 dark:text-purple-400'
          : isArticlesActive
            ? 'text-slate-600 dark:text-slate-400'
            : 'text-blue-500';
  const logoClass = isHomePage ? 'text-slate-900 dark:text-white' : accentClass;
  const logoPrefixClass = isHomePage ? '' : 'text-slate-900 dark:text-white';

  const proofDesktop    = isProofActive
    ? 'text-blue-600 dark:text-blue-400 border-b border-blue-600 dark:border-blue-400 pb-0.5 uppercase'
    : 'text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors uppercase';
  const advisoryDesktop = isAdvisoryActive
    ? 'text-green-600 dark:text-green-400 border-b border-green-600 dark:border-green-400 pb-0.5 uppercase'
    : 'text-slate-600 dark:text-slate-400 hover:text-green-600 dark:hover:text-green-400 transition-colors uppercase';
  const labsDesktop     = isLabsActive
    ? 'text-purple-600 dark:text-purple-400 border-b border-purple-600 dark:border-purple-400 pb-0.5 uppercase'
    : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors uppercase';
  const articlesDesktop = isArticlesActive
    ? 'text-slate-900 dark:text-white border-b border-slate-900 dark:border-white pb-0.5 uppercase'
    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors uppercase';

  const proofMobile    = isProofActive    ? 'text-blue-600 dark:text-blue-400 uppercase'    : 'text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors uppercase';
  const advisoryMobile = isAdvisoryActive ? 'text-green-600 dark:text-green-400 uppercase'  : 'text-slate-600 dark:text-slate-400 hover:text-green-600 dark:hover:text-green-400 transition-colors uppercase';
  const labsMobile     = isLabsActive     ? 'text-purple-600 dark:text-purple-400 uppercase' : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 transition-colors uppercase';
  const articlesMobile = isArticlesActive ? 'text-slate-900 dark:text-white uppercase'       : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors uppercase';

  return `<header id="site-header" class="fixed top-0 left-0 right-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
    <div class="max-w-5xl mx-auto px-6 py-4 flex justify-between items-center">
      <a href="/"
         class="site-logo-wordmark font-sans font-black text-lg tracking-tighter uppercase ${logoClass} hover:opacity-75 transition-opacity">
        <span class="${logoPrefixClass}">Ian R.</span> <span class="site-logo-gradient">McKenzie</span>
      </a>

      <div class="flex items-center gap-3">
        <nav aria-label="Primary" class="hidden md:flex items-center gap-8 text-xs font-bold tracking-widest">
          <a href="/case-studies" class="${proofDesktop}"${isProofActive    ? '' : ' data-title="Case studies &amp; outcomes"'}>The_Proof</a>
          <a href="/consulting"   class="${advisoryDesktop}"${isAdvisoryActive ? '' : ' data-title="Advisory &amp; strategy"'}>Advisory</a>
          <a href="/labs"         class="${labsDesktop}"${isLabsActive     ? '' : ' data-title="Experiments &amp; builds"'}>Labs</a>
          <!--<a href="/articles"     class="${articlesDesktop}"${isArticlesActive ? '' : ' data-title="Whitepapers &amp; analyses"'}>Articles</a>-->
        </nav>

        <button id="theme-toggle"
                aria-label="Switch theme"
                data-title="Theme"
                class="p-2 rounded text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
          ${ICON_SYSTEM}
        </button>

        <button id="nav-toggle"
                aria-label="Open menu"
                aria-expanded="false"
                aria-controls="nav-mobile-menu"
                class="md:hidden p-2 -mr-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
          <svg class="nav-icon-open w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
          </svg>
          <svg class="nav-icon-close hidden w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      </div>
    </div>

    <div id="nav-mobile-menu"
         class="hidden md:hidden border-t border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95">
      <nav aria-label="Mobile" class="max-w-5xl mx-auto px-6 py-5 flex flex-col gap-5 text-xs font-bold tracking-widest">
        <a href="/case-studies" class="${proofMobile}">The_Proof</a>
        <a href="/consulting"   class="${advisoryMobile}">Advisory</a>
        <a href="/labs"         class="${labsMobile}">Labs</a>
        <a href="/articles"     class="${articlesMobile}">Articles</a>
      </nav>
    </div>
  </header>`;
}

// ---------------------------------------------------------------------------
// Breadcrumb builder — auto-derives trail from file path + <meta name="bc-label">
// ---------------------------------------------------------------------------
const SECTION_LABELS = {
  'case-studies': 'The_Proof',
  'consulting':   'Advisory',
  'labs':         'Labs',
  'game-labs':    'Game_Labs',
  'articles':     'Articles',
  'comedy':       'Comedy',
};
const SECTION_HREFS = { 'game-labs': '/labs' };

function buildBreadcrumbHtml(rel, htmlContent) {
  // Skip files in legacy html/ subtree
  if (rel.startsWith('html/') || rel.startsWith('html\\')) return '';

  // Current page label from meta tag — if absent, no breadcrumb
  const labelMatch = htmlContent.match(/<meta\s+name="bc-label"\s+content="([^"]+)"/);
  if (!labelMatch) return '';
  const currentLabel = labelMatch[1];
  const sectionMatch = htmlContent.match(/<meta\s+name="bc-section"\s+content="([^"]+)"/);
  const typeMatch = htmlContent.match(/<meta\s+name="bc-type"\s+content="([^"]+)"/);
  const metadataSection = sectionMatch?.[1];
  const contentType = typeMatch?.[1];

  // Build URL path from relative file path (e.g. "case-studies/jane-sites.html" → "/case-studies/jane-sites")
  const urlPath  = '/' + rel.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\\/g, '/');
  const segments = urlPath.replace(/^\//, '').split('/').filter(Boolean);

  const crumbs = [{ label: 'Home', href: '/' }];
  if (metadataSection && !segments.includes(metadataSection)) {
    crumbs.push({ label: SECTION_LABELS[metadataSection] ?? metadataSection, href: SECTION_HREFS[metadataSection] ?? `/${metadataSection}` });
  }
  if (contentType) {
    const typeHref = contentType.toLowerCase() === 'tools' ? '/labs/tools' : (metadataSection ? (SECTION_HREFS[metadataSection] ?? `/${metadataSection}`) : undefined);
    crumbs.push({ label: contentType, href: typeHref });
  }
  for (let i = 0; i < segments.length; i++) {
    const seg    = segments[i];
    const isLast = i === segments.length - 1;
    if (isLast) {
      crumbs.push({ label: currentLabel });
    } else {
      crumbs.push({ label: SECTION_LABELS[seg] ?? seg, href: '/' + segments.slice(0, i + 1).join('/') });
    }
  }

  const items = crumbs.map((crumb, i) => {
    if (i === crumbs.length - 1) {
      return `<li aria-current="page"><span class="text-slate-700 dark:text-slate-300 font-mono text-[10px] uppercase tracking-widest">${crumb.label}</span></li>`;
    }
    return `<li><a href="${crumb.href ?? '#'}" class="text-slate-600 dark:text-slate-50 hover:text-slate-800 dark:hover:text-white font-mono text-[10px] uppercase tracking-widest transition-colors">${crumb.label}</a></li><li aria-hidden="true" class="text-slate-400 dark:text-slate-700 font-mono text-[10px] select-none">/</li>`;
  }).join('');

  return `<nav id="site-breadcrumbs" aria-label="Breadcrumb" class="w-full basis-full bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-slate-700"><div class="max-w-5xl mx-auto px-6 py-2.5"><ol class="flex items-center gap-2 flex-wrap" role="list">${items}</ol></div></nav>`;
}

// ---------------------------------------------------------------------------
// Footer builder (kept in sync with src/components/footer.js)
// ---------------------------------------------------------------------------
const FOOTER_CONFIG = {
  'index':          { tagline: 'Integrity • Stability • Performance',  byline: '© 2026 Ian R. McKenzie | All Rights Reserved' },
  '':               { tagline: 'Integrity • Stability • Performance',  byline: '© 2026 Ian R. McKenzie | All Rights Reserved' },
  'case-studies':   { tagline: 'Integrity • Stability • Performance',  byline: '© 2026 Ian R. McKenzie | Specialized Solutions Architecture' },
  'case-study':     { tagline: 'End_of_Document',                      byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'jane-sites':     { tagline: 'End_of_Document',                      byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'failureunit':    { tagline: 'End_of_Document',                      byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'seo-case-study': { tagline: 'End_of_Document',                      byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'consulting':     { tagline: 'Stability • Performance • Revenue',    byline: '© 2026 Ian R. McKenzie | Specialized Technical Solutions Architecture' },
  'labs':           { tagline: 'Rigor • Research • Precision',         byline: '© 2026 Ian R. McKenzie | Systems Research &amp; Development' },
  'spiral':         { tagline: 'End_of_Lab_Write-Up',                  byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'voxel':          { tagline: 'End_of_Lab_Write-Up',                  byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
};

const FOOTER_DEFAULT = FOOTER_CONFIG[''];

function buildFooterHtml(filename) {
  const slug   = filename.replace(/\.html$/, '');
  const config = FOOTER_CONFIG[slug] ?? FOOTER_DEFAULT;
  return `<footer id="site-footer" class="site-footer bg-slate-950 text-slate-300 border-t border-slate-800/80 selection:bg-purple-500/30 selection:text-white">
  <div class="max-w-6xl mx-auto px-6 py-16">
    <div class="grid grid-cols-1 md:grid-cols-12 gap-12 pb-14 border-b border-slate-800/80">
      <div class="md:col-span-5 space-y-4"><a href="/" class="inline-block text-white font-semibold text-lg tracking-tight">Ian R. McKenzie<span class="text-emerald-400">.</span></a><p class="text-sm text-slate-400 leading-relaxed max-w-sm">Building fast web applications, scalable architecture, and search-driven growth strategies by day. Exploring game design, illustration, and live comedy after hours.</p><div class="pt-2"><a href="https://calendar.app.google/a5fbXY4mx42AB6uT6" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"><span class="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>Available for builds &amp; audits</a></div></div>
      <div class="md:col-span-2 space-y-3"><h3 class="text-xs font-semibold uppercase tracking-wider text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-emerald-400"></span>Services</h3><ul class="space-y-2.5 text-sm text-slate-400"><li><a href="/consulting" class="hover:text-emerald-400 transition-colors">Web &amp; App Dev</a></li><li><a href="/consulting" class="hover:text-emerald-400 transition-colors">UI/UX Systems</a></li><li><a href="/consulting" class="hover:text-emerald-400 transition-colors">SEO &amp; GEO</a></li><li><a href="/consulting" class="hover:text-emerald-400 transition-colors">Technical Audits</a></li></ul></div>
      <div class="md:col-span-2 space-y-3"><h3 class="text-xs font-semibold uppercase tracking-wider text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-sky-400"></span>Work &amp; Notes</h3><ul class="space-y-2.5 text-sm text-slate-400"><li><a href="/case-studies" class="hover:text-sky-400 transition-colors">Case Studies</a></li><li><a href="/articles" class="hover:text-sky-400 transition-colors">Architecture</a></li><li><a href="/articles" class="hover:text-sky-400 transition-colors">Engineering Notes</a></li><li><a href="https://github.com/ianrandmckenzie/com" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:text-sky-400 transition-colors" aria-label="Open Source (opens in a new tab)">Open Source <span aria-hidden="true">↗</span></a></li></ul></div>
      <div class="md:col-span-3 space-y-3"><h3 class="text-xs font-semibold uppercase tracking-wider text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-purple-400"></span>Labs</h3><ul class="space-y-2.5 text-sm text-slate-400"><li><a href="/labs" class="hover:text-purple-400 transition-colors inline-flex items-center gap-1.5">Project Dev Logs <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20">Active</span></a></li><li><a href="/labs/tools" class="hover:text-purple-400 transition-colors">Technical Prototypes</a></li><li><a href="/illustrations" class="hover:text-purple-400 transition-colors">Illustrations</a></li><li><a href="/labs" class="hover:text-purple-400 transition-colors">Shader &amp; Mechanic Proofs</a></li></ul></div>
    </div>
    <div class="pt-10 pb-8"><div class="relative rounded-xl bg-slate-900/60 border border-slate-800/80 p-6 overflow-hidden"><div class="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-400 opacity-75"></div><div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6"><div class="space-y-1"><div class="flex items-center gap-2.5"><span class="text-xs font-semibold uppercase tracking-widest bg-gradient-to-r from-emerald-300 via-sky-300 to-purple-300 bg-clip-text text-transparent">Off the Clock</span><span class="text-slate-700">•</span><span class="text-xs text-slate-500">Casual commercial works &amp; side quests</span></div><p class="text-xs text-slate-400 max-w-xl">Outside of client builds and game systems, I illustrate in ink, sculpt 3D voxel assets, write poetry, and perform stand-up.</p></div><div class="flex flex-wrap items-center gap-2.5 text-xs"><a href="/illustrations" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all">Ink Illustrations</a><a href="/2d" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all">2D Vectors</a><a href="/3d" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all">3D Assets</a><a href="/comedy" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all">Stand-Up Comedy</a><a href="/articles" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all">Poetry &amp; Essays</a></div></div></div></div>
    <div class="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500"><p>${config.byline}</p><div class="flex items-center gap-6"><a href="https://github.com/ianrandmckenzie/com" target="_blank" rel="noopener noreferrer" class="hover:text-slate-300 transition-colors">GitHub</a><a href="/resume" class="hover:text-slate-300 transition-colors">Resume</a><a href="/consulting" class="hover:text-slate-300 transition-colors">Contact</a></div></div>
    <p class="mt-4 text-center text-[10px] font-mono tracking-[0.3em] uppercase text-slate-600">${config.tagline}</p>
  </div>
</footer>`;
}

// ---------------------------------------------------------------------------
// Process a single HTML file
// ---------------------------------------------------------------------------
function processFile(filePath) {
  let html = readFileSync(filePath, 'utf8');

  // Skip if already baked (idempotent)
  if (html.includes('id="site-header"') || html.includes("id='site-header'")) {
    console.log(`  skip (already baked): ${relative(docsDir, filePath)}`);
    return;
  }

  const rel              = relative(docsDir, filePath);            // e.g. "articles/zero-trust-…html"
  const parts            = rel.split(/[/\\]/);
  const filename         = parts[parts.length - 1];               // e.g. "zero-trust-…html"

  const navHtml        = buildNavHtml(rel, html);
  const breadcrumbHtml = buildBreadcrumbHtml(rel, html);
  const footerHtml     = buildFooterHtml(filename);

  // Pre-set body padding-top to nav height (~68px) to prevent CLS before JS initialises
  html = html.replace(/(<body\b)([^>]*)(>)/, (_, open, attrs, close) => {
    if (/\bstyle=/.test(attrs)) {
      return `${open}${attrs.replace(/style="/, 'style="padding-top:68px;')}${close}`;
    }
    return `${open}${attrs} style="padding-top:68px"${close}`;
  });

  // Insert nav (+ breadcrumbs where applicable) right after <body …>
  const afterBody = breadcrumbHtml
    ? `\n${navHtml}\n${breadcrumbHtml}`
    : `\n${navHtml}`;
  html = html.replace(/(<body[^>]*>)/, `$1${afterBody}`);

  // Insert footer right before </body>
  html = html.replace(/<\/body>/, `${footerHtml ? `${footerHtml}\n` : ''}</body>`);

  // Standalone pages live in public/ during development. Point them at the
  // Vite source module there, then use the hashed production bundle in docs/.
  const mainBundle = globSync('assets/main-*.js', { cwd: docsDir })[0];
  if (mainBundle) {
    html = html.replace('/main.js', `/${mainBundle.replace(/\\/g, '/')}`);
    const publicSource = resolve(__dirname, '..', 'public', rel);
    if (existsSync(publicSource) && !html.includes(`/${mainBundle.replace(/\\/g, '/')}`)) {
      html = html.replace('</body>', `<script type="module" src="/${mainBundle.replace(/\\/g, '/')}"></script>\n</body>`);
    }
  }

  writeFileSync(filePath, html, 'utf8');
  console.log(`  baked: ${relative(docsDir, filePath)}`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const files = globSync('**/*.html', { cwd: docsDir, absolute: true });
console.log(`\nBaking nav into ${files.length} HTML file(s) in docs/…`);
files.forEach(processFile);
console.log('Done.\n');
