import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPriorityImages, loadGalleryImages } from '../src/gallery-priority.js';

test('selects images by visual position rather than DOM order', () => {
  const image = (top, left) => ({ getBoundingClientRect: () => ({ top, left }) });
  const images = [image(0, 0), image(100, 0), image(0, 200), image(100, 200)];

  assert.deepEqual(getPriorityImages(images, 3), [images[0], images[2], images[1]]);
  assert.deepEqual(getPriorityImages(images, 9), [images[0], images[2], images[1], images[3]]);
});

test('sets priority before loading and updates it when the viewport changes', t => {
  const previous = {
    window: globalThis.window,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  t.after(() => Object.assign(globalThis, previous));

  const media = { matches: false };
  let resize;
  globalThis.window = {
    matchMedia: () => media,
    addEventListener: (event, callback) => {
      if (event === 'resize') resize = callback;
    },
  };
  globalThis.requestAnimationFrame = callback => { callback(); return 1; };
  globalThis.cancelAnimationFrame = () => {};

  const requests = [];
  const images = Array.from({ length: 10 }, (_, index) => ({
    getBoundingClientRect: () => ({ top: index % 5, left: index < 5 ? 0 : 100 }),
    set src(value) {
      requests.push({ value, priority: this.fetchPriority, loading: this.loading });
    },
  }));
  const sources = new Map(images.map((image, index) => [image, `${index}.webp`]));

  loadGalleryImages(images, sources);

  assert.deepEqual(requests.slice(0, 3).map(request => request.value), ['0.webp', '5.webp', '1.webp']);
  assert.ok(requests.slice(0, 3).every(request => request.priority === 'high' && request.loading === 'eager'));
  assert.ok(requests.slice(3).every(request => request.priority === 'auto' && request.loading === 'lazy'));

  media.matches = true;
  resize();
  assert.equal(images.filter(image => image.fetchPriority === 'high').length, 9);
  assert.equal(requests.length, 10);
});
