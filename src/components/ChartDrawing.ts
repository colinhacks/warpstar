// The chart as drawn, with no interaction: what the page shows under its hover readout, and what the
// link-preview image (`api/og.ts`) renders on the server. Each repo is a shooting star: its line is
// the trail behind it, gathering strength toward its last day, where it ends in the logo's star.
// Everything here is plain SVG resvg renders too: userSpaceOnUse gradients, paths, text and blurs.
// Written with `createElement` in a `.ts` file, since Vercel's function builder follows a function's
// imports to `.ts` files only (see AGENTS.md).
import { createElement as h, Fragment, type ReactNode } from "react";
import type { ChartLayout } from "../lib/chart.js";
import {
  MILESTONE_LABEL,
  PANEL_BELOW,
  trailFloor,
  trailStrength,
  type Decor,
  type Panel,
} from "../lib/decor.js";
import { FIGURES_DY, NAME_DY } from "../lib/lettering.js";
import { mix, type ChartInk } from "../lib/palette.js";

/** The logo's star (`public/favicon.svg`), its middle at 32.2,32.2 and its points about 22.5 out. */
const STAR_PATH =
  "M32.55,13 Q34.35,10.12 35.52,13.32 L38.77,22.2 Q39.49,24.18 41.53,24.69 L50.71,26.99 Q54.01,27.82 51.33,29.92 L43.88,35.76 Q42.23,37.06 42.37,39.15 L43.02,48.59 Q43.25,51.99 40.43,50.09 L32.57,44.81 Q30.83,43.64 28.88,44.42 L20.1,47.95 Q16.94,49.22 17.88,45.95 L20.47,36.85 Q21.04,34.83 19.7,33.22 L13.63,25.96 Q11.45,23.35 14.84,23.22 L24.3,22.88 Q26.4,22.8 27.52,21.02 Z";

/** The star that ends a line, and a milestone's, in the chart's units. */
export const STAR_R = 7.2;
export const MILESTONE_R = 4.4;

type Attrs = Record<string, unknown>;

/**
 * The logo's star with its middle at `x`,`y` and its points `r` out. A `strokeWidth` in `attrs` is in
 * the chart's units.
 */
export const star = (key: string, x: number, y: number, r: number, attrs: Attrs = {}) => {
  const k = r / 22.5;
  const width = attrs.strokeWidth as number | undefined;
  return h("path", {
    key,
    d: STAR_PATH,
    transform: `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${k.toFixed(4)}) translate(-32.2,-32.2)`,
    ...attrs,
    ...(width === undefined ? {} : { strokeWidth: width / k }),
  });
};

/** A four-point glint with its middle at `x`,`y` and its points `r` out. */
const sparkle = (x: number, y: number, r: number) => {
  const q = r * 0.16;
  const at = (a: number, b: number) => `${a.toFixed(1)},${b.toFixed(1)}`;
  return `M${at(x, y - r)}Q${at(x + q, y - q)} ${at(x + r, y)}Q${at(x + q, y + q)} ${at(x, y + r)}Q${at(x - q, y + q)} ${at(x - r, y)}Q${at(x - q, y - q)} ${at(x, y - r)}Z`;
};

const STOPS = [0, 0.2, 0.4, 0.6, 0.8, 1];

/**
 * A trail's stroke from `from` to `to` along x: `color` mixed into `ground`, from `floor` to full.
 * Each stop is a solid color, so no rule shows through a trail.
 */
export const trailGradient = (
  id: string,
  from: number,
  to: number,
  color: string,
  ground: string,
  floor: number,
) =>
  h(
    "linearGradient",
    {
      key: id,
      id,
      gradientUnits: "userSpaceOnUse",
      x1: from.toFixed(1),
      y1: 0,
      x2: Math.max(from + 1, to).toFixed(1),
      y2: 0,
    },
    STOPS.map((t) =>
      h("stop", { key: t, offset: t, stopColor: mix(color, ground, trailStrength(t, floor)) }),
    ),
  );

/** A ring of the ground's colour behind lettering that sits on the lines. */
export const halo = (ground: string, width = 4) => ({
  stroke: ground,
  strokeWidth: width,
  strokeLinejoin: "round" as const,
  paintOrder: "stroke",
});

/** The ids of a drawing's own elements, from a prefix unique to the drawing (React's `useId`). */
const ids = (prefix: string) => ({
  clip: `${prefix}-plot`,
  sky: `${prefix}-sky`,
  glow: `${prefix}-glow`,
  halo: `${prefix}-halo`,
  trail: (i: number) => `${prefix}-trail-${i}`,
});

/** The x labels' middle, under the axis or the night sky's panel. */
export const xLabelY = (layout: ChartLayout, decor: Decor) =>
  layout.innerH + (decor.panel && !decor.panel.whole ? PANEL_BELOW + 17 : 19);

