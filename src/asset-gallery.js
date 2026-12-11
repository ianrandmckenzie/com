import { loadGalleryImages } from './gallery-priority.js';

const category = new URLSearchParams(window.location.search).get('category') || (window.location.pathname.split('/').pop() || '2d').replace(/\.html$/, '');
const gallery = document.querySelector('#asset-gallery');
const empty = document.querySelector('#asset-empty');
const style = document.createElement('style');
style.textContent = `#asset-gallery img{filter:grayscale(1);transition:filter 250ms ease,transform 250ms ease}#asset-gallery figure:hover img,#asset-gallery figure:focus-within img{filter:grayscale(0)}#asset-gallery figure:hover img{transform:scale(1.015)}#asset-lightbox[hidden]{display:none}#asset-lightbox-image.is-portrait{max-width:min(100%,32rem)}@media(prefers-reduced-motion:reduce){#asset-gallery img{transition:none}}`;
document.head.append(style);

const lightbox = document.createElement('div');
lightbox.id = 'asset-lightbox';
lightbox.hidden = true;
lightbox.className = 'fixed inset-0 z-[100] bg-black/95 p-4 sm:p-8 flex items-center justify-center';
lightbox.setAttribute('role', 'dialog');
lightbox.setAttribute('aria-modal', 'true');
lightbox.innerHTML = '<button type="button" class="absolute top-4 right-4 text-2xl text-slate-300 hover:text-white p-2" aria-label="Close asset">&times;</button><div class="w-full max-w-6xl h-full flex flex-col items-center justify-center gap-5"><div class="min-h-0 flex-1 w-full flex items-center justify-center"><img class="block max-h-full max-w-full object-contain" alt=""></div><div class="w-full max-w-3xl h-20 shrink-0 flex items-center gap-4"><button type="button" class="asset-previous shrink-0 h-12 w-12 rounded-full border border-slate-700 text-xl text-slate-300 hover:border-slate-400 hover:text-white" aria-label="Previous asset">&larr;</button><p class="asset-description h-20 flex-1 overflow-y-auto flex items-center justify-center text-center text-sm leading-relaxed text-slate-300 px-3"></p><button type="button" class="asset-next shrink-0 h-12 w-12 rounded-full border border-slate-700 text-xl text-slate-300 hover:border-slate-400 hover:text-white" aria-label="Next asset">&rarr;</button></div></div>';
document.body.append(lightbox);

const lightboxImage = lightbox.querySelector('img');
const description = lightbox.querySelector('.asset-description');
const close = lightbox.querySelector('button');
const previous = lightbox.querySelector('.asset-previous');
const next = lightbox.querySelector('.asset-next');
let items = [];
let current = 0;

const show = index => {
  current = (index + items.length) % items.length;
  const item = items[current];
  lightboxImage.classList.remove('is-portrait');
  lightboxImage.src = item.gif || item.path;
  lightboxImage.alt = item.alt;
  lightboxImage.onload = () => lightboxImage.classList.toggle('is-portrait', lightboxImage.naturalHeight > lightboxImage.naturalWidth);
  description.textContent = item.alt;
  previous.disabled = items.length < 2;
  next.disabled = items.length < 2;
};
const open = index => { show(index); lightbox.hidden = false; document.body.style.overflow = 'hidden'; close.focus(); };
const dismiss = () => { lightbox.hidden = true; document.body.style.overflow = ''; };
previous.addEventListener('click', () => show(current - 1));
next.addEventListener('click', () => show(current + 1));
close.addEventListener('click', dismiss);
lightbox.addEventListener('click', event => { if (event.target === lightbox) dismiss(); });
document.addEventListener('keydown', event => { if (lightbox.hidden) return; if (event.key === 'Escape') dismiss(); if (event.key === 'ArrowLeft') show(current - 1); if (event.key === 'ArrowRight') show(current + 1); });

const loadGif = image => {
  if (image.dataset.gif) image.src = image.dataset.gif;
};
const restoreWebp = image => {
  if (image.dataset.webp) image.src = image.dataset.webp;
};

(async () => {
  try {
    const response = await fetch(`/${category}/manifest.json`);
    if (!response.ok) throw new Error(`Asset manifest request failed: ${response.status}`);
    items = (await response.json()).filter(item => item.type === 'image');
    if (!items.length) { empty.classList.remove('hidden'); return; }
    const invalid = items.find(item => !Number.isInteger(item.width) || item.width <= 0 || !Number.isInteger(item.height) || item.height <= 0);
    if (invalid) throw new Error(`Missing image dimensions in gallery manifest: ${invalid.path}`);
    const images = [];
    const sources = new Map();
    items.forEach((item, index) => {
      const frame = document.createElement('figure');
      frame.className = category === '3d'
        ? 'aspect-square overflow-hidden rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center'
        : 'mb-4 break-inside-avoid overflow-hidden rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800';
      const image = document.createElement('img');
      image.className = category === '3d'
        ? 'block w-full h-full object-contain cursor-zoom-in'
        : 'block w-full h-auto cursor-zoom-in';
      image.alt = item.alt;
      image.dataset.webp = item.path;
      image.width = item.width;
      image.height = item.height;
      image.decoding = 'async';
      image.tabIndex = 0;
      if (item.gif) image.dataset.gif = item.gif;
      image.addEventListener('mouseenter', () => loadGif(image));
      image.addEventListener('mouseleave', () => restoreWebp(image));
      image.addEventListener('focus', () => loadGif(image));
      image.addEventListener('blur', () => restoreWebp(image));
      image.addEventListener('click', () => { loadGif(image); open(index); });
      image.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); loadGif(image); open(index); } });
      frame.append(image);
      gallery.append(frame);
      images.push(image);
      sources.set(image, item.path);
    });
    loadGalleryImages(images, sources);
  } catch (error) {
    console.error(error);
    empty.textContent = 'This gallery could not be loaded.';
    empty.classList.remove('hidden');
  }
})();
