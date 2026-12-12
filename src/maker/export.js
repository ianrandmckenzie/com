import styleGuide from './style-guide.json';
import { findFeed } from './model.js';

export function plainText(runs) {
  return runs.map(run => run.text).join('');
}

export function pageTitle(sections, meta = null) {
  if (meta?.title?.trim()) return meta.title.trim();
  const heading = sections
    .flatMap(section => section.boxes.flatMap(box => box.elements))
    .find(element => element.type === 'h1');
  return (heading?.runs && plainText(heading.runs).trim()) || 'Untitled page';
}

export function normalizeSlug(value) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'new-page';
}

export function downloadPageJson(sections, { feed = null, meta = null, id = null } = {}) {
  const feedConfig = findFeed(feed);
  const title = pageTitle(sections, meta);
  const slug = normalizeSlug(title === 'Untitled page' ? 'New page' : title);
  const output = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    page: {
      ...(id ? { draftId: id } : {}),
      title: title === 'Untitled page' ? 'New page' : title,
      slug,
      target: feedConfig ? 'feed' : 'site-root',
      path: `${feedConfig?.path ?? ''}/${slug}`,
      ...(feedConfig ? { feed: { id: feedConfig.id, label: feedConfig.label, path: feedConfig.path } } : {}),
      ...(feedConfig && meta ? { post: { ...meta, title } } : {}),
      sections: sections.map(section => ({
        type: section.type,
        background: section.background,
        ...(section.type === 'bento' ? { boxCount: section.boxes.length } : { columns: section.columns }),
        boxes: section.boxes.map(box => ({
          elements: box.elements.map(({ id, type, runs, itemRuns, format, src, alt, caption }) => ({
            id,
            type,
            ...(runs ? { text: plainText(runs), runs } : {}),
            ...(itemRuns ? { items: itemRuns.map(plainText), itemRuns } : {}),
            ...(format ? { format } : {}),
            ...(src !== undefined ? { src, alt, caption } : {}),
          })),
        })),
      })),
    },
    styleGuide,
  };

  const blob = new Blob([`${JSON.stringify(output, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return slug;
}
