import { FEEDS } from './model.js';

const list = document.querySelector('#feeds-list');

function makeFeedRow(feed) {
  const row = document.createElement('li');
  row.className = 'flex flex-wrap items-center justify-between gap-3 py-4';
  row.dataset.feedId = feed.id;

  const text = document.createElement('div');
  const title = document.createElement('p');
  title.className = 'font-serif text-xl';
  title.textContent = feed.label;
  const details = document.createElement('p');
  details.className = 'text-xs font-mono text-slate-500 dark:text-slate-400';
  details.textContent = `${feed.path} · ${feed.description}`;
  text.append(title, details);

  const link = document.createElement('a');
  link.href = `/maker/page.html?feed=${encodeURIComponent(feed.id)}`;
  link.className = 'rounded-md border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500';
  link.textContent = 'New post +';
  link.setAttribute('aria-label', `New post in ${feed.label}`);

  row.append(text, link);
  return row;
}

list.replaceChildren(...FEEDS.map(makeFeedRow));
