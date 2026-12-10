import { describe, expect, it } from "vitest";
import { legendGrid } from "./legend";

describe("legendGrid", () => {
  it("puts items that fit side by side in one row", () => {
    expect(legendGrid([100, 50, 80], 400, 10)).toEqual({
      cells: [
        { row: 0, x: 0 },
        { row: 0, x: 110 },
        { row: 0, x: 170 },
      ],
      rows: 1,
      width: 250,
    });
  });

  it("sets four that need two rows two over two, in columns as wide as their widest item", () => {
    expect(legendGrid([200, 120, 180, 90], 500, 20)).toEqual({
      cells: [
        { row: 0, x: 0 },
        { row: 0, x: 220 },
        { row: 1, x: 0 },
        { row: 1, x: 220 },
      ],
      rows: 2,
      width: 340,
    });
  });

  it("splits five as three over two, the two centered under the three", () => {
    const { cells, rows, width } = legendGrid([100, 100, 100, 100, 100], 350, 20);
    expect(rows).toBe(2);
    expect(width).toBe(340);
    expect(cells).toEqual([
      { row: 0, x: 0 },
      { row: 0, x: 120 },
      { row: 0, x: 240 },
      { row: 1, x: 60 },
      { row: 1, x: 180 },
    ]);
  });

  it("takes as many rows as it needs, and one column for an item wider than the room", () => {
    expect(legendGrid([100, 100, 100, 100, 100, 100], 250, 20).rows).toBe(3);
    expect(legendGrid([300, 100], 250, 20)).toMatchObject({ rows: 2, width: 300 });
  });
});