/** The inks lettering takes where it sits: on the page, or with the whole image a night sky, on it. */
export const letteringInk = (colors: ChartInk, panel: Panel | null) =>
  panel?.whole && colors.night
    ? { ink: colors.night.ink, quiet: colors.night.ink2, ground: colors.night.mid }
    : { ink: colors.ink, quiet: colors.ink3, ground: colors.page };

const skyGradient = (id: string, colors: ChartInk) =>
  h(
    "linearGradient",
    { id, x1: 0, y1: 0, x2: 0, y2: 1 },
    h("stop", { offset: 0, stopColor: colors.night!.top }),
    h("stop", { offset: 0.62, stopColor: colors.night!.mid }),
    h("stop", { offset: 1, stopColor: colors.night!.bottom }),
  );

/**
 * The chart's ground, rules, axis, ticks, trails and stars, for an `<svg>` of the layout's size, and
 * what `decor` adds: stardust, milestones, a night sky. `children` draw over it in the plot's
 * coordinates. `xTicks` defaults to all of the layout's.
 */
export function ChartDrawing({
  id,
  layout,
  decor,
  colors,
  xTicks = layout.xTicks,
  children,
}: {
  id: string;
  layout: ChartLayout;
  decor: Decor;
  colors: ChartInk;
  xTicks?: ChartLayout["xTicks"];
  children?: ReactNode;
}) {
  const { width, height, margin, innerW, innerH, size, x, yOf } = layout;
  const { look, panel } = decor;
  const night = panel ? colors.night : null;
  const ground = colors.ground;
  const glow = colors.glow;
  const floor = trailFloor(look, glow);
  const stardust = look.stardust;
  const id_ = ids(id);
  const lettering = letteringInk(colors, panel);
  const trails = layout.paths.filter((p) => p.points.length > 0);
  const tips = trails.flatMap((p) => (p.tip ? [{ ...p.tip, id: p.id, color: p.color }] : []));
  // Room on every side for a blur to spread into, in the plot's coordinates.
  const blurBox = {
    filterUnits: "userSpaceOnUse",
    x: -margin.left - 40,
    y: -margin.top - 40,
    width: width + 80,
    height: height + 80,
  };
  const trailWidth = night ? 1.75 : stardust ? 1.3 : 1.6;
  const glowOpacity = night ? 0.78 : stardust ? 0.52 : 0.75;
  const rules = layout.yTicks.filter((t) => yOf(t.value) < innerH - 2);
  const yLabelX = panel && !panel.whole ? panel.x - 8 : -10;
  const tickTop = panel && !panel.whole ? innerH + PANEL_BELOW + 1 : innerH + 1;

  const dust = decor.motes.map((m, i) => {
    const color = m.bright && glow ? mix(m.color, "#ffffff", 0.58) : m.color;
    return m.sparkle
      ? h("path", { key: i, d: sparkle(m.x, m.y, m.r), fill: color, fillOpacity: m.opacity })
      : h("circle", {
          key: i,
          cx: m.x.toFixed(1),
          cy: m.y.toFixed(1),
          r: m.r.toFixed(2),
          fill: color,
          fillOpacity: m.opacity,
        });
  });

  const milestones = decor.milestones.flatMap((m) => {
    const color = mix(m.color, ground, Math.max(0.68, trailStrength(m.t, floor)));
    const key = `${m.id}-${m.value}`;
    const knockout = {
      fill: ground,
      stroke: ground,
      strokeWidth: glow ? 2.3 : 3,
      strokeLinejoin: "round",
    };
    return [
      ...(glow
        ? [
            star(`${key}-glow`, m.x, m.y, MILESTONE_R * 1.45, {
              fill: color,
              opacity: 0.45,
              filter: `url(#${id_.glow})`,
            }),
          ]
        : []),
      star(`${key}-ko`, m.x, m.y, MILESTONE_R, knockout),
      star(key, m.x, m.y, MILESTONE_R, { fill: color }),
    ];
  });

  // On a light ground a star is cut out of the line under it and casts the logo's shadow; on a dark
  // one it glows.
  const stars = tips.flatMap((t) =>
    glow
      ? [
          star(`${t.id}-halo`, t.x, t.y, STAR_R * (night ? 1.55 : 1.4), {
            fill: t.color,
            opacity: night ? 0.72 : 0.7,
            filter: `url(#${id_.halo})`,
          }),
          star(t.id, t.x, t.y, STAR_R, { fill: t.color }),
        ]
      : [
          star(`${t.id}-ko`, t.x, t.y, STAR_R, {
            fill: ground,
            stroke: ground,
            strokeWidth: 3,
            strokeLinejoin: "round",
          }),
          star(`${t.id}-shadow`, t.x, t.y + STAR_R * 0.12, STAR_R, {
            fill: mix(t.color, "#000000", 0.7),
            opacity: 0.35,
          }),
          star(t.id, t.x, t.y, STAR_R, { fill: t.color }),
        ],
  );

  return h(
    Fragment,
    null,
    h(
      "defs",
      null,
      trails.map((p, i) =>
        trailGradient(
          id_.trail(i),
          (p.points[0] as { x: number }).x,
          p.tip ? p.tip.x : innerW,
          p.color,
          ground,
          floor,
        ),
      ),
      night && skyGradient(id_.sky, colors),
      glow &&
        h(
          "filter",
          { id: id_.glow, ...blurBox },
          h("feGaussianBlur", { stdDeviation: decor.narrow ? 2 : 2.2 }),
        ),
      glow &&
        h(
          "filter",
          { id: id_.halo, ...blurBox },
          h("feGaussianBlur", { stdDeviation: STAR_R * 0.75 }),
        ),
      h(
        "clipPath",
        { id: id_.clip },
        panel && !panel.whole
          ? h("rect", { x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: panel.rx })
          : h("rect", {
              x: -4,
              y: -margin.top,
              width: innerW + 10,
              height: innerH + margin.top + 4,
            }),
      ),
    ),
    h("rect", { width, height, fill: colors.page }),
    h(
      "g",
      { transform: `translate(${margin.left},${margin.top})` },
      panel &&
        h("rect", {
          x: panel.x,
          y: panel.y,
          width: panel.w,
          height: panel.h,
          rx: panel.rx,
          fill: `url(#${id_.sky})`,
        }),
      decor.skyStars.map((s, i) =>
        h("circle", {
          key: i,
          cx: s.x.toFixed(1),
          cy: s.y.toFixed(1),
          r: s.r.toFixed(2),
          fill: s.tint,
          fillOpacity: s.opacity.toFixed(2),
        }),
      ),
      // A faint rule across the plot at each value, but the axis's own; in a panel, edge to edge.
      h(
        "g",
        {
          fill: "none",
          strokeWidth: 0.8,
          stroke: night ? night.rule : colors.rule,
          strokeOpacity: night ? night.ruleAlpha : colors.ruleAlpha,
        },
        rules.map((t) =>
          h("path", {
            key: t.value,
            d:
              panel && !panel.whole
                ? `M${panel.x},${yOf(t.value)}H${panel.x + panel.w}`
                : `M0,${yOf(t.value)}H${innerW}`,
          }),
        ),
      ),
      night &&
        panel &&
        !panel.whole &&
        h("rect", {
          x: panel.x + 0.5,
          y: panel.y + 0.5,
          width: panel.w - 1,
          height: panel.h - 1,
          rx: panel.rx,
          fill: "none",
          stroke: night.border,
          strokeOpacity: night.borderAlpha,
          strokeWidth: 1,
        }),
      h(
        "g",
        {
          fill: "none",
          strokeWidth: 0.8,
          stroke: panel?.whole && night ? night.ink2 : colors.axis,
          strokeOpacity: panel?.whole ? 0.45 : 1,
        },
        !panel && h("path", { d: `M0,${innerH}H${innerW}` }),
        h("path", { d: xTicks.map((t) => `M${x(t.x)},${tickTop}v4`).join("") }),
      ),
      layout.yTicks.map((t) =>
        h(
          "text",
          {
            key: t.value,
            x: yLabelX,
            y: yOf(t.value),
            dy: FIGURES_DY,
            textAnchor: "end",
            fontSize: size.tick,
            fill: lettering.quiet,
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
            y: xLabelY(layout, decor),
            dy: FIGURES_DY,
            textAnchor: t.anchor,
            fontSize: size.tick,
            fill: lettering.quiet,
          },
          t.label,
        ),
      ),
      h(
        "g",
        { clipPath: `url(#${id_.clip})` },
        h("g", null, dust),
        h(
          "g",
          { fill: "none", strokeLinejoin: "round", strokeLinecap: "round" },
          glow &&
            h(
              "g",
              { filter: `url(#${id_.glow})`, opacity: glowOpacity },
              trails.map((p, i) =>
                h("path", {
                  key: p.id,
                  d: p.d,
                  stroke: `url(#${id_.trail(i)})`,
                  strokeWidth: stardust ? 2.8 : 3.4,
                }),
              ),
            ),
          trails.map((p, i) =>
            h("path", {
              key: p.id,
              d: p.d,
              stroke: `url(#${id_.trail(i)})`,
              strokeWidth: trailWidth,
            }),
          ),
        ),
      ),
      milestones,
      decor.milestoneLabels.map((l) =>
        h(
          "text",
          {
            key: `${l.text}-${l.x}`,
            x: l.x.toFixed(1),
            y: l.y.toFixed(1),
            dy: FIGURES_DY,
            textAnchor: l.anchor,
            fontSize: MILESTONE_LABEL,
            fill: night ? night.ink2 : colors.ink3,
            ...halo(ground, 3),
          },
          l.text,
        ),
      ),
      stars,
      layout.endLabels.map((l) =>
        h(
          "text",
          {
            key: l.id,
            x: l.x,
            y: l.y,
            dy: NAME_DY,
            fontSize: size.label,
            fill: l.color,
            ...halo(ground),
          },
          l.name,
        ),
      ),
      children,
    ),
  );
}
