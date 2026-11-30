import { describe, expect, it } from "vitest";
import { DAY_MS } from "./github";
import { bucketAt, bucketize, cumulative, forecast, logTicks, statsFor } from "./history";

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

// Thu Oct 29 through Tue Nov 10, 2026: 13 days.
const history = { start: day("2026-10-29"), daily: [2, 0, 1, 0, 0, 5, 0, 0, 3, 0, 0, 1, 4] };

describe("cumulative", () => {
  it("runs a total", () => {
    expect(cumulative([1, 0, 2, 3])).toEqual([1, 1, 3, 6]);
  });
});

describe("bucketize", () => {
  it("sums calendar weeks starting Sunday and flags partial ends", () => {
    expect(bucketize(history, "week", "date")).toEqual([
      { x: day("2026-10-25"), end: day("2026-11-01"), value: 3, partial: true },
      { x: day("2026-11-01"), end: day("2026-11-08"), value: 8, partial: false },
      { x: day("2026-11-08"), end: day("2026-11-15"), value: 5, partial: true },
    ]);
  });

  it("sums calendar months", () => {
    const months = bucketize(history, "month", "date");
    expect(months.map((b) => [b.x, b.value])).toEqual([
      [day("2026-10-01"), 3],
      [day("2026-11-01"), 13],
    ]);
  });

  it("counts age buckets from the first star", () => {
    const weeks = bucketize(history, "week", "age");
    expect(weeks.map((b) => [b.x, b.value, b.partial])).toEqual([
      [0, 8, false],
      [7, 8, true],
    ]);
  });

  it("agrees with bucketAt", () => {
    expect(bucketAt(day("2026-11-04"), "week", "date")).toEqual([
      day("2026-11-01"),
      day("2026-11-08"),
    ]);
    expect(bucketAt(9, "week", "age")).toEqual([7, 14]);
  });
});

describe("statsFor", () => {
  it("covers the whole history", () => {
    expect(statsFor(history, -Infinity, Infinity)).toEqual({
      total: 16,
      gained: 16,
      days: 13,
      perDay: 16 / 13,
      best: { day: day("2026-11-03"), count: 5 },
      activeShare: 6 / 13,
    });
  });

  it("covers a window and counts the total at its end", () => {
    const stats = statsFor(history, day("2026-11-01"), day("2026-11-07"));
    expect(stats).toMatchObject({ total: 11, gained: 8, days: 7, activeShare: 2 / 7 });
  });

  it("is empty before the first star", () => {
    expect(statsFor(history, day("2026-01-01"), day("2026-02-01"))).toMatchObject({
      total: 0,
      gained: 0,
      best: null,
    });
  });
});

describe("forecast", () => {
  it("extends a steady rate", () => {
    const steady = { start: 0, daily: Array.from({ length: 100 }, () => 10) };
    const result = forecast(steady, 30, 90)!;
    expect(result.slope).toBeCloseTo(10);
    expect(result.from).toEqual({ day: 99, value: 1000 });
    expect(result.to).toEqual({ day: 189, value: 1900 });
  });

  it("needs two days", () => {
    expect(forecast({ start: 0, daily: [3] }, 30, 90)).toBeNull();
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
