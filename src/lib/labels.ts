/**
 * Spreads labels apart vertically so none sits closer than `gap` to the next, moving each as little
 * as it can and keeping them all inside [min, max]. Returns the new positions in the input's order.
 */
export const spreadLabels = (ys: number[], gap: number, min: number, max: number): number[] => {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const placed = order.map((label) => Math.min(max, Math.max(min, label.y)));
  // Push down past each neighbour above, then pull back up from the bottom edge.
  for (let k = 1; k < placed.length; k++) {
    placed[k] = Math.max(placed[k] as number, (placed[k - 1] as number) + gap);
  }
  for (let k = placed.length - 1; k >= 0; k--) {
    const limit = k === placed.length - 1 ? max : (placed[k + 1] as number) - gap;
    placed[k] = Math.min(placed[k] as number, limit);
  }
  const result = Array.from<number>({ length: ys.length });
  order.forEach((label, k) => {
    result[label.i] = placed[k] as number;
  });
  return result;
};

/** Short names for the chart's labels: the repo's name, or `owner/name` where two names clash. */
export const shortNames = (fullNames: string[]) => {
  const names = fullNames.map((full) => full.split("/")[1] ?? full);
  return fullNames.map((full, i) =>
    names.filter((n) => n.toLowerCase() === names[i]?.toLowerCase()).length > 1
      ? full
      : (names[i] as string),
  );
};
