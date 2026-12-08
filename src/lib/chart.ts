// The chart's layout: scales, ticks, lines and labels for a given size, worked out without a DOM, so
// the page (`StarChart`) and the link-preview image (`api/og.ts`) draw the same chart. The functions
// import this, so its relative imports name their `.js` files (see AGENTS.md).
import { scaleLinear, scaleLog, scaleUtc } from "d3-scale";
import { DAY_MS, type StarHistory } from "./github.js";
import { cumulative, logTicks } from "./history.js";
import { formatTicks } from "./format.js";
import { shortNames, spreadLabels } from "./labels.js";

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  history: StarHistory;
}

export interface ChartOptions {
  series: ChartSeries[];
  scale: "linear" | "log";
  align: "date" | "age";
  /** Inclusive x range, in UTC days or days since each first star. */
  domain: [number, number];
  zoomed: boolean;
}

/** The width of `text` in the chart's handwriting at `size` pixels. */
export type Measure = (text: string, size: number) => number;

export interface Point {
  x: number;
  y: number;
}

/** Lettering sizes, a step smaller on a phone. */
export const LARGE = { tick: 15, label: 17, value: 15 };
export const SMALL = { tick: 13, label: 15, value: 13 };

/** The page's chart size for a column `width` wide: lettering and height step down on a phone. */
export const chartSize = (width: number) => {
  const narrow = width < 560;
  return {
    size: narrow ? SMALL : LARGE,
    height: narrow ? Math.max(300, width * 0.8) : Math.min(500, width * 0.62),
  };
};

export const firstAtOrAfter = (points: Point[], x: number) => {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid] as Point).x < x) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
};

const yearTick = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "UTC" });
const monthTick = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const monthYearTick = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayTick = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dayYearTick = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Whole days to tick between `x0` and `x1`, about `count` of them, as d3 spaces dates. */
const dateTickDays = (x0: number, x1: number, count: number) => {
  let days = scaleUtc()
    .domain([new Date(x0 * DAY_MS), new Date(x1 * DAY_MS)])
    .ticks(count)
    .map((d) => d.getTime() / DAY_MS)
    .filter(Number.isInteger);
  if (days.length < 2) {
    // A span of a few days, which d3 ticks in hours: tick whole days instead.
    const step = Math.max(1, Math.ceil((x1 - x0) / count));
    days = [];
    for (let day = Math.ceil(x0); day <= x1; day += step) {
      days.push(day);
    }
  }
  return days.length < 2 ? [...new Set([Math.ceil(x0), Math.floor(x1)])] : days;
};

/**
 * Labels date ticks so the axis always says the year: "2021" for years; for months "Apr 2025" first,
 * then "May", and "2026" each January; for days "Mar 4, 2025" first, then "Mar 11", with the year
 * again where it changes.
 */
const labelDates = (days: number[]) => {
  const dates = days.map((day) => new Date(day * DAY_MS));
  const years = dates.every((d) => d.getUTCMonth() === 0 && d.getUTCDate() === 1);
  const months = dates.every((d) => d.getUTCDate() === 1);
  return dates.map((date, i) => {
    const newYear = i === 0 || date.getUTCFullYear() !== dates[i - 1]!.getUTCFullYear();
    const format = years
      ? yearTick
      : months
        ? i === 0
          ? monthYearTick
          : date.getUTCMonth() === 0
            ? yearTick
            : monthTick
        : newYear
          ? dayYearTick
          : dayTick;
    return { x: days[i]!, label: format.format(date) };
  });
};

export const dateTicks = (x0: number, x1: number, count: number) =>
  labelDates(dateTickDays(x0, x1, count));

export type TickAnchor = "start" | "middle" | "end";

/**
 * Where a tick label `w` wide at `px` anchors: centered on its tick, unless that runs it more than a
 * few pixels past either end of an axis `innerW` long, where it turns inward.
 */
const anchorAt = (px: number, w: number, innerW: number): TickAnchor =>
  px + w / 2 > innerW + 8 ? "end" : px - w / 2 < -8 ? "start" : "middle";

/** Where a label `w` wide anchored at `px` starts. */
export const labelLeft = (px: number, w: number, anchor: TickAnchor) =>
  anchor === "end" ? px - w : anchor === "start" ? px : px - w / 2;

