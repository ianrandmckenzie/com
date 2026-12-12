import styleGuide from './style-guide.json';
import feedConfig from './feeds.json';

export const FEEDS = feedConfig.feeds;
export const findFeed = id => FEEDS.find(feed => feed.id === id) ?? null;
export const POST_FIELDS = Object.keys(styleGuide.postPage.fields);

export function createPostMeta() {
  return { title: '', summary: '', date: new Date().toISOString().slice(0, 10), category: '' };
}

export const ELEMENT_TYPES = Object.entries(styleGuide.elements);
export const MEDIA_TYPES = new Set(['image', 'video', 'audio']);
export const LIST_TYPES = new Set(['ul', 'ol']);
export const TEXT_DEFAULTS = {
  h1: 'A new beginning',
  h2: 'A thought worth sharing',
  h3: 'A detail to remember',
  h4: 'A closer look',
  h5: 'The finer points',
  h6: 'One last thing',
  p: 'Start writing here.',
  blockquote: 'A good idea is worth making space for.',
  ul: ['A first point', 'Another useful detail'],
  ol: ['Start with the essentials', 'Build on what works'],
};

export const state = {
  sections: [],
  feed: null,
  meta: null,
  selectedBoxId: null,
  selectedElementId: null,
  previewMode: false,
  drag: null,
  textRange: null,
};

export function createBox() {
  return { id: crypto.randomUUID(), elements: [] };
}

export function createSection(type) {
  const count = 3;
  return {
    id: crypto.randomUUID(),
    type,
    columns: count,
    background: 'none',
    boxes: Array.from({ length: count }, createBox),
  };
}

export function createElement(type) {
  const element = { id: crypto.randomUUID(), type };
  if (LIST_TYPES.has(type)) {
    element.itemRuns = TEXT_DEFAULTS[type].map(text => [{ text }]);
  } else if (type in TEXT_DEFAULTS) {
    element.runs = [{ text: TEXT_DEFAULTS[type] }];
  } else {
    element.src = '';
    element.alt = '';
    element.caption = '';
  }
  return element;
}

export function findBox(boxId = state.selectedBoxId) {
  for (const section of state.sections) {
    const box = section.boxes.find(item => item.id === boxId);
    if (box) return { section, box };
  }
  return null;
}

export function findElement(elementId = state.selectedElementId) {
  if (!elementId) return null;
  for (const section of state.sections) {
    for (const box of section.boxes) {
      const element = box.elements.find(item => item.id === elementId);
      if (element) return { section, box, element };
    }
  }
  return null;
}

export function selectedSection() {
  return findElement()?.section ?? findBox()?.section ?? null;
}
