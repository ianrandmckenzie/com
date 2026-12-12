import styleGuide from './style-guide.json';
import { LIST_TYPES, MEDIA_TYPES, createBox, state } from './model.js';
import { elementClasses, readRuns, renderRuns } from './rich-text.js';

function makeEditableText(element, tagName) {
  const node = document.createElement(tagName);
  node.className = elementClasses(element);
  node.contentEditable = state.previewMode ? 'false' : 'true';
  node.dataset.rich = '';
  node.dataset.richIndex = '0';
  node.setAttribute('aria-label', `Edit ${styleGuide.elements[element.type].label.toLowerCase()}`);
  renderRuns(node, element.runs);
  node.addEventListener('input', () => {
    element.runs = readRuns(node);
  });
  return node;
}

function makeList(element) {
  const list = document.createElement(element.type);
  list.className = elementClasses(element);
  element.itemRuns.forEach((runs, index) => {
    const item = document.createElement('li');
    item.contentEditable = state.previewMode ? 'false' : 'true';
    item.dataset.rich = '';
    item.dataset.richIndex = String(index);
    item.setAttribute('aria-label', `Edit list item ${index + 1}`);
    renderRuns(item, runs);
    item.addEventListener('input', () => {
      element.itemRuns[index] = readRuns(item);
    });
    list.append(item);
  });
  return list;
}

function safeMediaSource(source) {
  if (!source.trim()) return '';
  try {
    const parsed = new URL(source, window.location.origin);
    return ['http:', 'https:'].includes(parsed.protocol) ? source : '';
  } catch {
    return '';
  }
}

function makeMediaNode(element) {
  const config = styleGuide.elements[element.type];
  const source = safeMediaSource(element.src);
  if (!source) {
    const placeholder = document.createElement('div');
    placeholder.className = 'maker-control flex min-h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 text-center text-xs font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400';
    placeholder.textContent = element.src ? 'Use an http(s) URL or a site-relative path' : `Add a ${config.label.toLowerCase()} source`;
    if (state.previewMode) placeholder.classList.add('hidden');
    return placeholder;
  }

  const media = document.createElement(config.mediaTag);
  media.className = config.mediaClasses;
  media.src = source;
  if (element.type === 'image') {
    media.alt = element.alt;
    media.loading = 'lazy';
    media.decoding = 'async';
  } else {
    media.controls = true;
    media.preload = 'metadata';
    if (element.type === 'video') media.playsInline = true;
  }
  return media;
}

function makeMediaElement(element) {
  const config = styleGuide.elements[element.type];
  const figure = document.createElement(config.tag);
  figure.className = config.figureClasses;

  const controls = document.createElement('div');
  controls.className = 'maker-control mb-2 flex flex-wrap gap-2';
  const sourceInput = document.createElement('input');
  sourceInput.type = 'text';
  sourceInput.value = element.src;
  sourceInput.placeholder = 'Media URL';
  sourceInput.className = 'min-w-0 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
  sourceInput.setAttribute('aria-label', 'Media URL');
  sourceInput.addEventListener('input', () => {
    element.src = sourceInput.value;
    media.replaceChildren(makeMediaNode(element));
  });
  controls.append(sourceInput);

  if (element.type === 'image') {
    const altInput = document.createElement('input');
    altInput.type = 'text';
    altInput.value = element.alt;
    altInput.placeholder = 'Alt text';
    altInput.maxLength = 200;
    altInput.className = sourceInput.className;
    altInput.setAttribute('aria-label', 'Image alt text');
    altInput.addEventListener('input', () => {
      element.alt = altInput.value;
      media.querySelector('img')?.setAttribute('alt', element.alt);
    });
    controls.append(altInput);
  }

  const media = document.createElement('div');
  media.className = 'mb-2';
  media.append(makeMediaNode(element));
  figure.append(controls, media);

  const caption = document.createElement('figcaption');
  caption.className = config.captionClasses;
  caption.contentEditable = state.previewMode ? 'false' : 'plaintext-only';
  caption.setAttribute('aria-label', 'Edit media caption');
  caption.dataset.placeholder = 'Add a caption';
  caption.textContent = element.caption;
  caption.addEventListener('input', () => {
    element.caption = caption.textContent;
  });
  figure.append(caption);
  return figure;
}

function makeElementNode(element) {
  if (MEDIA_TYPES.has(element.type)) return makeMediaElement(element);
  if (LIST_TYPES.has(element.type)) return makeList(element);
  return makeEditableText(element, styleGuide.elements[element.type].tag);
}

function makeDragHandle(label) {
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'maker-control maker-drag-handle absolute right-2 top-2 z-10 rounded border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-2 py-1 text-[10px] font-mono text-slate-600 dark:text-slate-300';
  handle.textContent = 'Move';
  handle.setAttribute('aria-label', `Move ${label}`);
  handle.dataset.dragHandle = 'true';
  handle.draggable = true;
  return handle;
}

function makeElementWrapper(element) {
  const wrapper = document.createElement('div');
  wrapper.className = 'maker-element relative min-w-0';
  wrapper.dataset.elementId = element.id;
  wrapper.dataset.selected = 'false';
  wrapper.append(makeDragHandle('element'), makeElementNode(element));
  return wrapper;
}

