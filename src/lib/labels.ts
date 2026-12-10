/**
 * Spreads labels apart vertically so none sits closer than `gap` to the next, keeping them all inside
 * [min, max] and in their order. Crowded labels move apart around the middle of where they want to
 * be, half up and half down, as least squares places them, rather than all pushed down from the top
 * one. Returns the new positions in the input's order.
 */
export const spreadLabels = (ys: number[], gap: number, min: number, max: number): number[] => {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  // With the k-th label's wanted y less k gaps, "at least `gap` apart" becomes "in order", which
  // pooling adjacent violators solves: a run that would cross sits at its members' mean.
  const runs: Array<{ sum: number; count: number }> = [];
  order.forEach((label, k) => {
    runs.push({ sum: label.y - k * gap, count: 1 });
    while (runs.length > 1) {
      const last = runs.at(-1)!;
      const prev = runs.at(-2)!;
      if (prev.sum / prev.count <= last.sum / last.count) {
        break;
      }
      prev.sum += last.sum;
      prev.count += last.count;
      runs.pop();
    }
  });
  // The bounds hold the first label at `min` and the last at `max`, the bottom edge winning when
  // they can't both.
  const top = max - (order.length - 1) * gap;
  const result = Array.from<number>({ length: ys.length });
  let k = 0;
  for (const run of runs) {
    const z = Math.min(top, Math.max(min, run.sum / run.count));
    for (let n = 0; n < run.count; n++, k++) {
      result[order[k]!.i] = z + k * gap;
    }
  }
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
