// At 36 degrees vertical FOV the far edge of a spine is within six
// pitches per unit of aspect ratio. Keep extra neighbours for motion and shadows.
export function shelfWindow(count: number, center: number, aspect: number) {
  const radius = Math.ceil(6 * aspect) + 3;
  const index = Math.max(0, Math.min(count - 1, Math.round(center)));
  return { start: Math.max(0, index - radius), end: Math.min(count, index + radius + 1) };
}

// Only the two books straddling the slider can expand beyond the spine pitch.
// Compute their contributions directly instead of walking every preceding book.
export function shelfOffset(index: number, lower: number, fraction: number,
  pitch: number, lowerExtra: number, upperExtra: number) {
  const separation = pitch + (lowerExtra + upperExtra) * 0.5;
  const anchor = fraction * separation;
  if (index === lower) return -anchor;
  if (index < lower) return (index - lower) * pitch - lowerExtra * 0.5 - anchor;
  return separation - anchor + (index - lower - 1) * pitch +
    (index > lower + 1 ? upperExtra * 0.5 : 0);
}
