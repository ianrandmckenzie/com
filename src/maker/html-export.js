import styleGuide from './style-guide.json';
import { LIST_TYPES, MEDIA_TYPES, findFeed } from './model.js';
import { elementClasses, renderRuns } from './rich-text.js';
import { normalizeSlug, pageTitle, plainText } from './export.js';
import { safeMediaSource } from './safety.js';

const THEME_SCRIPT = "(function(){var p=localStorage.getItem('theme-preference');var d=document.documentElement;if(p==='light'){d.classList.remove('dark');}else if(p==='dark'){d.classList.add('dark');}else{if(!window.matchMedia('(prefers-color-scheme: light)').matches){d.classList.add('dark');}}})();";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function staticMedia(element) {
  const config = styleGuide.elements[element.type];
  const source = safeMediaSource(element.src);
  if (!source) return null;
  const figure = make(config.tag, config.figureClasses);
  const media = make(config.mediaTag, config.mediaClasses);
  media.setAttribute('src', source);
  if (element.type === 'image') {
    media.setAttribute('alt', element.alt ?? '');
    media.setAttribute('loading', 'lazy');
    media.setAttribute('decoding', 'async');
  } else {
    media.setAttribute('controls', '');
    media.setAttribute('preload', 'metadata');
    if (element.type === 'video') media.setAttribute('playsinline', '');
  }
  const wrapper = make('div', 'mb-2');
  wrapper.append(media);
  figure.append(wrapper);
  if (element.caption?.trim()) figure.append(make('figcaption', config.captionClasses, element.caption));
  return figure;
}

function staticElement(element) {
  if (MEDIA_TYPES.has(element.type)) return staticMedia(element);
  if (LIST_TYPES.has(element.type)) {
    const list = make(element.type, elementClasses(element));
    element.itemRuns.forEach(runs => {
      const item = document.createElement('li');
      renderRuns(item, runs);
      list.append(item);
    });
    return list;
  }
  if (!plainText(element.runs).trim()) return null;
  const node = make(styleGuide.elements[element.type].tag, elementClasses(element));
  renderRuns(node, element.runs);
  return node;
}

function staticSection(section) {
  const layout = styleGuide.layouts[section.type];
  const outer = make('section', `w-full py-6 ${styleGuide.backgrounds[section.background]?.classes ?? ''}`.trim());
  const wrapper = make('div', `${layout.wrapper} mx-auto`);
  const grid = make('div', section.type === 'bento'
    ? layout.gridByCount[String(section.boxes.length)]
    : layout.gridByColumns[String(section.columns)]);

  section.boxes.forEach((box, index) => {
    const spans = section.type === 'bento' ? ` ${layout.spans[String(section.boxes.length)][index]}` : '';
    const cell = make('div', `${layout.box}${spans}`);
    box.elements.forEach(element => {
      const node = staticElement(element);
      if (!node) return;
      const wrap = make('div', 'min-w-0');
      wrap.append(node);
      cell.append(wrap);
    });
    grid.append(cell);
  });
  wrapper.append(grid);
  outer.append(wrapper);
  return outer;
}

function staticPostHeader(meta, feed) {
  const guide = styleGuide.postPage;
  const header = make('header', guide.header);
  const details = make('div', guide.meta);
  ['date', 'category'].forEach(field => {
    if (!meta[field]) return;
    const item = make('div', guide.metaItem);
    item.append(make('span', guide.metaLabel, guide.fields[field].label), make('span', '', meta[field]));
    details.append(item);
  });
  header.append(make('div', guide.badge, feed.label), make('h1', guide.title, meta.title));
  if (meta.summary) header.append(make('p', guide.summary, meta.summary));
  if (details.children.length) header.append(details);
  return header;
}

export function buildPageHtml(sections, { feed = null, meta = null } = {}) {
  const feedConfig = findFeed(feed);
  const title = pageTitle(sections, meta);
  const main = make('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  if (feedConfig && meta) main.append(staticPostHeader(meta, feedConfig));
  const body = make('div', feedConfig ? styleGuide.postPage.body : 'py-0');
  sections.forEach(section => body.append(staticSection(section)));
  main.append(body);

  // Selection state and formatting data are editor-only.
  main.querySelectorAll('[data-fmt]').forEach(node => node.removeAttribute('data-fmt'));
  const description = meta?.summary?.trim() || '';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
${description ? `    <meta name="description" content="${escapeHtml(description)}">\n` : ''}    <title>${escapeHtml(title)} | Ian R. McKenzie</title>
    <meta name="bc-label" content="${escapeHtml(title)}">
    <script>
      ${THEME_SCRIPT}
    </script>
    <link href="/style.css" rel="stylesheet" />
</head>
<body class="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 font-sans leading-relaxed">
    ${main.outerHTML}

    <script type="module" src="/main.js"></script>
</body>
</html>
`;
  return { html, filename: `${normalizeSlug(title === 'Untitled page' ? 'New page' : title)}.html`, directory: feedConfig?.path ?? '' };
}

export function downloadPageHtml(sections, options) {
  const { html, filename } = buildPageHtml(sections, options);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
