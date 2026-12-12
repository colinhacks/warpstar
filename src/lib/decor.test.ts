import { describe, expect, it } from "vitest";
import { LARGE, layoutChart, prepareSeries, type ChartOptions } from "./chart";
import { chartDecor } from "./decor";
import type { Look } from "./view";

const measure = (text: string, size: number) => text.length * size * 0.6;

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
  chartDecor(layout, prepared, { stardust: true, theme: "midnight", ...look });

describe("chartDecor", () => {
  it("draws the same decor every time, so the page and its images agree", () => {
    const look = { theme: "dusk" } as const;
    expect(decor(look)).toEqual(decor(look));
    expect(decor(look).motes.length).toBeGreaterThan(0);
    expect(decor(look).skyStars.length).toBeGreaterThan(0);
  });

  it("leaves out what the look doesn't ask for", () => {
    const plain = decor({ stardust: false });
    expect(plain.motes).toEqual([]);
    expect(plain.panel).toBeNull();
    expect(plain.skyStars).toEqual([]);
  });

  it("draws an image on its theme's sky, and puts the night's stars in Dusk's", () => {
    const backdrop = { x: 40, y: 30, width: 700, height: 420 };
    const on = (theme: Look["theme"]) =>
      chartDecor(layout, prepared, { stardust: false, theme }, { backdrop });
    expect(on("midnight").panel).toBeNull();
    expect(on("sunny").panel).toEqual({ x: -40, y: -30, w: 700, h: 420 });
    expect(on("sunny").skyStars).toEqual([]);
    expect(on("dusk").skyStars.length).toBeGreaterThan(0);
  });
});
