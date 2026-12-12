import { downloadPageJson } from './export.js';
import { findFeed } from './model.js';
import { deletePage, listPages } from './store.js';

const body = document.querySelector('#pages-body');
const table = document.querySelector('#pages-table');
const emptyMessage = document.querySelector('#pages-empty');
const dialog = document.querySelector('#delete-page-dialog');
const actionClasses = 'rounded-md px-2 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
let pages = [];
let pendingDeleteId = null;

function makeAction(tag, label, title) {
  const control = document.createElement(tag);
  control.className = actionClasses;
  control.textContent = label;
  control.setAttribute('aria-label', `${label} ${title}`);
  if (tag === 'button') control.type = 'button';
  return control;
}

function makeRow(page) {
  const row = document.createElement('tr');
  const titleCell = document.createElement('td');
  titleCell.className = 'py-3 pr-4 font-serif text-xl';
  titleCell.textContent = page.title;
  const feed = findFeed(page.feed);
  if (feed) {
    const badge = document.createElement('span');
    badge.className = 'ml-3 align-middle rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400';
    badge.textContent = feed.label;
    titleCell.append(badge);
  }

  const actionsCell = document.createElement('td');
  actionsCell.className = 'py-3 text-right';
  const actions = document.createElement('div');
  actions.className = 'flex items-center justify-end gap-1 text-slate-300 dark:text-slate-700';

  const exportButton = makeAction('button', 'Export', page.title);
  exportButton.dataset.action = 'export';
  const editLink = makeAction('a', 'Edit', page.title);
  editLink.href = `/maker/page.html?id=${encodeURIComponent(page.id)}`;
  const deleteButton = makeAction('button', 'Delete', page.title);
  deleteButton.dataset.action = 'delete';

  const controls = [exportButton, editLink, deleteButton];
  if (import.meta.env.DEV) {
    const htmlButton = makeAction('button', 'Export HTML', page.title);
    htmlButton.dataset.action = 'export-html';
    const destination = findFeed(page.feed)?.path ?? '';
    htmlButton.title = `Download a static page to save in src${destination}/`;
    controls.unshift(htmlButton);
  }

  controls.forEach((control, index) => {
    if (index) {
      const divider = document.createElement('span');
      divider.setAttribute('aria-hidden', 'true');
      divider.textContent = '|';
      actions.append(divider);
    }
    control.dataset.pageId = page.id;
    actions.append(control);
  });
  actionsCell.append(actions);
  row.append(titleCell, actionsCell);
  return row;
}

async function renderPages() {
  pages = await listPages();
  body.replaceChildren(...pages.map(makeRow));
  table.classList.toggle('hidden', !pages.length);
  emptyMessage.classList.toggle('hidden', pages.length > 0);
}

body.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  const page = pages.find(item => item.id === button?.dataset.pageId);
  if (!page) return;
  if (button.dataset.action === 'export-html') {
    import('./html-export.js').then(({ downloadPageHtml }) => downloadPageHtml(page.sections, { feed: page.feed, meta: page.meta }));
  } else if (button.dataset.action === 'export') {
    downloadPageJson(page.sections, { feed: page.feed, meta: page.meta, id: page.id });
  } else {
    pendingDeleteId = page.id;
    dialog.showModal();
  }
});

document.querySelector('#cancel-delete-page').addEventListener('click', () => dialog.close());
document.querySelector('#confirm-delete-page').addEventListener('click', async () => {
  if (pendingDeleteId) await deletePage(pendingDeleteId);
  pendingDeleteId = null;
  dialog.close();
  await renderPages();
});

document.addEventListener('maker:pages-changed', renderPages);
renderPages();
