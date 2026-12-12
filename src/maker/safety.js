export function safeMediaSource(source) {
  if (typeof source !== 'string' || !source.trim()) return '';
  try {
    const parsed = new URL(source, window.location.origin);
    return ['http:', 'https:'].includes(parsed.protocol) ? source : '';
  } catch {
    return '';
  }
}
