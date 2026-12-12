import { parsePageJson } from './import.js';
import { normalizeSlug } from './export.js';
import { findFeed } from './model.js';
import { listPages, saveImportedPage } from './store.js';

const section = document.querySelector('#pages-section');
const importButton = document.querySelector('#import-button');
const fileInput = document.querySelector('#import-input');
const replaceDialog = document.querySelector('#import-replace-dialog');
const noticeDialog = document.querySelector('#import-notice-dialog');

function openEditor(id) {
  window.location.href = `/maker/page.html?id=${encodeURIComponent(id)}`;
}

// Resolves with 'replace', 'copy' or 'cancel'.
function askReplace(existing) {
  const feed = findFeed(existing.feed);
  document.querySelector('#import-replace-description').textContent = `"${existing.title}"${feed ? ` (${feed.label})` : ''} is already in this browser. Replacing keeps its revision history, so you can undo the import. Or import the file as a separate copy.`;
  return new Promise(resolve => {
    let choice = 'cancel';
    const choose = value => () => {
      choice = value;
      replaceDialog.close();
    };
    const buttons = [
      ['#import-replace', 'replace'],
      ['#import-copy', 'copy'],
      ['#import-cancel', 'cancel'],
    ].map(([selector, value]) => {
      const button = document.querySelector(selector);
      const handler = choose(value);
      button.addEventListener('click', handler);
      return [button, handler];
    });
    replaceDialog.addEventListener('close', () => {
      buttons.forEach(([button, handler]) => button.removeEventListener('click', handler));
      resolve(choice);
    }, { once: true });
    replaceDialog.showModal();
  });
}

function showNotice({ title, intro, messages, openId = null }) {
  document.querySelector('#import-notice-heading').textContent = title;
  document.querySelector('#import-notice-intro').textContent = intro;
  const list = document.querySelector('#import-notice-list');
  list.replaceChildren(...messages.map(message => {
    const item = document.createElement('li');
    item.textContent = message;
    return item;
  }));
  list.classList.toggle('hidden', !messages.length);
  const openButton = document.querySelector('#import-notice-open');
  openButton.classList.toggle('hidden', !openId);
  openButton.onclick = () => openEditor(openId);
  document.querySelector('#import-notice-close').onclick = () => noticeDialog.close();
  noticeDialog.addEventListener('close', () => document.dispatchEvent(new CustomEvent('maker:pages-changed')), { once: true });
  noticeDialog.showModal();
}

async function findExisting(result) {
  const pages = await listPages();
  const slug = normalizeSlug(result.title);
  return pages.find(page => page.id === result.draftId)
    ?? pages.find(page => (page.feed ?? null) === result.feed && normalizeSlug(page.title) === slug)
    ?? null;
}

async function importFile(file) {
  const result = parsePageJson(await file.text());
  if (!result.ok) {
    showNotice({ title: 'Import failed', intro: result.error, messages: [] });
    return;
  }

  const existing = await findExisting(result);
  const choice = existing ? await askReplace(existing) : 'copy';
  if (choice === 'cancel') return;

  const id = choice === 'replace' ? existing.id : crypto.randomUUID();
  await saveImportedPage(id, result, { append: choice === 'replace' });

  if (result.warnings.length) {
    showNotice({
      title: 'Imported with changes',
      intro: 'Some content was fixed or removed so the draft is safe to edit:',
      messages: result.warnings,
      openId: id,
    });
  } else {
    openEditor(id);
  }
}

function handleFiles(files) {
  const file = files?.[0];
  if (file) importFile(file);
}

importButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  handleFiles(fileInput.files);
  fileInput.value = '';
});

['dragenter', 'dragover'].forEach(type => {
  section.addEventListener(type, event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    section.classList.add('ring-2', 'ring-slate-400', 'dark:ring-slate-500');
  });
});
['dragleave', 'drop'].forEach(type => {
  section.addEventListener(type, event => {
    if (type === 'dragleave' && section.contains(event.relatedTarget)) return;
    section.classList.remove('ring-2', 'ring-slate-400', 'dark:ring-slate-500');
  });
});
section.addEventListener('drop', event => {
  if (!event.dataTransfer?.files.length) return;
  event.preventDefault();
  handleFiles(event.dataTransfer.files);
});