/** The ticks whose labels clear the one before by `room`, left to right. */
const clearing = (
  ticks: Array<{ x: number; label: string }>,
  at: (x: number) => number,
  width: (label: string) => number,
  innerW: number,
  room = 14,
) => {
  let right = -Infinity;
  return ticks.flatMap((t) => {
    const px = at(t.x);
    const w = width(t.label);
    const anchor = anchorAt(px, w, innerW);
    const left = labelLeft(px, w, anchor);
    if (left < right + room) {
      return [];
    }
    right = left + w;
    return [{ ...t, anchor }];
  });
};

/** Ticks for days since the first star: days, then weeks, months and years. */
const ageTicks = (from: number, to: number, count: number) => {
  const steps: Array<[number, (n: number) => string]> = [
    [1, (n) => `Day ${n}`],
    [7, (n) => `Week ${n / 7}`],
    [14, (n) => `Week ${n / 7}`],
    [30.44, (n) => `${Math.round(n / 30.44)} mo`],
    [91.31, (n) => `${Math.round(n / 30.44)} mo`],
    [182.62, (n) => `${Math.round(n / 30.44)} mo`],
    [365.25, (n) => `${Math.round(n / 365.25)} yr`],
    [730.5, (n) => `${Math.round(n / 365.25)} yr`],
    [1826.25, (n) => `${Math.round(n / 365.25)} yr`],
  ];
  const [step, label] = steps.find(([size]) => (to - from) / size <= count) ?? steps.at(-1)!;
  const ticks: Array<{ x: number; label: string }> = [];
  for (let k = Math.ceil(from / step); k * step <= to; k++) {
    const x = Math.round(k * step);
    ticks.push({ x, label: x === 0 ? "First star" : label(x) });
  }
  return ticks;
};

/** Each series' running totals, as points on the chart's x axis. */
export const prepareSeries = (series: ChartSeries[], align: ChartOptions["align"]) =>
  series.map((s) => {
    const offset = align === "age" ? s.history.start : 0;
    const totals = cumulative(s.history.daily);
    return { ...s, offset, points: totals.map((y, i) => ({ x: s.history.start + i - offset, y })) };
  });

export type PreparedSeries = ReturnType<typeof prepareSeries>[number];

/**
 * Lays the chart out at `width` by `height`: the margins its lettering needs, its scales, its ticks,
 * one path per repo, and each repo's name where its line ends.
 */
