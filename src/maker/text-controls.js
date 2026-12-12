import { state, findElement } from './model.js';
import {
  TEXT, TEXT_TYPES, safeHref, normalizeFmt, updateRange, runsInRange,
  renderRuns, textOffset, selectOffsets, getRuns, setRuns,
} from './rich-text.js';
import { recordChange } from './history.js';

const canvas = document.querySelector('#page-canvas');
const textColorControl = document.querySelector('#text-color');
const textWeightControl = document.querySelector('#text-weight');
const textToggles = document.querySelector('#text-toggles');
const linkButton = document.querySelector('#link-button');
const linkDialog = document.querySelector('#link-dialog');
const linkForm = document.querySelector('#link-form');
const linkUrlInput = document.querySelector('#link-url');
const linkError = document.querySelector('#link-error');
const removeLinkButton = document.querySelector('#remove-link');

let renderCanvas = () => {};
let pendingLink = null;

function activeTextRange() {
  const range = state.textRange;
  if (!range || range.elementId !== state.selectedElementId || state.previewMode) return null;
  return range;
}

function richRoot(range) {
  return canvas.querySelector(`[data-element-id="${range.elementId}"] [data-rich-index="${range.index}"]`);
}

function selectedRangeRuns() {
  const match = findElement();
  const range = activeTextRange();
  if (!match || !range || range.start === range.end) return [];
  return runsInRange(getRuns(match.element, range.index), range.start, range.end);
}

function linkContext() {
  const match = findElement();
  const range = activeTextRange();
  if (!match || !range || !TEXT_TYPES.has(match.element.type)) return null;
  const found = runsInRange(getRuns(match.element, range.index), range.start, range.end);
  const linked = found.find(item => item.run.href);
  if (range.start !== range.end) return { index: range.index, start: range.start, end: range.end, href: linked?.run.href ?? '' };
  if (!linked) return null;
  return { index: range.index, start: linked.start, end: linked.end, href: linked.run.href };
}

// Reflects the selected text (or the whole element) in the editor bar controls.
export function syncTextControls() {
  const match = findElement();
  if (!match || !TEXT_TYPES.has(match.element.type) || state.previewMode) return;
  const found = selectedRangeRuns();
  const first = found[0]?.run.fmt;
  const elementFmt = match.element.format;
  textColorControl.value = first?.color ?? elementFmt?.color ?? 'secondary';
  textWeightControl.value = first?.weight ?? elementFmt?.weight ?? '';
  textToggles.querySelectorAll('[data-text-toggle]').forEach(button => {
    const key = button.dataset.textToggle;
    const on = found.length
      ? found.every(item => item.run.fmt?.toggles?.includes(key))
      : Boolean(elementFmt?.toggles?.includes(key));
    button.setAttribute('aria-pressed', String(on));
  });
  const link = linkContext();
  linkButton.classList.toggle('hidden', !link);
  linkButton.textContent = link?.href ? 'Edit link' : 'Link';
}

function commitRuns(element, range, runs) {
  setRuns(element, range.index, runs);
  const root = richRoot(range);
  renderRuns(root, runs);
  root.focus({ preventScroll: true });
  selectOffsets(root, range.start, range.end);
  recordChange();
  syncTextControls();
}

function applyTextFormat(change) {
  const match = findElement();
  if (!match || !TEXT_TYPES.has(match.element.type)) return;
  const range = activeTextRange();
  if (range && range.start !== range.end) {
    const runs = updateRange(getRuns(match.element, range.index), range.start, range.end, run => ({ ...run, fmt: change(run.fmt) }));
    commitRuns(match.element, range, runs);
  } else {
    match.element.format = normalizeFmt(change(match.element.format));
    renderCanvas();
  }
}

