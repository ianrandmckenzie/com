import styleGuide from './style-guide.json';
import { plainText } from './export.js';

export const TEXT = styleGuide.textStyles;
export const TEXT_TYPES = new Set(TEXT.appliesTo);
const WEIGHT_CLASS = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/;
const COLOR_CLASS = /^(dark:)?text-(slate|black|white)(-\d+)?$/;

export function normalizeFmt(fmt = {}) {
  const output = {};
  if (fmt.color && fmt.color !== 'secondary' && TEXT.colors[fmt.color]) output.color = fmt.color;
  if (fmt.weight && TEXT.weights[fmt.weight]) output.weight = fmt.weight;
  const toggles = Object.keys(TEXT.toggles).filter(key => fmt.toggles?.includes(key));
  if (toggles.length) output.toggles = toggles;
  return Object.keys(output).length ? output : undefined;
}

function fmtClasses(fmt) {
  if (!fmt) return '';
  return [
    TEXT.colors[fmt.color]?.classes,
    TEXT.weights[fmt.weight]?.classes,
    ...(fmt.toggles ?? []).map(key => TEXT.toggles[key]?.classes),
  ].filter(Boolean).join(' ');
}

// Element-level formats replace the base weight and color classes instead of fighting them in the cascade.
export function elementClasses(element) {
  const fmt = element.format;
  return styleGuide.elements[element.type].classes
    .split(' ')
    .filter(token => !(fmt?.weight && WEIGHT_CLASS.test(token)) && !(fmt?.color && COLOR_CLASS.test(token)))
    .concat(fmtClasses(fmt))
    .join(' ');
}

export function safeHref(value) {
  const href = value.trim();
  if (!href) return '';
  if (/^(\/(?!\/)|#)/.test(href)) return href;
  try {
    const parsed = new URL(href);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol) ? href : '';
  } catch {
    return '';
  }
}

function sameRunStyle(left, right) {
  return left.href === right.href && JSON.stringify(left.fmt) === JSON.stringify(right.fmt);
}

export function mergeRuns(runs) {
  const merged = [];
  runs.filter(run => run.text).forEach(run => {
    const last = merged.at(-1);
    if (last && sameRunStyle(last, run)) last.text += run.text;
    else merged.push({ ...run });
  });
  return merged;
}

export function makeRun(text, fmt, href) {
  const run = { text };
  const cleanFmt = normalizeFmt(fmt);
  if (cleanFmt) run.fmt = cleanFmt;
  if (href) run.href = href;
  return run;
}

export function updateRange(runs, start, end, change) {
  const output = [];
  let position = 0;
  runs.forEach(run => {
    const runEnd = position + run.text.length;
    const from = Math.max(start, position) - position;
    const to = Math.min(end, runEnd) - position;
    if (to <= from) {
      output.push(run);
    } else {
      if (from > 0) output.push({ ...run, text: run.text.slice(0, from) });
      const changed = change({ ...run, text: run.text.slice(from, to) });
      output.push(makeRun(changed.text, changed.fmt, changed.href));
      if (to < run.text.length) output.push({ ...run, text: run.text.slice(to) });
    }
    position = runEnd;
  });
  return mergeRuns(output);
}

export function runsInRange(runs, start, end) {
  const found = [];
  let position = 0;
  runs.forEach(run => {
    const runEnd = position + run.text.length;
    const overlaps = start === end
      ? position <= start && start < runEnd || (runEnd === start && run === runs.at(-1))
      : position < end && runEnd > start;
    if (overlaps) found.push({ run, start: position, end: runEnd });
    position = runEnd;
  });
  return found;
}

export function readRuns(root) {
  const runs = [];
  const walk = (node, fmt, href) => {
    node.childNodes.forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.data) runs.push(makeRun(child.data, fmt, href));
        return;
      }
      if (!(child instanceof HTMLElement) || child.tagName === 'BR') return;
      let nextFmt = fmt;
      let nextHref = href;
      if (child.dataset.fmt) {
        try {
          nextFmt = { ...fmt, ...JSON.parse(child.dataset.fmt) };
        } catch {
          nextFmt = fmt;
        }
      }
      if (child.tagName === 'A') nextHref = safeHref(child.getAttribute('href') ?? '') || href;
      walk(child, nextFmt, nextHref);
    });
  };
  walk(root, undefined, undefined);
  return mergeRuns(runs);
}

export function renderRuns(root, runs) {
  root.replaceChildren(...runs.map(run => {
    let node = document.createTextNode(run.text);
    if (run.fmt) {
      const span = document.createElement('span');
      span.className = fmtClasses(run.fmt);
      span.dataset.fmt = JSON.stringify(run.fmt);
      span.append(node);
      node = span;
    }
    if (run.href) {
      const link = document.createElement('a');
      link.href = run.href;
      link.rel = 'noopener noreferrer';
      link.className = TEXT.link.classes;
      link.append(node);
      node = link;
    }
    return node;
  }));
}

export function textOffset(root, container, offset) {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(container, offset);
  return range.toString().length;
}

export function selectOffsets(root, start, end) {
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let position = 0;
  let startSet = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = position + node.data.length;
    if (!startSet && start <= next) {
      range.setStart(node, start - position);
      startSet = true;
    }
    if (startSet && end <= next) {
      range.setEnd(node, end - position);
      break;
    }
    position = next;
  }
  if (!startSet) range.selectNodeContents(root);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

export function getRuns(element, index = 0) {
  return element.itemRuns ? element.itemRuns[index] : element.runs;
}

export function setRuns(element, index, runs) {
  if (element.itemRuns) element.itemRuns[index] = runs;
  else element.runs = runs;
}

export function elementPlainText(element) {
  if (element.runs) return plainText(element.runs);
  if (element.itemRuns) return element.itemRuns.map(plainText).join(' ');
  return element.caption ?? '';
}
