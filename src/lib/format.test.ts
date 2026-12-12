import { describe, expect, it } from "vitest";
import { formatCompact, formatRange } from "./format";
import { DAY_MS } from "./github";

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

describe("formatRange", () => {
  it("names the days within a few months of one year", () => {
    expect(formatRange({ from: day("2024-03-04"), to: day("2024-04-20") }, "date")).toBe(
      "Mar 4 – Apr 20, 2024",
    );
  });

  it("names the months across more of a year", () => {
    expect(formatRange({ from: day("2024-03-04"), to: day("2024-09-20") }, "date")).toBe(
      "Mar – Sep 2024",
    );
  });

  it("names months and years across years", () => {
    expect(formatRange({ from: day("2019-03-10"), to: day("2021-06-02") }, "date")).toBe(
      "Mar 2019 – Jun 2021",
    );
  });

  it("counts days on a timeline from each first star", () => {
    expect(formatRange({ from: 120, to: 1900 }, "age")).toBe("Days 120–1,900");
  });
});

describe("formatCompact", () => {
  // Each pair is a repo's exact star count and the text on its Star button on github.com.
  it.each([
    [20, "20"],
    [999, "999"],
    [1004, "1k"],
    [1050, "1.1k"],
    [1060, "1.1k"],
    [1150, "1.2k"],
    [1951, "2k"],
    [2050, "2.1k"],
    [5569, "5.6k"],
    [9993, "10k"],
    [9999, "10k"],
    [10058, "10.1k"],
    [14758, "14.8k"],
    [99436, "99.4k"],
    [99730, "99.7k"],
    [100456, "100k"],
    [101556, "102k"],
    [143905, "144k"],
    [199352, "199k"],
    [502495, "502k"],
    [566861, "567k"],
  ])("writes %i as GitHub does: %s", (count, text) => {
    expect(formatCompact(count)).toBe(text);
  });

  it("rounds into the next unit", () => {
    expect(formatCompact(99_950)).toBe("100k");
    expect(formatCompact(999_499)).toBe("999k");
    expect(formatCompact(999_500)).toBe("1m");
    expect(formatCompact(1_250_000)).toBe("1.3m");
  });
});

describe("formatRange", () => {
  it("never throws on non-finite bounds", () => {
    expect(formatRange({ from: Infinity, to: -Infinity }, "date")).toBe("");
    expect(formatRange({ from: Number.NaN, to: 20000 }, "age")).toBe("");
  });
});
