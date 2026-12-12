import { pageTitle } from './export.js';

const MAX_REVISIONS = 50;

let databasePromise = null;

function openDatabase() {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('maker-page-builder', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('history');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return databasePromise;
}

async function request(mode, action) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('history', mode);
    const result = action(transaction.objectStore('history'));
    transaction.oncomplete = () => resolve(result.result);
    transaction.onerror = () => reject(transaction.error);
  });
}

function isValidRecord(record) {
  return Boolean(record) && Array.isArray(record.entries) && record.entries.length > 0
    && record.entries.every(entry => Array.isArray(entry.sections))
    && Number.isInteger(record.index) && record.index >= 0 && record.index < record.entries.length;
}

export async function loadPage(id) {
  try {
    const record = await request('readonly', store => store.get(id));
    return isValidRecord(record) ? record : null;
  } catch {
    return null;
  }
}

export async function savePage(id, history) {
  const { sections, meta } = history.entries[history.index];
  const record = structuredClone({ ...history, id, title: pageTitle(sections, meta), updatedAt: new Date().toISOString() });
  try {
    await request('readwrite', store => store.put(record, id));
  } catch {
    // Storage can be unavailable (for example in private browsing); editing still works.
  }
}

export async function deletePage(id) {
  await request('readwrite', store => store.delete(id));
}

// Saves imported content as a new draft, or as the next revision of an existing one so it can be undone.
export async function saveImportedPage(id, { sections, meta, feed }, { append = false } = {}) {
  const entry = { savedAt: new Date().toISOString(), sections, meta: meta ?? null };
  const existing = append ? await loadPage(id) : null;
  const entries = [...(existing ? existing.entries.slice(0, existing.index + 1) : []), entry].slice(-MAX_REVISIONS);
  await savePage(id, { entries, index: entries.length - 1, feed });
}

export async function listPages() {
  try {
    const [keys, records] = await Promise.all([
      request('readonly', store => store.getAllKeys()),
      request('readonly', store => store.getAll()),
    ]);
    return records
      .map((record, index) => ({ record, id: keys[index] }))
      .filter(({ record }) => isValidRecord(record))
      .map(({ record, id }) => {
        const { sections, meta = null } = record.entries[record.index];
        return {
          id,
          title: pageTitle(sections, meta),
          feed: record.feed ?? null,
          meta,
          updatedAt: record.updatedAt ?? record.entries[record.index].savedAt,
          sections,
        };
      })
      .sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)));
  } catch {
    return [];
  }
}