export const layoutChart = (
  { series, scale, align, domain, zoomed }: ChartOptions,
  prepared: PreparedSeries[],
  {
    width,
    height,
    size,
    measure,
    headroom = 0,
  }: {
    width: number;
    height: number;
    size: typeof LARGE;
    measure: Measure;
    /** Empty space at the top of the plot, over its highest value, that the y axis runs up through. */
    headroom?: number;
  },
) => {
  const [x0, x1] = domain[1] > domain[0] ? domain : [domain[0] - 1, domain[1] + 1];

  let lo = Infinity;
  let hi = 0;
  for (const s of prepared) {
    const start = Math.max(0, firstAtOrAfter(s.points, x0) - 1);
    const end = Math.min(s.points.length, firstAtOrAfter(s.points, x1 + 1e-9) + 1);
    for (let i = start; i < end; i++) {
      const p = s.points[i] as Point;
      if (p.x >= x0 && p.x <= x1) {
        lo = Math.min(lo, p.y);
        hi = Math.max(hi, p.y);
      }
    }
  }
  if (!Number.isFinite(lo)) {
    lo = 0;
  }
  let yScale;
  let yTicks: number[];
  if (scale === "log") {
    const d = [Math.max(1, lo / 1.2), Math.max(10, hi * 1.15)] as const;
    yScale = scaleLog().domain(d);
    yTicks = logTicks(d[0], d[1]);
  } else {
    const floor = zoomed ? lo : 0;
    yScale = scaleLinear()
      .domain([floor, Math.max(floor + 5, hi)])
      .nice(5);
    yTicks = yScale.ticks(5);
  }

  const yTickText = formatTicks(yTicks);
  const names = shortNames(series.map((s) => s.label));
  const margin = {
    top: 16 + headroom,
    // Room for each repo's name where its line ends.
    right: 14 + Math.max(0, ...names.map((n) => measure(n, size.label))),
    bottom: 36,
    left: 16 + Math.max(...yTickText.map((t) => measure(t, size.tick))),
  };
  const innerW = Math.max(0, width - margin.left - margin.right);
  const innerH = Math.max(0, height - margin.top - margin.bottom);

  const x = scaleLinear().domain([x0, x1]).range([0, innerW]);
  const yRange = yScale.copy().range([innerH, 0]);
  const yFloor = scale === "log" ? 1 : 0;
  const yOf = (value: number) => yRange(Math.max(yFloor, value));

  const tickCount = Math.max(2, Math.floor(innerW / 110));
  const tickWidth = (label: string) => measure(label, size.tick);
  let xTicks: Array<{ x: number; label: string; anchor: TickAnchor }>;
  if (align === "age") {
    xTicks = clearing(ageTicks(x0, x1, tickCount), x, tickWidth, innerW);
  } else {
    // Labels that would touch give way, and the rest are labelled again, so a year a dropped tick
    // carried moves to the next one.
    let days = dateTickDays(x0, x1, tickCount);
    xTicks = clearing(labelDates(days), x, tickWidth, innerW);
    for (let pass = 0; pass < 3 && xTicks.length < days.length; pass++) {
      days = xTicks.map((t) => t.x);
      xTicks = clearing(labelDates(days), x, tickWidth, innerW);
    }
  }

  // One point per day, thinned only where days are closer together than half a pixel.
  const paths =
    innerW <= 0
      ? []
      : prepared.map((s) => {
          const start = Math.max(0, firstAtOrAfter(s.points, x0) - 1);
          const end = Math.min(s.points.length, firstAtOrAfter(s.points, x1 + 1e-9) + 1);
          let d = "";
          let lastPx = -Infinity;
          let tip: Point | null = null;
          for (let i = start; i < end; i++) {
            const p = s.points[i] as Point;
            const px = x(p.x);
            if (p.x <= x1) {
              tip = { x: Math.max(0, px), y: yOf(p.y) };
            }
            if (px - lastPx < 0.5 && i !== end - 1) {
              continue;
            }
            d += `${d ? "L" : "M"}${px.toFixed(1)},${yOf(p.y).toFixed(1)}`;
            lastPx = px;
          }
          return { id: s.id, color: s.color, d, tip };
        });

  // Each repo's name at the end of its line. Names that end together at the right edge are spread
  // apart so they never overlap.
  const edge = paths.flatMap((p, i) => (p.tip && p.tip.x >= innerW - 40 ? [i] : []));
  const spread = spreadLabels(
    edge.map((i) => paths[i]!.tip!.y),
    size.label + 3,
    0,
    innerH,
  );
  const placed = new Map(edge.map((i, k) => [i, spread[k] as number]));
  const endLabels = paths.flatMap((p, i) =>
    p.tip
      ? [
          {
            id: p.id,
            color: p.color,
            name: names[i] ?? "",
            x: p.tip.x + 8,
            y: placed.get(i) ?? p.tip.y,
          },
        ]
      : [],
  );

  return {
    width,
    height,
    size,
    headroom,
    x0,
    x1,
    margin,
    innerW,
    innerH,
    x,
    yOf,
    yTicks: yTicks.map((value, i) => ({ value, text: yTickText[i] as string })),
    xTicks,
    paths,
    endLabels,
  };
};

export type ChartLayout = ReturnType<typeof layoutChart>;

/**
 * The x range a view shows: every day of every history (by date) or from the first star to the oldest
 * repo's last day (by age), narrowed to a zoomed range that overlaps it.
 */
export const viewDomain = (
  histories: StarHistory[],
  align: ChartOptions["align"],
  range: { from: number; to: number } | null,
): [number, number] => {
  const last = (h: StarHistory) => h.start + h.daily.length - 1;
  const extent: [number, number] =
    align === "age"
      ? [0, Math.max(1, ...histories.map((h) => last(h) - h.start))]
      : [Math.min(...histories.map((h) => h.start)), Math.max(...histories.map(last))];
  if (!range) {
    return extent;
  }
  const from = Math.max(range.from, extent[0]);
  const to = Math.min(range.to, extent[1]);
  return to > from ? [from, to] : extent;
};
