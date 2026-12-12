// What the chart draws along and around its lines, beyond the lines themselves: the stardust a trail
// leaves, and the night sky's panel and its stars.
// Worked out without a DOM from a layout, in the plot's coordinates, and seeded, so the page, the PNG
// and the link preview draw the same decor. The functions import this, so its relative imports name
// their `.js` files (see AGENTS.md).
import type { ChartLayout, Point, PreparedSeries } from "./chart.js";
import type { Look } from "./view.js";

/** A layout narrower than this is a phone's, and its decor is a step finer. */
const NARROW_BELOW = 420;

/**
 * A speck of stardust, or with `sparkle` a four-point glint, in the plot's coordinates: in its repo's
 * color, or with `bright` a step toward white where the lines glow.
 */
export interface Mote {
  x: number;
  y: number;
  r: number;
  opacity: number;
  color: string;
  bright: boolean;
  sparkle: boolean;
}

/**
 * The night sky, in the plot's coordinates: a panel set into the page that runs past the plot on every
 * side, or (`whole`) the image's whole background, its lettering on the sky.
 */
export interface Panel {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
  whole: boolean;
}

/** A star in the night sky. */
export interface SkyStar {
  x: number;
  y: number;
  r: number;
  opacity: number;
  tint: string;
}

export interface Decor {
  look: Look;
  narrow: boolean;
  motes: Mote[];
  panel: Panel | null;
  skyStars: SkyStar[];
}

/** How far the night sky's panel runs under the plot. */
export const PANEL_BELOW = 6;

/** A trail's strength `t` of the way along it, from `floor` at its start to 1 at its end. */
export const trailStrength = (t: number, floor: number) => floor + (1 - floor) * t ** 1.35;

/** A trail's strength where it starts: fainter in the night sky, and stronger under stardust. */
export const trailFloor = (look: Look, glow: boolean) =>
  look.sky === "night" ? 0.28 : look.stardust ? (glow ? 0.36 : 0.42) : 0.3;

/** A string's FNV-1a hash, to seed a repo's stardust by its name. */
const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** mulberry32: a small seeded generator of numbers in [0, 1). */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * A repo's pace at each day, relative to its own brisk pace (its 85th percentile, over a two-month
 * window), from 0.68 at a standstill to about 1.6 at its fastest: dust gathers where it grew fastest.
 */
const paceOf = (series: PreparedSeries | undefined) => {
  const points = series?.points ?? [];
  const n = points.length;
  if (n < 3) {
    return () => 1;
  }
  const rates = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 30)] as Point;
    const b = points[Math.min(n - 1, i + 30)] as Point;
    rates[i] = Math.max(0, (b.y - a.y) / Math.max(1, b.x - a.x));
  }
  const brisk = Math.max(1e-6, [...rates].sort((a, b) => a - b)[Math.floor(n * 0.85)] ?? 1);
  const first = (points[0] as Point).x;
  return (day: number) => {
    const rate = rates[Math.max(0, Math.min(n - 1, Math.round(day - first)))] ?? 0;
    return 0.68 + 0.72 * Math.sqrt(Math.min(1.6, rate / brisk));
  };
};

type Path = ChartLayout["paths"][number];

/**
 * The stardust along one trail: specks a little off the line on either side, sparse and faint where
 * the trail starts and denser, brighter and bigger toward its end and where the repo grew fastest, a
 * few glints among them, and two glints just behind the star that ends it.
 */
