import styleGuide from './style-guide.json';
import { state, findBox, findElement } from './model.js';

const canvas = document.querySelector('#page-canvas');

function applyBentoSpans(sectionNode) {
  const section = state.sections.find(item => item.id === sectionNode.dataset.sectionId);
  if (section?.type !== 'bento') return;
  const allSpans = Object.values(styleGuide.layouts.bento.spans).flat().flatMap(span => span.split(' '));
  const spans = styleGuide.layouts.bento.spans[String(section.boxes.length)];
  sectionNode.querySelectorAll('[data-box-id]').forEach((cell, index) => {
    cell.classList.remove(...allSpans);
    cell.classList.add(...spans[index].split(' '));
  });
}

function refreshDragLayout() {
  canvas.querySelectorAll('[data-section-id]').forEach(applyBentoSpans);
  canvas.querySelectorAll('[data-box-id]').forEach(box => {
    box.querySelector(':scope > .maker-empty')?.classList.toggle('hidden', Boolean(box.querySelector(':scope > [data-element-id]')));
  });
}

function placeDragNode(parent, reference) {
  const node = state.drag.node;
  if (node.parentNode === parent && node.nextSibling === reference) return;
  parent.insertBefore(node, reference);
  state.drag.movedAt = performance.now();
  refreshDragLayout();
}

function restoreDragNode() {
  const { originParent, originNext } = state.drag;
  placeDragNode(originParent, originNext?.parentNode === originParent ? originNext : null);
}

function previewElementMove(box, over, event) {
  const { node } = state.drag;
  if (over === node) return;
  if (over) {
    const bounds = over.getBoundingClientRect();
    placeDragNode(box, event.clientY >= bounds.top + bounds.height / 2 ? over.nextSibling : over);
  } else if (node.parentNode !== box) {
    placeDragNode(box, null);
  }
}

function previewBoxMove(box, event) {
  const { node } = state.drag;
  if (box === node) return;
  const bounds = box.getBoundingClientRect();
  const columnCount = getComputedStyle(box.parentElement).gridTemplateColumns.split(' ').length;
  const after = columnCount > 1
    ? event.clientX >= bounds.left + bounds.width / 2
    : event.clientY >= bounds.top + bounds.height / 2;
  placeDragNode(box.parentNode, after ? box.nextSibling : box);
}

// Writes the live DOM order back into state once the user drops.
function commitDrag() {
  const { kind, node, elementId, boxId } = state.drag;
  if (kind === 'element') {
    const source = findElement(elementId);
    const destination = findBox(node.closest('[data-box-id]').dataset.boxId);
    if (!source || !destination) return;
    const index = [...node.parentNode.querySelectorAll(':scope > [data-element-id]')].indexOf(node);
    const [moved] = source.box.elements.splice(source.box.elements.findIndex(item => item.id === elementId), 1);
    destination.box.elements.splice(index, 0, moved);
    state.selectedBoxId = destination.box.id;
    state.selectedElementId = moved.id;
  } else {
    const match = findBox(boxId);
    if (!match) return;
    const order = [...node.parentNode.children].map(child => child.dataset.boxId);
    match.section.boxes.sort((left, right) => order.indexOf(left.id) - order.indexOf(right.id));
    state.selectedBoxId = boxId;
    state.selectedElementId = null;
  }
}

// `render` redraws the canvas after a drop is committed to state.
export function bindDragAndDrop({ render }) {
  canvas.addEventListener('dragstart', event => {
    if (state.previewMode) {
      event.preventDefault();
      return;
    }
    const element = event.target.closest('[data-element-id]');
    const box = event.target.closest('[data-box-id]');
    if (element && canvas.contains(element)) {
      state.drag = { kind: 'element', node: element, elementId: element.dataset.elementId };
    } else if (box && canvas.contains(box)) {
      state.drag = { kind: 'box', node: box, boxId: box.dataset.boxId, sectionId: box.dataset.sectionOwner };
    } else {
      return;
    }
    state.drag.originParent = state.drag.node.parentNode;
    state.drag.originNext = state.drag.node.nextSibling;
    state.drag.movedAt = 0;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', state.drag.kind);
    event.dataTransfer.setDragImage(state.drag.node, 16, 16);
    const { node } = state.drag;
    window.setTimeout(() => node.classList.add('maker-dragging'), 0);
  });

  canvas.addEventListener('dragover', event => {
    if (!state.drag) return;
    const { kind, sectionId } = state.drag;
    const target = event.target instanceof Element ? event.target : null;
    const section = target?.closest('[data-section-id]');
    if (!section || (kind === 'box' && section.dataset.sectionId !== sectionId)) {
      restoreDragNode();
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const box = target.closest('[data-box-id]');
    if (!box || performance.now() - state.drag.movedAt < 120) return;
    if (kind === 'element') previewElementMove(box, target.closest('[data-element-id]'), event);
    else previewBoxMove(box, event);
  });

  document.addEventListener('dragover', event => {
    if (state.drag && !canvas.contains(event.target)) restoreDragNode();
  });

  canvas.addEventListener('drop', event => {
    if (!state.drag) return;
    event.preventDefault();
    commitDrag();
    state.drag.node.classList.remove('maker-dragging');
    state.drag = null;
    render();
  });

  canvas.addEventListener('dragend', () => {
    if (!state.drag) return;
    restoreDragNode();
    state.drag.node.classList.remove('maker-dragging');
    state.drag = null;
  });
}
