import styleGuide from './style-guide.json';
import { LIST_TYPES, MEDIA_TYPES, createBox, createPostMeta, findFeed } from './model.js';
import { TEXT_TYPES, makeRun, mergeRuns, normalizeFmt, safeHref } from './rich-text.js';
import { safeMediaSource } from './safety.js';
import { pageTitle } from './export.js';

const SUPPORTED_SCHEMA = 1;
const MAX_FILE_CHARS = 2_000_000;
const MAX_SECTIONS = 100;
const LIMITS = { title: 200, summary: 500, category: 80, caption: 500, alt: 300, src: 2000, text: 20000 };

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clean = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function cleanRuns(value, fallbackText, warn) {
  const source = Array.isArray(value) ? value : (typeof fallbackText === 'string' ? [{ text: fallbackText }] : []);
  const runs = source.filter(isObject).map(run => {
    let href = '';
    if (run.href) {
      href = typeof run.href === 'string' ? safeHref(run.href) : '';
      if (!href) warn('Removed a link with an unsafe or invalid address.');
    }
    return makeRun(clean(run.text, LIMITS.text), isObject(run.fmt) ? run.fmt : undefined, href);
  });
  return mergeRuns(runs);
}

function cleanElement(raw, context) {
  const { warn, usedH1 } = context;
  if (!isObject(raw) || !Object.hasOwn(styleGuide.elements, raw.type)) {
    warn(`Skipped an element with an unknown type${typeof raw?.type === 'string' ? ` ("${raw.type.slice(0, 30)}")` : ''}.`);
    return null;
  }
  let { type } = raw;
  const element = { id: crypto.randomUUID(), type };

  if (MEDIA_TYPES.has(type)) {
    const src = clean(raw.src, LIMITS.src);
    element.src = safeMediaSource(src);
    if (src && !element.src) warn(`Cleared an unsafe ${type} source; only http(s) or site-relative paths are allowed.`);
    element.alt = clean(raw.alt, LIMITS.alt);
    element.caption = clean(raw.caption, LIMITS.caption);
    return element;
  }

  if (LIST_TYPES.has(type)) {
    const items = Array.isArray(raw.itemRuns) ? raw.itemRuns : (Array.isArray(raw.items) ? raw.items : []);
    element.itemRuns = items
      .map(item => (Array.isArray(item) ? cleanRuns(item, undefined, warn) : cleanRuns(undefined, item, warn)))
      .filter(runs => runs.length);
    if (!element.itemRuns.length) return null;
  } else {
    if (type === 'h1' && (context.hasPostTitle || usedH1.value)) {
      type = 'h2';
      element.type = 'h2';
      warn(context.hasPostTitle
        ? 'Changed an h1 to an h2 because the post title is already the page h1.'
        : 'Changed an extra h1 to an h2; only one h1 is allowed per page.');
    }
    if (type === 'h1') usedH1.value = true;
    element.runs = cleanRuns(raw.runs, raw.text, warn);
    if (!element.runs.length) return null;
  }

  const format = TEXT_TYPES.has(type) ? normalizeFmt(isObject(raw.format) ? raw.format : {}) : undefined;
  if (format) element.format = format;
  return element;
}

function cleanSection(raw, context) {
  const { warn } = context;
  if (!isObject(raw) || !Object.hasOwn(styleGuide.layouts, raw.type)) {
    warn('Skipped a section with an unknown layout.');
    return null;
  }
  const rawBoxes = (Array.isArray(raw.boxes) ? raw.boxes : []).filter(isObject);
  const boxes = rawBoxes.map(rawBox => {
    const box = createBox();
    box.elements = (Array.isArray(rawBox.elements) ? rawBox.elements : [])
      .map(item => cleanElement(item, context))
      .filter(Boolean);
    return box;
  });

  const section = { id: crypto.randomUUID(), type: raw.type, columns: 3, background: 'none', boxes };
  if (Object.hasOwn(styleGuide.backgrounds, raw.background)) {
    section.background = raw.background;
  } else if (raw.background !== undefined) {
    warn('Reset an unknown section background to none.');
  }

  if (raw.type === 'bento') {
    const target = clamp(boxes.length, 3, 7);
    if (boxes.length > target) {
      const extra = boxes.splice(target);
      boxes[target - 1].elements.push(...extra.flatMap(box => box.elements));
      warn('A bento section had more than 7 boxes; extra content was merged into the last box.');
    }
    while (boxes.length < target) boxes.push(createBox());
    section.columns = boxes.length;
  } else {
    const columns = Number.isInteger(raw.columns) && raw.columns >= 1 && raw.columns <= 12 ? raw.columns : null;
    if (columns === null) warn('Reset an invalid grid column count to 3.');
    section.columns = columns ?? 3;
    if (!boxes.length) boxes.push(createBox());
  }
  return section;
}

function cleanMeta(page, warn) {
  const post = isObject(page.post) ? page.post : {};
  const meta = createPostMeta();
  meta.title = clean(post.title ?? page.title, LIMITS.title).trim();
  meta.summary = clean(post.summary, LIMITS.summary).trim();
  meta.category = clean(post.category, LIMITS.category).trim();
  if (typeof post.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(post.date)) {
    meta.date = post.date;
  } else if (post.date !== undefined) {
    warn('Replaced an invalid published date with today.');
  }
  return meta;
}

// Returns a sanitized draft from exported JSON. Problems are repaired and reported as warnings; only unreadable files fail.
export function parsePageJson(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE_CHARS) {
    return { ok: false, error: 'That file is too large to import.' };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isObject(data) || !isObject(data.page) || !Array.isArray(data.page.sections)) {
    return { ok: false, error: 'That JSON is not a page or post export from the maker.' };
  }
  if (typeof data.schemaVersion === 'number' && data.schemaVersion > SUPPORTED_SCHEMA) {
    return { ok: false, error: 'That file was exported by a newer version of the maker and cannot be imported.' };
  }

  const warnings = new Set();
  const warn = message => warnings.add(message);
  const { page } = data;
  if (typeof data.schemaVersion !== 'number') warn('No schema version found; assumed version 1.');

  const requestedFeed = isObject(page.feed) ? page.feed.id : undefined;
  const feed = findFeed(requestedFeed);
  if (requestedFeed && !feed) warn(`Unknown feed "${String(requestedFeed).slice(0, 40)}"; imported as a regular page.`);
  const meta = feed ? cleanMeta(page, warn) : null;

  if (page.sections.length > MAX_SECTIONS) warn(`Only the first ${MAX_SECTIONS} sections were imported.`);
  const context = { warn, usedH1: { value: false }, hasPostTitle: Boolean(feed) };
  const sections = page.sections.slice(0, MAX_SECTIONS).map(item => cleanSection(item, context)).filter(Boolean);

  return {
    ok: true,
    sections,
    feed: feed?.id ?? null,
    meta,
    draftId: typeof page.draftId === 'string' ? page.draftId : null,
    title: pageTitle(sections, meta),
    warnings: [...warnings],
  };
}
