// The chart as drawn, with no interaction: what the page shows under its hover readout, and what the
// link-preview image (`api/og.ts`) renders on the server. Written with `createElement` in a `.ts` file,
// since Vercel's function builder follows a function's imports to `.ts` files only (see AGENTS.md).
import { createElement as h, Fragment, type ReactNode } from "react";
import type { ChartLayout } from "../lib/chart.js";
import { FIGURES_DY, NAME_DY } from "../lib/lettering.js";

/**
 * The ids of a drawing's sketch filter and plot clip, from a prefix unique to the drawing: a page that
 * holds two drawings (the chart and the download's preview) would otherwise resolve both drawings'
 * references to whichever came first.
 */
export const sketchId = (prefix: string) => `${prefix}-sketch`;
const clipId = (prefix: string) => `${prefix}-plot`;

/** The page's colors, as CSS variables on the page or literal colors where no stylesheet reaches. */
export interface ChartInk {
  ink: string;
  page: string;
}

/** The hand-drawn wobble from chart.xkcd: noise displaces every stroke a few pixels. */
const sketch = (id: string, width: number, height: number) =>
  h(
    "filter",
    { id, filterUnits: "userSpaceOnUse", x: -20, y: -20, width: width + 40, height: height + 40 },
    h("feTurbulence", { type: "fractalNoise", baseFrequency: "0.05", result: "noise" }),
    h("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "noise",
      scale: "5",
      xChannelSelector: "R",
      yChannelSelector: "G",
    }),
  );

/** A ring of page colour behind lettering that sits on the lines. */
export const halo = (page: string) => ({
  stroke: page,
  strokeWidth: 5,
  strokeLinejoin: "round" as const,
  paintOrder: "stroke",
});

/**
 * The chart's background, rules, axes, ticks and lines, for an `<svg>` of the layout's size.
 * `children` draw over it in the plot's coordinates. `xTicks` defaults to all of the layout's.
 */
export function ChartDrawing({
  id,
  layout,
  colors,
  xTicks = layout.xTicks,
  children,
}: {
  /** A prefix for the drawing's own element ids, unique on the page (React's `useId`). */
  id: string;
  layout: ChartLayout;
  colors: ChartInk;
  xTicks?: ChartLayout["xTicks"];
  children?: ReactNode;
}) {
  const { width, height, margin, innerW, innerH, size, x, yOf } = layout;
  const text = { fill: colors.ink };
  return h(
    Fragment,
    null,
    h(
      "defs",
      null,
      sketch(sketchId(id), width, height),
      h(
        "clipPath",
        { id: clipId(id) },
        h("rect", { x: -4, y: -margin.top, width: innerW + 8, height: innerH + margin.top + 4 }),
      ),
    ),
    h("rect", { width, height, style: { fill: colors.page } }),
    h(
      "g",
      { transform: `translate(${margin.left},${margin.top})` },
      // A faint rule across the plot at each value, but the axis's own.
      h(
        "g",
        {
          filter: `url(#${sketchId(id)})`,
          fill: "none",
          strokeWidth: 1.5,
          strokeLinecap: "round",
          style: { stroke: colors.ink, opacity: 0.13 },
        },
        layout.yTicks
          .filter((t) => yOf(t.value) < innerH - 2)
          .map((t) => h("path", { key: t.value, d: `M4,${yOf(t.value)}H${innerW}` })),
      ),
      h(
        "g",
        {
          filter: `url(#${sketchId(id)})`,
          fill: "none",
          strokeLinecap: "round",
          style: { stroke: colors.ink },
        },
        h("path", { d: `M0,${-6 - layout.headroom}V${innerH}H${innerW + 6}`, strokeWidth: 3 }),
        // A tick where each label meets its axis.
        h("path", {
          d: [
            ...xTicks.map((t) => `M${x(t.x)},${innerH}V${innerH + 7}`),
            ...layout.yTicks.map((t) => `M-7,${yOf(t.value)}H0`),
          ].join(""),
          strokeWidth: 2.5,
        }),
      ),
      layout.yTicks.map((t) =>
        h(
          "text",
          {
            key: t.value,
            x: -12,
            y: yOf(t.value),
            dy: FIGURES_DY,
            textAnchor: "end",
            fontSize: size.tick,
            style: text,
          },
          t.text,
        ),
      ),
      xTicks.map((t) =>
        h(
          "text",
          {
            key: t.x,
            x: x(t.x),
            y: innerH + 24,
            textAnchor: t.anchor,
            fontSize: size.tick,
            style: text,
          },
          t.label,
        ),
      ),
      h(
        "g",
        { clipPath: `url(#${clipId(id)})` },
        h(
          "g",
          {
            filter: `url(#${sketchId(id)})`,
            fill: "none",
            strokeWidth: 3,
            strokeLinejoin: "round",
            strokeLinecap: "round",
          },
          layout.paths.map((p) => h("path", { key: p.id, d: p.d, style: { stroke: p.color } })),
        ),
      ),
      layout.endLabels.map((l) =>
        h(
          "text",
          {
            key: l.id,
            x: l.x,
            y: l.y,
            dy: NAME_DY,
            fontSize: size.label,
            style: { ...halo(colors.page), fill: l.color },
          },
          l.name,
        ),
      ),
      children,
    ),
  );
}