function makeGridItemButton(section, onBoxAdded) {
  const controls = document.createElement('div');
  controls.className = 'maker-control flex justify-end pt-3';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
  button.textContent = 'Add grid item +';
  button.addEventListener('click', () => {
    const box = createBox();
    section.boxes.push(box);
    state.selectedBoxId = box.id;
    state.selectedElementId = null;
    onBoxAdded();
  });
  controls.append(button);
  return controls;
}

function makeMetaField(tag, field, meta, classes) {
  const config = styleGuide.postPage.fields[field];
  const node = document.createElement(tag);
  node.className = classes;
  node.contentEditable = state.previewMode ? 'false' : 'plaintext-only';
  node.dataset.metaField = field;
  node.dataset.placeholder = config.placeholder;
  node.setAttribute('aria-label', `Edit ${config.label.toLowerCase()}`);
  node.textContent = meta[field];
  node.addEventListener('input', () => {
    meta[field] = node.textContent.replace(/\s+/g, ' ').trim();
  });
  node.addEventListener('keydown', event => {
    if (event.key === 'Enter') event.preventDefault();
  });
  return node;
}

// The title is the page's single h1, so post pages never add another heading 1.
export function makePostHeader(meta, feed) {
  const guide = styleGuide.postPage;
  const header = document.createElement('header');
  header.className = guide.header;
  header.dataset.postHeader = feed.id;

  const badge = document.createElement('div');
  badge.className = guide.badge;
  badge.textContent = feed.label;

  const details = document.createElement('div');
  details.className = guide.meta;
  ['date', 'category'].forEach(field => {
    const item = document.createElement('div');
    item.className = guide.metaItem;
    const label = document.createElement('span');
    label.className = guide.metaLabel;
    label.textContent = guide.fields[field].label;
    item.append(label, makeMetaField('span', field, meta, 'inline-block min-w-16'));
    details.append(item);
  });

  header.append(
    badge,
    makeMetaField('h1', 'title', meta, guide.title),
    makeMetaField('p', 'summary', meta, guide.summary),
    details,
  );
  return header;
}

// `onBoxAdded` runs after "Add grid item" mutates the section, so the caller can re-render.
export function makeSection(section, onBoxAdded) {
  const layout = styleGuide.layouts[section.type];
  const outer = document.createElement('section');
  outer.className = `w-full py-6 ${styleGuide.backgrounds[section.background]?.classes ?? ''}`;
  outer.dataset.sectionId = section.id;
  outer.setAttribute('aria-label', `${layout.label} section`);
  const wrapper = document.createElement('div');
  wrapper.className = `${layout.wrapper} mx-auto`;
  outer.append(wrapper);

  const grid = document.createElement('div');
  grid.className = section.type === 'bento'
    ? layout.gridByCount[String(section.boxes.length)]
    : layout.gridByColumns[String(section.columns)];

  section.boxes.forEach((box, index) => {
    const cell = document.createElement('div');
    cell.className = `${layout.box} relative`;
    if (section.type === 'bento') cell.classList.add(...layout.spans[String(section.boxes.length)][index].split(' '));
    cell.dataset.boxId = box.id;
    cell.dataset.sectionOwner = section.id;
    cell.dataset.selected = 'false';
    cell.tabIndex = 0;
    cell.setAttribute('aria-label', `Select ${section.type === 'bento' ? 'bento box' : 'grid item'} ${index + 1}`);
    cell.append(makeDragHandle(section.type === 'bento' ? 'bento box' : 'grid item'));

    if (box.elements.length) {
      box.elements.forEach(element => cell.append(makeElementWrapper(element)));
    } else {
      const empty = document.createElement('p');
      empty.className = 'maker-control maker-empty text-xs font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400';
      empty.textContent = 'Select this box to add content';
      if (state.previewMode) empty.classList.add('hidden');
      cell.append(empty);
    }
    grid.append(cell);
  });

  wrapper.append(grid);
  if (section.type !== 'bento') wrapper.append(makeGridItemButton(section, onBoxAdded));
  return outer;
}

export function makeSectionPlaceholder() {
  const placeholder = document.createElement('section');
  const minHeight = state.sections.length ? 'min-h-32' : 'min-h-[60vh]';
  placeholder.className = `section-placeholder maker-control flex ${minHeight} w-full flex-col items-center justify-center gap-4 border border-dashed border-slate-300 dark:border-slate-700 px-4 text-center`;
  placeholder.setAttribute('aria-label', 'Add a page section');
  if (state.previewMode) placeholder.classList.add('hidden');

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'rounded-md border border-slate-300 dark:border-slate-700 px-5 py-3 text-sm font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
  addButton.textContent = 'Add a section +';

  const layoutChoices = document.createElement('div');
  layoutChoices.className = 'hidden flex-wrap justify-center gap-4';
  [
    ['bento', 'Bento box'],
    ['grid', 'Grid'],
    ['full-width-grid', 'Full-width grid'],
  ].forEach(([type, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
    button.dataset.sectionType = type;
    button.textContent = label;
    layoutChoices.append(button);
  });

  addButton.addEventListener('click', () => {
    addButton.classList.add('hidden');
    layoutChoices.classList.remove('hidden');
    layoutChoices.classList.add('flex');
  });
  placeholder.append(addButton, layoutChoices);
  return placeholder;
}
