const FOOTER_CONFIG = {
  'index':        { tagline: 'Integrity • Stability • Performance', byline: '© 2026 Ian R. McKenzie | All Rights Reserved' },
  '':             { tagline: 'Integrity • Stability • Performance', byline: '© 2026 Ian R. McKenzie | All Rights Reserved' },
  'case-studies': { tagline: 'Integrity • Stability • Performance', byline: '© 2026 Ian R. McKenzie | Specialized Solutions Architecture' },
  'case-study':   { tagline: 'End_of_Document', byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'jane-sites':   { tagline: 'End_of_Document', byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'failureunit':  { tagline: 'End_of_Document', byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'consulting':   { tagline: 'Stability • Performance • Revenue', byline: '© 2026 Ian R. McKenzie | Specialized Technical Solutions Architecture' },
  'labs':         { tagline: 'Rigor • Research • Precision', byline: '© 2026 Ian R. McKenzie | Systems Research &amp; Development' },
  'spiral':       { tagline: 'End_of_Lab_Write-Up', byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
  'voxel':        { tagline: 'End_of_Lab_Write-Up', byline: 'Ian R. McKenzie | Senior Solutions Architect | Canada &amp; USA Operations' },
};

const DEFAULT = FOOTER_CONFIG[''];

// Themed accent per site section (logo files + availability link colors); every
// other page falls back to the flair logo and its blue-to-green gradient.
const SECTION_ACCENTS = {
  'case-studies': { name: 'blue', logo: 'case_studies', text: 'text-blue-800 dark:text-blue-200 hover:text-blue-950 dark:hover:text-white', dot: 'bg-blue-800 dark:bg-blue-200' },
  'consulting':   { name: 'green', logo: 'client_work', text: 'text-green-800 dark:text-green-300 hover:text-green-950 dark:hover:text-white', dot: 'bg-green-800 dark:bg-green-300' },
  'labs':         { name: 'purple', logo: 'labs', text: 'text-purple-700 dark:text-purple-200 hover:text-purple-950 dark:hover:text-white', dot: 'bg-purple-700 dark:bg-purple-200' },
  'off-the-clock': {
    name: 'off-clock',
    logo: 'off_clock',
    text: 'bg-gradient-to-r from-blue-600 via-green-600 to-purple-600 dark:from-blue-400 dark:via-green-400 dark:to-purple-400 bg-clip-text text-transparent hover:opacity-80',
    dot: 'bg-gradient-to-r from-blue-600 via-green-600 to-purple-600 dark:from-blue-400 dark:via-green-400 dark:to-purple-400',
  },
};
SECTION_ACCENTS['game-labs'] = SECTION_ACCENTS['labs'];

const FALLBACK_ACCENT = {
  name: 'blue-green',
  logo: null,
  text: 'bg-gradient-to-r from-blue-600 to-green-600 dark:from-blue-400 dark:to-green-400 bg-clip-text text-transparent hover:opacity-80',
  dot: 'bg-gradient-to-r from-blue-600 to-green-600 dark:from-blue-400 dark:to-green-400',
};

function footerAccent(filename) {
  const segments = window.location.pathname.split('/').filter(Boolean);
  const segment = segments[0] === 'html' ? segments[1] : segments[0];
  const metaSection = document.querySelector('meta[name="bc-section"]')?.content;
  const section = metaSection || (segment || filename).replace(/\.html$/, '');
  return SECTION_ACCENTS[section] ?? FALLBACK_ACCENT;
}

function footerLogo(logo) {
  const size = 'class="h-10 w-auto" width="133" height="150" decoding="async"';
  const link = content => `<a data-footer-logo href="/" aria-label="Ian R. McKenzie, home" class="inline-block focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-4">${content}</a>`;

  if (!logo) return link(`<img src="/logos/flair.svg" alt="" ${size}>`);
  if (logo === 'off_clock') {
    return link(`<span aria-hidden="true" class="block h-10 w-[2.22rem] bg-gradient-to-br from-blue-500 via-green-500 to-purple-500" style="mask: url('/logos/black_on_light.svg') center / contain no-repeat; -webkit-mask: url('/logos/black_on_light.svg') center / contain no-repeat;"></span>`);
  }
  return link(
    `<img src="/logos/${logo}_light.svg" alt="" ${size.replace('class="', 'class="dark:hidden ')}>` +
    `<img src="/logos/${logo}_dark.svg" alt="" ${size.replace('class="', 'class="hidden dark:block ')}>`
  );
}

export function mountFooter() {
  if (document.getElementById('site-footer')) return;

  const filename = window.location.pathname.split('/').pop().replace(/\.html$/, '') || '';
  const config = FOOTER_CONFIG[filename] ?? DEFAULT;
  const accent = footerAccent(filename);
  const footer = document.createElement('footer');
  footer.id = 'site-footer';
  footer.className = 'site-footer bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800/80 selection:bg-purple-200 dark:selection:bg-purple-500/30 selection:text-slate-900 dark:selection:text-white font-sans';
  footer.innerHTML = `
    <div class="max-w-6xl mx-auto px-6 py-16">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-12 pb-14 border-b border-slate-200 dark:border-slate-800/80">
        <div class="md:col-span-5 space-y-4">
          <div data-footer-accent="${accent.name}">${footerLogo(accent.logo)}</div>
          <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">Building fast web applications, scalable architecture, and search-driven growth strategies by day. Exploring game design, illustration, and live comedy after hours.</p>
          <div class="pt-2"><a data-footer-cta data-footer-accent="${accent.name}" href="https://calendar.app.google/a5fbXY4mx42AB6uT6" target="_blank" rel="noopener noreferrer" class="inline-flex hover:underline items-center gap-2 text-xs font-medium ${accent.text} transition-colors"><span class="h-1.5 w-1.5 rounded-full ${accent.dot} animate-pulse"></span>Available for builds &amp; audits</a></div>
        </div>
        <div class="md:col-span-2 space-y-3">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400"></span>My Services</h2>
          <ul class="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li><a href="/consulting" class="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors">Web &amp; App Dev</a></li>
            <li><a href="/consulting" class="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors">SEO &amp; GEO</a></li>
            <li><a href="/consulting" class="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors">Technical Audits</a></li>
          </ul>
        </div>
        <div class="md:col-span-2 space-y-3">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-sky-600 dark:bg-sky-400"></span>My Work</h2>
          <ul class="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li><a href="/case-studies" class="hover:text-sky-700 dark:hover:text-sky-400 transition-colors">Case Studies</a></li>
            <li><a href="https://github.com/ianrandmckenzie" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 hover:text-sky-700 dark:hover:text-sky-400 transition-colors" aria-label="Open Source (opens in a new tab)">Open Source <span aria-hidden="true">↗</span></a></li>
          </ul>
        </div>
        <div class="md:col-span-3 space-y-3">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-purple-600 dark:bg-purple-400"></span>My Experiments</h2>
          <ul class="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li><a href="/labs" class="hover:text-purple-700 dark:hover:text-purple-400 transition-colors inline-flex items-center gap-1.5">Project Dev Logs <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-500/10 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-500/20">Active</span></a></li>
            <li><a href="/labs/tools" class="hover:text-purple-700 dark:hover:text-purple-400 transition-colors">Technical Prototypes</a></li>
          </ul>
        </div>
        <div class="col-span-1 md:col-span-12">
          <p class="mt-4 text-center text-[10px] font-mono tracking-[0.3em] uppercase text-slate-700 dark:text-slate-400">${config.tagline}</p>
        </div>
      </div>
      <div class="pt-10 pb-8">
        <div class="relative rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 p-6 overflow-hidden">
          <div class="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-400 opacity-75"></div>
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div class="space-y-1"><div class="flex items-center gap-2.5">
              <a href="/off-the-clock" class="text-xs font-semibold uppercase tracking-widest bg-gradient-to-r from-emerald-600 via-sky-600 to-purple-600 dark:from-emerald-300 dark:via-sky-300 dark:to-purple-300 bg-clip-text text-transparent">Off the Clock</a>
              <span class="text-slate-400 dark:text-slate-700">•</span><span class="text-xs text-slate-800 dark:text-slate-300">Casual commercial works &amp; side quests</span>
            </div>
            <p class="text-xs text-slate-800 dark:text-slate-200 max-w-xl">Outside of client builds and game systems, I illustrate in ink, sculpt 3D voxel assets, and stand-up comedy.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5 text-xs">
            <a href="/illustrations" class="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-all">Ink Illustrations</a>
            <a href="/2d" class="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-all">2D Vectors</a>
            <a href="/3d" class="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-all">3D Assets</a>
            <a href="/comedy" class="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-all">Stand-Up Comedy</a>
          </div>
        </div>
      </div>
      <div class="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-700 dark:text-slate-300">
        <p>${config.byline}</p>
        <div class="flex items-center gap-6">
          <a href="https://github.com/ianrandmckenzie" target="_blank" rel="noopener noreferrer" class="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">GitHub</a>
          <a href="/privacy-policy" class="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">Privacy</a>
          <a href="/security-policy" class="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">Security</a>
          <a href="/resume" class="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">Resume</a>
          <a href="mailto:admin@ianrandmckenzie.com" class="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">Contact</a>
        </div>
      </div>
    </div>
  `;

  const main = document.querySelector('main');
  if (main) main.style.flexGrow = '1';
  document.body.appendChild(footer);
}
