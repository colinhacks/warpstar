import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHART_BOX,
  chartSize,
  dateTicks,
  LARGE,
  layoutChart,
  prepareSeries,
  labelLeft,
  viewDomain,
  type ChartOptions,
} from "./chart";
import { DAY_MS } from "./github";

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const labels = (from: string, to: string, count: number) =>
  dateTicks(day(from), day(to), count).map((t) => t.label);

describe("dateTicks", () => {
  it("labels years by themselves", () => {
    expect(labels("2020-03-07", "2026-12-04", 8)).toEqual([
      "2021",
      "2022",
      "2023",
      "2024",
      "2025",
      "2026",
    ]);
  });

  it("ticks years on a narrow chart, where two ticks could have met as one", () => {
    expect(labels("2020-03-07", "2026-12-04", 2)).toEqual(["2022", "2024", "2026"]);
  });

  it("gives months their year on the first tick and each January", () => {
    expect(labels("2025-09-12", "2026-03-20", 7)).toEqual([
      "Oct 2025",
      "Nov",
      "Dec",
      "2026",
      "Feb",
      "Mar",
    ]);
  });

  it("gives days their year on the first tick and where it changes", () => {
    expect(labels("2025-12-20", "2026-01-10", 4)).toEqual([
      "Dec 21, 2025",
      "Dec 28",
      "Jan 4, 2026",
    ]);
  });

  it("ticks whole days across a span of a few days", () => {
    const ticks = dateTicks(day("2026-11-30"), day("2026-12-03"), 8);
    expect(ticks.map((t) => t.x)).toEqual([
      day("2026-11-30"),
      day("2026-12-01"),
      day("2026-12-02"),
      day("2026-12-03"),
    ]);
    expect(ticks[0]!.label).toBe("Nov 30, 2026");
  });
});

describe("layoutChart's date axis", () => {
  // About as wide as the handwriting's letters.
  const measure = (text: string, size: number) => text.length * size * 0.55;
  const from = day("2025-04-01");
  const to = day("2025-09-30");
  const chart: ChartOptions = {
    series: [
      {
        id: "a",
        label: "owner/a",
        color: "red",
        history: { start: from, daily: Array.from({ length: to - from + 1 }, () => 1) },
      },
    ],
    align: "date",
    domain: [from, to],
    zoomed: true,
  };

  it.each([300, 480, 900])("keeps labels apart and the year on the first, at %ipx", (width) => {
    const layout = layoutChart(chart, prepareSeries(chart.series, "date"), {
      width,
      height: 300,
      size: LARGE,
      measure,
    });
    const spans = layout.xTicks.map((t) => {
      const px = layout.x(t.x);
      const w = measure(t.label, LARGE.tick);
      const left = labelLeft(px, w, t.anchor);
      return [left, left + w] as const;
    });
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i]![0]).toBeGreaterThan(spans[i - 1]![1]);
    }
    expect(layout.xTicks[0]!.label).toMatch(/2025/);
  });
});

describe("chartSize", () => {
  it("matches the chart's box in index.css, which the loader fills", () => {
    const css = readFileSync("src/index.css", "utf8");
    const { framedFrom, min, max } = CHART_BOX;
    expect(css).toContain(`height: clamp(${min}px, 100cqw, ${max}px);`);
    expect(css).toContain(`@container chart (min-width: ${framedFrom}px)`);
    expect(chartSize(390).height).toBe(390);
    expect(chartSize(200).height).toBe(min);
  });
});

describe("viewDomain", () => {
  it("returns null when there are no histories yet, even with a zoomed range", () => {
    expect(viewDomain([], "date", null)).toBeNull();
    expect(viewDomain([], "date", { from: 20000, to: 20100 })).toBeNull();
    expect(viewDomain([], "age", { from: 0, to: 365 })).toBeNull();
  });
});