const dustAlong = (
  path: Path,
  series: PreparedSeries | undefined,
  layout: ChartLayout,
  narrow: boolean,
): Mote[] => {
  const pts = path.points;
  const n = pts.length;
  if (n < 2) {
    return [];
  }
  const arc = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1] as Point;
    const b = pts[i] as Point;
    arc[i] = (arc[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = arc[n - 1] ?? 0;
  if (total < 4) {
    return [];
  }
  const random = seeded(hash(`${path.id}:stardust`));
  const pace = paceOf(series);
  const start = (pts[0] as Point).x;
  const span = Math.max(1, (pts[n - 1] as Point).x - start);
  const step = narrow ? 5.2 : 4.2;
  const glintGap = narrow ? 30 : 26;
  const motes: Mote[] = [];
  let lastGlint = -Infinity;
  let seg = 0;
  for (let s = step * 0.7; s < total - 5; s += step) {
    while (seg + 1 < n - 1 && (arc[seg + 1] ?? 0) < s) {
      seg++;
    }
    const a = pts[seg] as Point;
    const b = pts[seg + 1] as Point;
    const f = (s - (arc[seg] ?? 0)) / Math.max(1e-4, (arc[seg + 1] ?? 0) - (arc[seg] ?? 0));
    const px = a.x + (b.x - a.x) * f;
    const py = a.y + (b.y - a.y) * f;
    // The line's direction over a few neighbours, so a step in the data doesn't jerk the dust.
    const prev = pts[Math.max(0, seg - 2)] as Point;
    const next = pts[Math.min(n - 1, seg + 3)] as Point;
    const len = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
    const tx = (next.x - prev.x) / len;
    const ty = (next.y - prev.y) / len;
    const t = Math.max(0, Math.min(1, (px - start) / span));
    const speed = pace(layout.x.invert(px));
    const density = Math.min(1.5, (0.14 + 0.78 * t ** 1.25) * speed);
    const count =
      (random() < density ? 1 : 0) + (density > 0.95 && random() < density - 0.8 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const side = random() < 0.5 ? -1 : 1;
      const spread = (narrow ? 3.2 : 4) + (narrow ? 4.4 : 6.2) * t ** 1.05;
      // Never on the line itself, which stays clean.
      const off = 1.9 + random() ** 1.35 * (spread - 1.9);
      const along = (random() - 0.5) * step * 0.8;
      const fade = 1 - (0.35 * (off - 1.9)) / Math.max(1, spread - 1.9);
      motes.push({
        x: px - ty * side * off + tx * along,
        y: py + tx * side * off + ty * along,
        r: (narrow ? 0.55 : 0.62) + (0.45 + 0.55 * t) * random() ** 1.35,
        opacity: Math.min(0.9, (0.18 + 0.64 * t ** 0.85) * (0.6 + 0.4 * random()) * fade),
        color: path.color,
        bright: t > 0.5 && random() < 0.28,
        sparkle: false,
      });
    }
    // Now and then a glint along the brighter part, never two close together, and none crowding the star.
    if (t > 0.25 && total - s > 28 && s - lastGlint >= glintGap) {
      if (random() < (0.045 + 0.13 * t ** 1.15) * speed) {
        lastGlint = s;
        const side = random() < 0.5 ? -1 : 1;
        const reach = (narrow ? 5.5 : 7.5) + (narrow ? 2.5 : 4) * t;
        const off = 3.2 + random() * (reach - 3.2);
        motes.push({
          x: px - ty * side * off,
          y: py + tx * side * off,
          r: (narrow ? 2.1 : 2.5) + (narrow ? 1.2 : 1.7) * t * (0.45 + 0.55 * random()),
          opacity: Math.min(0.95, 0.35 + 0.55 * t * (0.7 + 0.3 * random())),
          color: path.color,
          bright: random() < 0.45,
          sparkle: true,
        });
      }
    }
  }
  if (path.tip && total > 18) {
    // Two glints in the star's wake, so the dust runs into the star.
    const back = pts[Math.max(0, n - 5)] as Point;
    const len = Math.hypot(path.tip.x - back.x, path.tip.y - back.y) || 1;
    const tx = (path.tip.x - back.x) / len;
    const ty = (path.tip.y - back.y) / len;
    const wake = narrow
      ? [
          { back: 10.5, side: -5.5, r: 2.5, opacity: 0.85 },
          { back: 16, side: 5.2, r: 2, opacity: 0.65 },
        ]
      : [
          { back: 13, side: -7.2, r: 3.1, opacity: 0.85 },
          { back: 20, side: 6.8, r: 2.5, opacity: 0.65 },
        ];
    for (const glint of wake) {
      motes.push({
        x: path.tip.x - tx * glint.back - ty * glint.side,
        y: path.tip.y - ty * glint.back + tx * glint.side,
        r: glint.r,
        opacity: glint.opacity,
        color: path.color,
        bright: true,
        sparkle: true,
      });
    }
  }
  return motes;
};

/** Where the night sky lies over the image, in the image's units: its whole background. */
export interface Backdrop {
  /** The plot's top left corner, from the image's. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The night sky: the image's whole background, or on a phone, a panel set into the page around the
 * plot, under the lettering's room at its top, and around any names at the lines' ends.
 */
const panelOf = (layout: ChartLayout, narrow: boolean, backdrop: Backdrop | null): Panel => {
  if (backdrop) {
    return {
      x: -backdrop.x,
      y: -backdrop.y,
      w: backdrop.width,
      h: backdrop.height,
      rx: 0,
      whole: true,
    };
  }
  const left = narrow ? 5 : 6;
  const top = layout.margin.top - 2;
  const right =
    layout.endLabels.length > 0 ? layout.margin.right - 4 : Math.min(13, layout.margin.right - 1);
  return {
    x: -left,
    y: -top,
    w: layout.innerW + left + right,
    h: layout.innerH + top + PANEL_BELOW,
    rx: narrow ? 10 : 12,
    whole: false,
  };
};

/** A sparse, faint field of stars over the plot and the room above it, kept clear of the lines and their ends. */
const starsOf = (layout: ChartLayout, narrow: boolean): SkyStar[] => {
  const random = seeded(narrow ? 0x9e3779b1 : 0x517cc1b7);
  const field = {
    x: -2,
    y: -layout.margin.top + 4,
    w: layout.innerW + Math.min(10, layout.margin.right),
    h: layout.innerH + layout.margin.top - 8,
  };
  const lines = layout.paths.map((p) => p.points);
  const tips = layout.paths.flatMap((p) => (p.tip ? [p.tip] : []));
  const names = layout.endLabels;
  const target = Math.round((field.w * field.h) / (narrow ? 4000 : 3600));
  const stars: SkyStar[] = [];
  for (let attempt = 0; attempt < target * 4 && stars.length < target; attempt++) {
    const x = field.x + 6 + random() * (field.w - 12);
    // A little thicker toward the top, away from the lighter horizon.
    const high = random() ** 1.18;
    const y = field.y + 4 + high * (field.h - 8);
    const nearLine = lines.some((pts) =>
      pts.some((p) => Math.abs(p.x - x) < 18 && Math.hypot(p.x - x, p.y - y) < 18),
    );
    const nearName = names.some((n) => x > n.x - 6 && Math.abs(n.y - y) < 12);
    if (nearLine || nearName || tips.some((t) => Math.hypot(t.x - x, t.y - y) < 28)) {
      continue;
    }
    if (stars.some((s) => Math.hypot(s.x - x, s.y - y) < 16)) {
      continue;
    }
    const tint = random();
    stars.push({
      x,
      y,
      r: 0.5 + random() ** 2.1 * 0.78,
      opacity: (0.18 + 0.36 * random() ** 1.25) * (1 - 0.55 * high),
      tint: tint < 0.16 ? "#fff0d1" : tint < 0.45 ? "#c8dcff" : "#eaf1ff",
    });
  }
  return stars;
};

/**
 * Everything `look` adds to a chart laid out as `layout`. In an image, `backdrop` places its night sky
 * over the image's whole background; without one, the sky is a panel set into the page.
 */
export const chartDecor = (
  layout: ChartLayout,
  prepared: PreparedSeries[],
  look: Look,
  { backdrop = null }: { backdrop?: Backdrop | null } = {},
): Decor => {
  const narrow = layout.innerW < NARROW_BELOW;
  const byId = new Map(prepared.map((s) => [s.id, s]));
  const night = look.sky === "night";
  return {
    look,
    narrow,
    motes: look.stardust
      ? layout.paths.flatMap((p) => dustAlong(p, byId.get(p.id), layout, narrow))
      : [],
    panel: night ? panelOf(layout, narrow, backdrop) : null,
    skyStars: night ? starsOf(layout, narrow) : [],
  };
};
