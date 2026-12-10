import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { ChartOptions } from "../lib/chart";
import { DARK } from "../lib/palette";
import { ShareCard } from "./ShareCard";

const fonts = {
  chart: (t: string, s: number) => t.length * s * 0.6,
  wordmark: (t: string, s: number) => t.length * s * 0.6,
};
const chart: ChartOptions = {
  series: [
    {
      id: "a/one",
      label: "a/one",
      color: "#f0603f",
      history: { start: 19000, daily: Array(400).fill(3) },
    },
    {
      id: "b/two",
      label: "b/two",
      color: "#3fb2ee",
      history: { start: 19100, daily: Array(300).fill(5) },
    },
  ],
  align: "date",
  domain: [19000, 19399],
  zoomed: false,
};

it("gives two images on one page ids of their own, so neither draws with the other's filters or clip", () => {
  const html = renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      createElement(ShareCard, { chart, fonts }),
      createElement(ShareCard, {
        chart,
        fonts,
        pxWidth: 1200,
        pxHeight: 1200,
        look: { stardust: false, sky: "night", milestones: false },
        palette: DARK,
      }),
    ),
  );
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(ids.length).toBeGreaterThan(2);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, ref] of html.matchAll(/url\(#([^)]+)\)/g)) {
    expect(ids).toContain(ref);
  }
});
