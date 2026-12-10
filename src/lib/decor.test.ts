import { describe, expect, it } from "vitest";
import { LARGE, layoutChart, prepareSeries, type ChartOptions } from "./chart";
import { chartDecor, milestoneBy } from "./decor";
import type { Look } from "./view";

const measure = (text: string, size: number) => text.length * size * 0.6;

// One repo that gains 100 stars a day for 400 days from day 19000, so it reaches 10,000 on day 19099;
// and one that starts at 30,000.
const chart: ChartOptions = {
  series: [
    {
      id: "a/one",
      label: "a/one",
      color: "#da3380",
      history: { start: 19000, daily: Array(400).fill(100) },
    },
    {
      id: "b/two",
      label: "b/two",
      color: "#1e72e4",
      history: { start: 19000, daily: [30000, ...Array(399).fill(10)] },
    },
  ],
  align: "date",
  domain: [19000, 19399],
  zoomed: false,
};
const prepared = prepareSeries(chart.series, chart.align);
const layout = layoutChart(chart, prepared, { width: 600, height: 340, size: LARGE, measure });
const decor = (look: Partial<Look>) =>
  chartDecor(
    layout,
    prepared,
    { stardust: true, sky: "page", milestones: false, ...look },
    { measure },
  );

describe("chartDecor", () => {
  it("marks the first day a repo reached each round count, and none it had passed before its history starts", () => {
    const { milestones } = decor({ milestones: true });
    const one = milestones.filter((m) => m.id === "a/one");
    expect(one.find((m) => m.value === 10000)?.day).toBe(19099);
    expect(milestones.filter((m) => m.id === "b/two" && m.value <= 30000)).toEqual([]);
  });

  it("draws the same decor every time, so the page and its images agree", () => {
    const look = { milestones: true, sky: "night" } as const;
    expect(decor(look)).toEqual(decor(look));
    expect(decor(look).motes.length).toBeGreaterThan(0);
  });

  it("leaves out what the look doesn't ask for", () => {
    const plain = decor({ stardust: false });
    expect(plain.motes).toEqual([]);
    expect(plain.milestones).toEqual([]);
    expect(plain.panel).toBeNull();
    expect(plain.skyStars).toEqual([]);
  });
});

describe("milestoneBy", () => {
  it("names the latest milestone reached on or before the day, never one still ahead", () => {
    const { milestones } = decor({ milestones: true });
    const first = milestones.reduce((a, b) => (a.day <= b.day ? a : b));
    expect(milestoneBy(milestones, first.day - 1)).toBeNull();
    expect(milestoneBy(milestones, first.day)).toBe(first);
    const later = milestoneBy(milestones, 19250);
    expect(later!.day).toBeLessThanOrEqual(19250);
    expect(milestones.every((m) => m.day > 19250 || m.day <= later!.day)).toBe(true);
  });
});
