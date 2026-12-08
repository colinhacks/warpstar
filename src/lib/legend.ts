/** A legend laid out as a grid: each item's row and its left edge from the grid's, and the grid's width. */
export interface LegendGrid {
  cells: Array<{ row: number; x: number }>;
  rows: number;
  width: number;
}

const grid = (widths: number[], columns: number, gap: number): LegendGrid => {
  const columnWidths = Array.from({ length: columns }, (_, c) =>
    Math.max(0, ...widths.filter((_, i) => i % columns === c)),
  );
  const lefts = columnWidths.map((_, c) =>
    columnWidths.slice(0, c).reduce((sum, w) => sum + w + gap, 0),
  );
  return {
    cells: widths.map((_, i) => ({
      row: Math.floor(i / columns),
      x: lefts[i % columns] as number,
    })),
    rows: Math.ceil(widths.length / columns),
    width: columnWidths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, columns - 1),
  };
};

/**
 * Lays a legend's items out in rows across `room`, in order, each column as wide as its widest item:
 * as few rows as fit, holding as even a share of the items as they can, so four that need two rows sit
 * two over two rather than three over one.
 */
export const legendGrid = (widths: number[], room: number, gap: number): LegendGrid => {
  for (let columns = widths.length; columns > 1; columns--) {
    const balanced = grid(
      widths,
      Math.ceil(widths.length / Math.ceil(widths.length / columns)),
      gap,
    );
    if (balanced.width <= room) {
      return balanced;
    }
    const full = grid(widths, columns, gap);
    if (full.width <= room) {
      return full;
    }
  }
  return grid(widths, 1, gap);
};