function saveLink(href) {
  const match = findElement();
  if (!match || !pendingLink) return;
  const range = { elementId: match.element.id, index: pendingLink.index, start: pendingLink.start, end: pendingLink.end };
  const runs = updateRange(getRuns(match.element, range.index), range.start, range.end, run => ({ ...run, href: href || undefined }));
  state.textRange = range;
  commitRuns(match.element, range, runs);
}

function populateControls() {
  Object.entries(TEXT.colors).forEach(([key, config]) => {
    textColorControl.append(new Option(config.label, key));
  });
  textWeightControl.append(new Option('Weight', ''));
  Object.entries(TEXT.weights).forEach(([key, config]) => {
    textWeightControl.append(new Option(config.label, key));
  });
  Object.entries(TEXT.toggles).forEach(([key, config]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'element-button';
    button.dataset.textToggle = key;
    button.textContent = config.short;
    button.title = config.label;
    button.setAttribute('aria-label', config.label);
    button.setAttribute('aria-pressed', 'false');
    textToggles.append(button);
  });
}

function bindFormatting() {
  textColorControl.addEventListener('change', () => {
    applyTextFormat(fmt => ({ ...fmt, color: textColorControl.value }));
  });

  textWeightControl.addEventListener('change', () => {
    applyTextFormat(fmt => ({ ...fmt, weight: textWeightControl.value || undefined }));
  });

  textToggles.addEventListener('click', event => {
    const button = event.target.closest('[data-text-toggle]');
    if (!button) return;
    const key = button.dataset.textToggle;
    const on = button.getAttribute('aria-pressed') === 'true';
    applyTextFormat(fmt => {
      const toggles = new Set(fmt?.toggles);
      if (on) toggles.delete(key);
      else toggles.add(key);
      return { ...fmt, toggles: [...toggles] };
    });
  });

  // Keeps the text selection alive while the bar buttons are pressed.
  [textToggles, linkButton].forEach(control => {
    control.addEventListener('mousedown', event => event.preventDefault());
  });
}

function bindLinkDialog() {
  linkButton.addEventListener('click', () => {
    pendingLink = linkContext();
    if (!pendingLink) return;
    linkUrlInput.value = pendingLink.href;
    linkError.classList.add('hidden');
    removeLinkButton.classList.toggle('hidden', !pendingLink.href);
    linkDialog.showModal();
    linkUrlInput.select();
  });

  linkForm.addEventListener('submit', event => {
    event.preventDefault();
    const href = safeHref(linkUrlInput.value);
    if (!href) {
      linkError.classList.remove('hidden');
      linkUrlInput.focus();
      return;
    }
    saveLink(href);
    linkDialog.close();
  });

  removeLinkButton.addEventListener('click', () => {
    saveLink('');
    linkDialog.close();
  });

  document.querySelector('#cancel-link').addEventListener('click', () => linkDialog.close());
}

function bindCanvasEditing() {
  document.addEventListener('selectionchange', () => {
    if (state.previewMode) return;
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer;
    const origin = container instanceof Element ? container : container.parentElement;
    if (!origin || !canvas.contains(origin)) return;
    const root = origin.closest('[data-rich]');
    const wrapper = root?.closest('[data-element-id]');
    if (!root || !wrapper) {
      if (state.textRange) {
        state.textRange = null;
        syncTextControls();
      }
      return;
    }
    state.textRange = {
      elementId: wrapper.dataset.elementId,
      index: Number(root.dataset.richIndex),
      start: textOffset(root, range.startContainer, range.startOffset),
      end: textOffset(root, range.endContainer, range.endOffset),
    };
    syncTextControls();
  });

  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.closest?.('[data-rich]')) event.preventDefault();
  });

  canvas.addEventListener('paste', event => {
    if (!event.target.closest?.('[data-rich]')) return;
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain').replace(/\s+/g, ' '));
  });
}

// `render` redraws the canvas after an element-wide format change.
export function bindTextControls({ render }) {
  renderCanvas = render;
  populateControls();
  bindFormatting();
  bindLinkDialog();
  bindCanvasEditing();
}
