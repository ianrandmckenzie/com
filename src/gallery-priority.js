export function getPriorityImages(images, limit) {
  return [...images]
    .map(image => ({ image, rect: image.getBoundingClientRect() }))
    .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left)
    .slice(0, limit)
    .map(({ image }) => image);
}

export function loadGalleryImages(images, sources) {
  const tablet = window.matchMedia('(min-width: 768px)');

  const updatePriorities = () => {
    const priority = new Set(getPriorityImages(images, tablet.matches ? 9 : 3));
    for (const image of images) {
      const high = priority.has(image);
      image.fetchPriority = high ? 'high' : 'auto';
      image.loading = high ? 'eager' : 'lazy';
    }
    return priority;
  };

  const priority = updatePriorities();
  for (const image of [...priority, ...images.filter(image => !priority.has(image))]) {
    image.src = sources.get(image);
  }

  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(updatePriorities);
  });
}
