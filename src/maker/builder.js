import styleGuide from './style-guide.json';
import { downloadPageJson } from './export.js';
import { loadPage } from './store.js';
import {
  ELEMENT_TYPES, MEDIA_TYPES, LIST_TYPES, TEXT_DEFAULTS, state, findFeed, createPostMeta,
  createBox, createSection, createElement, findBox, findElement, selectedSection,
} from './model.js';
import { TEXT_TYPES, mergeRuns, elementPlainText } from './rich-text.js';
import { pageId, recordChange, syncHistoryButtons, bindHistoryUi, restoreHistory } from './history.js';
import { makePostHeader, makeSection, makeSectionPlaceholder } from './render.js';
import { bindDragAndDrop } from './dnd.js';
import { bindTextControls, syncTextControls } from './text-controls.js';

const canvas = document.querySelector('#page-canvas');
const editorBar = document.querySelector('#editor-bar');
const elementTools = document.querySelector('#element-tools');
const selectionControl = document.querySelector('#selection-control');
const textControls = document.querySelector('#text-controls');
const backgroundControl = document.querySelector('#section-background');
const deleteElementButton = document.querySelector('#delete-element');
const deleteSectionButton = document.querySelector('#delete-section');
const previewButton = document.querySelector('#preview-toggle');
const exportStatus = document.querySelector('#export-status');
const deleteSectionDialog = document.querySelector('#delete-section-dialog');
const confirmDeleteSectionButton = document.querySelector('#confirm-delete-section');

function setPreviewMode(enabled) {
  state.previewMode = enabled;
  syncSelection();
}

function renderCanvas() {
  const feed = findFeed(state.feed);
  const header = state.meta && feed ? [makePostHeader(state.meta, feed)] : [];
  canvas.className = feed ? styleGuide.postPage.body : 'py-0';
  canvas.replaceChildren(...header, ...state.sections.map(section => makeSection(section, renderCanvas)), makeSectionPlaceholder());
  syncSelection();
  recordChange();
}

function setSelection(boxId, elementId = null) {
  state.selectedBoxId = boxId;
  state.selectedElementId = elementId;
  syncSelection();
}

function syncSelection() {
  canvas.querySelectorAll('[data-box-id]').forEach(box => {
    const selected = !state.previewMode && box.dataset.boxId === state.selectedBoxId && !state.selectedElementId;
    box.dataset.selected = String(selected);
    box.classList.toggle('maker-selected-box', selected);
  });
  canvas.querySelectorAll('[data-element-id]').forEach(element => {
    const selected = !state.previewMode && element.dataset.elementId === state.selectedElementId;
    element.dataset.selected = String(selected);
    element.classList.toggle('maker-selected-element', selected);
  });

  editorBar.classList.toggle('maker-preview-mode', state.previewMode);
  document.body.classList.toggle('maker-preview-mode', state.previewMode);
  canvas.querySelectorAll('.maker-control').forEach(control => {
    control.classList.toggle('hidden', state.previewMode);
  });
  canvas.querySelectorAll('[contenteditable]').forEach(element => {
    element.contentEditable = state.previewMode ? 'false' : ('rich' in element.dataset ? 'true' : 'plaintext-only');
  });
  elementTools.classList.toggle('hidden', state.previewMode || Boolean(findElement()));
  previewButton.textContent = state.previewMode ? 'Edit' : 'Preview';
  previewButton.setAttribute('aria-pressed', String(state.previewMode));

  const selectedElement = findElement();
  const selectedBox = selectedElement ?? findBox();
  const hasSelection = Boolean(selectedElement || selectedBox);
  selectionControl.replaceChildren();
  selectionControl.classList.toggle('hidden', !hasSelection || state.previewMode);
  const textSelected = Boolean(selectedElement && TEXT_TYPES.has(selectedElement.element.type));
  backgroundControl.classList.toggle('hidden', !hasSelection || textSelected || state.previewMode);
  textControls.classList.toggle('hidden', !textSelected || state.previewMode);
  if (hasSelection) backgroundControl.value = selectedBox.section.background;
  deleteElementButton.classList.toggle('hidden', !selectedElement || state.previewMode);
  deleteSectionButton.classList.toggle('hidden', !selectedBox || state.previewMode);

  if (selectedElement) {
    selectionControl.setAttribute('aria-label', 'Selected element type');
    ELEMENT_TYPES.forEach(([type, config]) => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = config.label;
      option.disabled = type === 'h1' && hasH1(selectedElement.element.id);
      selectionControl.append(option);
    });
    selectionControl.value = selectedElement.element.type;
  } else if (selectedBox) {
    const { section } = selectedBox;
    const isBento = section.type === 'bento';
    selectionControl.setAttribute('aria-label', isBento ? 'Number of bento boxes' : 'Grid columns');
    selectionControl.title = isBento ? 'Number of bento boxes' : 'Grid columns';
    const values = isBento ? [3, 4, 5, 6, 7] : Array.from({ length: 12 }, (_, index) => index + 1);
    values.forEach(value => {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = isBento ? `${value} boxes` : `${value} columns`;
      selectionControl.append(option);
    });
    selectionControl.value = String(isBento ? section.boxes.length : section.columns);
  }

  document.querySelectorAll('[data-add-type]').forEach(button => {
    button.disabled = !findBox() || state.previewMode || (button.dataset.addType === 'h1' && hasH1());
    button.title = button.dataset.addType === 'h1' && hasH1() ? 'Only one H1 is allowed per page' : '';
  });
  syncTextControls();
}

function hasH1(exceptId = null) {
  if (state.meta) return true;
  return state.sections.some(section => section.boxes.some(box => (
    box.elements.some(element => element.type === 'h1' && element.id !== exceptId)
  )));
}

