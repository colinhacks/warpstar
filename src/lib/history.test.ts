import { describe, expect, it } from "vitest";
import { cumulative, logTicks } from "./history";

describe("cumulative", () => {
  it("runs a total", () => {
    expect(cumulative([1, 0, 2, 3])).toEqual([1, 1, 3, 6]);
  });
});

describe("logTicks", () => {
  it.each([
    [35_000, 300_000, [50_000, 100_000, 200_000]],
    [1, 1_000_000, [1, 10, 100, 1000, 10_000, 100_000, 1_000_000]],
    [1400, 1500, [1400, 1420, 1440, 1460, 1480, 1500]],
    [3000, 4000, [3000, 3200, 3400, 3600, 3800, 4000]],
    [150, 180, [150, 160, 170, 180]],
  ])("labels %d to %d", (lo, hi, expected) => {
    expect(logTicks(lo, hi)).toEqual(expected);
  });
});
