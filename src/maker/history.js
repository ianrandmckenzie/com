import { savePage } from './store.js';
import { state, findBox, findElement } from './model.js';

const MAX_REVISIONS = 50;
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const SHORTCUTS = {
  undo: { mac: '⌘Z', other: 'Ctrl+Z' },
  redo: { mac: '⇧⌘Z', other: 'Ctrl+Shift+Z' },
  preview: { mac: '⌥⌘P', other: 'Ctrl+Alt+P' },
};

const canvas = document.querySelector('#page-canvas');
const undoButton = document.querySelector('#undo-button');
const redoButton = document.querySelector('#redo-button');
const previewButton = document.querySelector('#preview-toggle');

export const history = { entries: [], index: -1 };
export const pageId = new URLSearchParams(window.location.search).get('id') || crypto.randomUUID();
let pendingRecord = null;
let hooks = { render: () => {}, togglePreview: () => {} };

function persistHistory() {
  const { sections, meta } = history.entries[history.index];
  const isBlank = history.entries.length === 1 && !sections.length
    && !(meta && (meta.title || meta.summary || meta.category));
  if (isBlank) return;
  savePage(pageId, { ...history, feed: state.feed });
  const url = new URL(window.location.href);
  if (url.searchParams.get('id') !== pageId) {
    url.searchParams.set('id', pageId);
    window.history.replaceState(null, '', url);
  }
}

export function syncHistoryButtons() {
  undoButton.disabled = history.index <= 0;
  redoButton.disabled = history.index >= history.entries.length - 1;
}

export function recordChange() {
  window.clearTimeout(pendingRecord);
  pendingRecord = null;
  const snapshot = JSON.stringify({ sections: state.sections, meta: state.meta });
  const head = history.entries[history.index];
  if (head && JSON.stringify({ sections: head.sections, meta: head.meta ?? null }) === snapshot) return;
  history.entries = history.entries.slice(0, history.index + 1);
  history.entries.push({ savedAt: new Date().toISOString(), ...JSON.parse(snapshot) });
  if (history.entries.length > MAX_REVISIONS) history.entries.shift();
  history.index = history.entries.length - 1;
  persistHistory();
  syncHistoryButtons();
}

function scheduleRecord() {
  window.clearTimeout(pendingRecord);
  pendingRecord = window.setTimeout(recordChange, 500);
}

function stepHistory(direction) {
  if (pendingRecord !== null) recordChange();
  const target = history.index + direction;
  if (target < 0 || target >= history.entries.length) return;
  history.index = target;
  state.sections = JSON.parse(JSON.stringify(history.entries[target].sections));
  state.meta = structuredClone(history.entries[target].meta ?? null);
  if (!findElement()) state.selectedElementId = null;
  if (!findBox() && !findElement()) state.selectedBoxId = null;
  state.textRange = null;
  persistHistory();
  hooks.render();
  syncHistoryButtons();
}

export function restoreHistory(saved) {
  history.entries = saved.entries;
  history.index = saved.index;
  state.sections = JSON.parse(JSON.stringify(saved.entries[saved.index].sections));
  state.feed = saved.feed ?? null;
  state.meta = structuredClone(saved.entries[saved.index].meta ?? null);
}

function shortcutLabel(keys) {
  return IS_MAC ? keys.mac : keys.other;
}

// `render` redraws the canvas after undo/redo; `togglePreview` flips preview mode.
export function bindHistoryUi(nextHooks) {
  hooks = nextHooks;
  [[undoButton, 'Undo', SHORTCUTS.undo], [redoButton, 'Redo', SHORTCUTS.redo], [previewButton, 'Toggle preview', SHORTCUTS.preview]]
    .forEach(([button, name, keys]) => {
      button.dataset.tooltip = `${name} (${shortcutLabel(keys)})`;
      button.setAttribute('aria-keyshortcuts', IS_MAC ? keys.mac.replace('⇧', 'Shift+').replace('⌘', 'Meta+').replace('⌥', 'Alt+') : keys.other);
    });

  undoButton.addEventListener('click', () => stepHistory(-1));
  redoButton.addEventListener('click', () => stepHistory(1));
  canvas.addEventListener('input', scheduleRecord);

  document.addEventListener('keydown', event => {
    if (!(event.metaKey || event.ctrlKey) || document.querySelector('dialog[open]')) return;
    if (event.code === 'KeyZ' && !event.altKey) {
      if (event.target.closest?.('input, textarea, select')) return;
      event.preventDefault();
      stepHistory(event.shiftKey ? 1 : -1);
    } else if (event.code === 'KeyP' && event.altKey && !event.shiftKey) {
      event.preventDefault();
      hooks.togglePreview();
    }
  });
}