function resizeBentoBoxes(section, count) {
  if (count < section.boxes.length) {
    const removed = section.boxes.splice(count);
    section.boxes[count - 1].elements.push(...removed.flatMap(box => box.elements));
  } else {
    while (section.boxes.length < count) section.boxes.push(createBox());
  }
  if (!findBox(state.selectedBoxId)) state.selectedBoxId = section.boxes.at(-1).id;
}

function changeElementType(type) {
  const match = findElement();
  if (!match) return;
  if (type === 'h1' && hasH1(match.element.id)) return;
  const { box, element } = match;
  const replacement = createElement(type);
  replacement.id = element.id;

  if (MEDIA_TYPES.has(type)) {
    replacement.src = element.src ?? '';
    replacement.alt = element.alt ?? '';
    replacement.caption = element.caption ?? elementPlainText(element);
  } else if (LIST_TYPES.has(type)) {
    replacement.itemRuns = element.itemRuns ?? [element.runs ?? [{ text: element.caption || 'A useful point' }]];
  } else {
    replacement.runs = element.runs
      ?? (element.itemRuns ? mergeRuns(element.itemRuns.flatMap((runs, index) => (index ? [{ text: ' ' }, ...runs] : runs))) : [{ text: element.caption || TEXT_DEFAULTS[type] }]);
  }
  if (TEXT_TYPES.has(type) && element.format) replacement.format = element.format;

  const index = box.elements.findIndex(item => item.id === element.id);
  box.elements[index] = replacement;
  renderCanvas();
}

function bindCanvasSelection() {
  canvas.addEventListener('click', event => {
    if (state.previewMode) return;
    const element = event.target.closest('[data-element-id]');
    if (element && canvas.contains(element)) {
      const box = element.closest('[data-box-id]');
      if (box) setSelection(box.dataset.boxId, element.dataset.elementId);
      return;
    }

    const box = event.target.closest('[data-box-id]');
    if (box && canvas.contains(box)) setSelection(box.dataset.boxId);

    const layoutButton = event.target.closest('[data-section-type]');
    if (layoutButton && canvas.contains(layoutButton)) {
      const section = createSection(layoutButton.dataset.sectionType);
      state.sections.push(section);
      state.selectedBoxId = section.boxes[0].id;
      state.selectedElementId = null;
      renderCanvas();
    }
  });

  canvas.addEventListener('keydown', event => {
    if (state.previewMode || !['Enter', ' '].includes(event.key)) return;
    const box = event.target.closest('[data-box-id]');
    if (!box || event.target !== box) return;
    event.preventDefault();
    setSelection(box.dataset.boxId);
  });
}

function bindEditorBar() {
  document.querySelectorAll('[data-add-type]').forEach(button => {
    button.addEventListener('click', () => {
      const match = findBox();
      if (!match || state.previewMode) return;
      if (button.dataset.addType === 'h1' && hasH1()) return;
      const element = createElement(button.dataset.addType);
      match.box.elements.push(element);
      state.selectedElementId = element.id;
      renderCanvas();
    });
  });

  selectionControl.addEventListener('change', () => {
    if (state.selectedElementId) {
      changeElementType(selectionControl.value);
      return;
    }
    const match = findBox();
    if (!match) return;
    const value = Number(selectionControl.value);
    if (match.section.type === 'bento') resizeBentoBoxes(match.section, value);
    else match.section.columns = value;
    renderCanvas();
  });

  Object.entries(styleGuide.backgrounds).forEach(([key, config]) => {
    backgroundControl.append(new Option(config.label, key));
  });

  backgroundControl.addEventListener('change', () => {
    const section = selectedSection();
    if (!section || !(backgroundControl.value in styleGuide.backgrounds)) return;
    section.background = backgroundControl.value;
    renderCanvas();
  });

  deleteElementButton.addEventListener('click', () => {
    const match = findElement();
    if (!match) return;
    match.box.elements = match.box.elements.filter(element => element.id !== state.selectedElementId);
    setSelection(match.box.id);
    renderCanvas();
  });

  previewButton.addEventListener('click', () => setPreviewMode(!state.previewMode));
  document.querySelector('#export-json').addEventListener('click', () => {
    exportStatus.textContent = `Exported ${downloadPageJson(state.sections, { feed: state.feed, meta: state.meta, id: pageId })}.json`;
  });
}

function bindSectionDeletion() {
  deleteSectionButton.addEventListener('click', () => {
    const section = selectedSection();
    if (!section) return;
    deleteSectionDialog.dataset.sectionId = section.id;
    deleteSectionDialog.showModal();
  });
  document.querySelector('#cancel-delete-section').addEventListener('click', () => {
    deleteSectionDialog.close();
  });
  confirmDeleteSectionButton.addEventListener('click', () => {
    const sectionId = deleteSectionDialog.dataset.sectionId;
    state.sections = state.sections.filter(section => section.id !== sectionId);
    state.selectedBoxId = null;
    state.selectedElementId = null;
    deleteSectionDialog.close();
    renderCanvas();
  });
}

async function init() {
  bindCanvasSelection();
  bindEditorBar();
  bindSectionDeletion();
  bindDragAndDrop({ render: renderCanvas });
  bindTextControls({ render: renderCanvas });
  bindHistoryUi({ render: renderCanvas, togglePreview: () => setPreviewMode(!state.previewMode) });
  const saved = await loadPage(pageId);
  if (saved) {
    restoreHistory(saved);
  } else {
    const feed = findFeed(new URLSearchParams(window.location.search).get('feed'));
    if (feed) {
      state.feed = feed.id;
      state.meta = createPostMeta();
    }
  }
  renderCanvas();
  syncHistoryButtons();
}

init();
