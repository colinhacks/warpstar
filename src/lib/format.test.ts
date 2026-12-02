import { describe, expect, it } from "vitest";
import { formatRange } from "./format";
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
