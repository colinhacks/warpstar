// The chart's layout: scales, ticks, lines and labels for a given size, worked out without a DOM, so
// the page (`StarChart`) and the link-preview image (`api/og.ts`) draw the same chart. The functions
// import this, so its relative imports name their `.js` files (see AGENTS.md).
import { scaleLinear, scaleUtc } from "d3-scale";
import { DAY_MS, type StarHistory } from "./github.js";
import { cumulative } from "./history.js";
import { formatTicks } from "./format.js";
import { spreadLabels } from "./labels.js";

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  history: StarHistory;
}

export interface ChartOptions {
  series: ChartSeries[];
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

/** From a line's last point to its name, past the star that ends the line. */
const END_NAME_GAP = 14;

/** Lettering sizes in Fredoka: the image's, and a phone's a step smaller. */
export const LARGE = { tick: 11.5, label: 12.5, value: 12.5 };
export const SMALL = { tick: 11, label: 12, value: 12 };

/**
 * The page's chart box: below `framedFrom` wide, a phone's, about square so it fills the screen under
 * the repos; from there, the downloaded image's frame, laid out as the image is (ShareCard's
 * `cardLayout`). `.chart-area` in index.css sizes the box the same way, so whatever stands in for the
 * chart takes its exact place; its test holds the two together.
 */
export const CHART_BOX = { framedFrom: 560, min: 320, max: 460 };

/** A phone's chart: its lettering a step smaller, and its height. */
export const chartSize = (width: number) => {
  const { min, max } = CHART_BOX;
  return { size: SMALL, height: Math.min(max, Math.max(min, width)) };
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
  const scale = scaleUtc().domain([new Date(x0 * DAY_MS), new Date(x1 * DAY_MS)]);
  const at = (n: number) =>
    scale
      .ticks(n)
      .map((d) => d.getTime() / DAY_MS)
      .filter(Number.isInteger);
  // A narrow chart asks for two or three ticks, which d3 can meet with one year: ask for more until
  // there are two.
  let days = at(count);
  for (let n = count + 1; days.length < 2 && n <= count * 4; n++) {
    days = at(n);
  }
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
 * and one path per repo.
 */
export const layoutChart = (
  { series, align, domain, zoomed }: ChartOptions,
  prepared: PreparedSeries[],
  {
    width,
    height,
    size,
    measure,
    headroom = 0,
    endNames = false,
  }: {
    width: number;
    height: number;
    size: typeof LARGE;
    measure: Measure;
    /** Empty space at the top of the plot, over its highest value, that the y axis runs up through. */
    headroom?: number;
    /** Each repo's full name where its line ends, in a margin at the right. */
    endNames?: boolean;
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
  const floor = zoomed ? lo : 0;
  const yScale = scaleLinear()
    .domain([floor, Math.max(floor + 5, hi)])
    .nice(5);
  const yTicks = yScale.ticks(5);

  const yTickText = formatTicks(yTicks);
  const margin = {
    top: 16 + headroom,
    right: endNames
      ? END_NAME_GAP + 8 + Math.max(0, ...series.map((s) => measure(s.label, size.label)))
      : 14,
    bottom: 36,
    left: 16 + Math.max(...yTickText.map((t) => measure(t, size.tick))),
  };
  const innerW = Math.max(0, width - margin.left - margin.right);
  const innerH = Math.max(0, height - margin.top - margin.bottom);

  const x = scaleLinear().domain([x0, x1]).range([0, innerW]);
  const yRange = yScale.copy().range([innerH, 0]);
  const yOf = (value: number) => yRange(Math.max(0, value));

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
          // The same points in the plot's coordinates, for what is drawn along the line.
          const points: Point[] = [];
          for (let i = start; i < end; i++) {
            const p = s.points[i] as Point;
            const px = x(p.x);
            if (px - lastPx < 0.5 && i !== end - 1) {
              continue;
            }
            const py = yOf(p.y);
            d += `${d ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`;
            points.push({ x: px, y: py });
            lastPx = px;
            if (p.x <= x1) {
              tip = { x: Math.max(0, px), y: py };
            }
          }
          return { id: s.id, color: s.color, label: s.label, d, points, tip };
        });

  // Names spread apart where lines end close together, so none overlaps the next.
  const ending = endNames ? paths.filter((p) => p.tip) : [];
  const nameYs = spreadLabels(
    ending.map((p) => p.tip!.y),
    size.label + 3,
    0,
    innerH,
  );
  const endLabels = ending.map((p, i) => ({
    id: p.id,
    color: p.color,
    name: p.label,
    // Clear of the star that ends the line.
    x: p.tip!.x + END_NAME_GAP,
    y: nameYs[i] as number,
  }));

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
 * repo's last day (by age), narrowed to a zoomed range that overlaps it. Null when there are no
 * histories yet, so callers never format or lay out an empty `[Infinity, -Infinity]` domain.
 */
export const viewDomain = (
  histories: StarHistory[],
  align: ChartOptions["align"],
  range: { from: number; to: number } | null,
): [number, number] | null => {
  if (histories.length === 0) {
    return null;
  }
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
