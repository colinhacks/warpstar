/**
 * The themes' colors from `src/index.css`, for drawing where no stylesheet reaches: the link-preview
 * image (always light), the PNG download (in the page's theme), and the chart itself, whose trails mix
 * each repo's color into the ground behind it. `palette.test.ts` checks them against the stylesheet,
 * which stays the source of truth.
 */
export const LIGHT = {
  dark: false,
  page: "#ffffff",
  ink: "#18181b",
  ink2: "#52525b",
  ink3: "#8a8a93",
  ink4: "#c2c2c9",
  series: ["#da3380", "#1e72e4", "#cf9105", "#7a40da", "#169b86", "#e86518", "#009ac7", "#3d9028"],
};

export type Palette = typeof LIGHT;

export const DARK: Palette = {
  dark: true,
  page: "#141415",
  ink: "#e6e6e8",
  ink2: "#a8a8b0",
  ink3: "#75757e",
  ink4: "#46464d",
  series: ["#fa5d9e", "#509dfc", "#f7cd3a", "#a17ff5", "#3ad2b7", "#f98942", "#49c1ea", "#73d25d"],
};

export const PALETTES: Record<"light" | "dark", Palette> = { light: LIGHT, dark: DARK };

/** The night sky's own series colors, luminous on its navy in either theme. */
export const NIGHT_SERIES = [
  "#ff6eb4",
  "#58ccff",
  "#ffd65a",
  "#b794ff",
  "#49e6c1",
  "#ff9652",
  "#8de668",
  "#ff7575",
];

/** Where the chart's lines are drawn: on the page itself, or in a night sky set into it. */
export type Sky = "page" | "night";

/** The repo in `slot`'s color on a chart drawn on `sky` in `palette`'s theme. */
export const seriesColor = (palette: Palette, sky: Sky, slot: number) => {
  const colors = sky === "night" ? NIGHT_SERIES : palette.series;
  return colors[slot % colors.length] as string;
};

/** The night sky's panel: a navy gradient from the top down to a lighter horizon. */
export interface NightInk {
  top: string;
  mid: string;
  bottom: string;
  border: string;
  borderAlpha: number;
  rule: string;
  ruleAlpha: number;
  ink: string;
  ink2: string;
}

/** Everything the chart's drawing colors, all literal colors so the image's renderer reads them too. */
export interface ChartInk {
  page: string;
  ink: string;
  ink2: string;
  ink3: string;
  /** The x axis and its ticks. */
  axis: string;
  rule: string;
  ruleAlpha: number;
  /** What the lines are drawn on: the page, or the night sky. Trails fade into it, labels ring in it. */
  ground: string;
  /** The ink of lettering drawn on the ground (the hover's names and values). */
  groundInk: string;
  groundInk2: string;
  /** Whether the lines glow, as they do on a dark ground. */
  glow: boolean;
  night: NightInk | null;
}

const night = (palette: Palette): NightInk => ({
  top: "#090f24",
  mid: "#0f1836",
  bottom: "#18274c",
  // On white the panel's edge is barely there; on the dark page it is a step lighter.
  border: palette.dark ? "#324573" : "#0d1633",
  borderAlpha: palette.dark ? 0.65 : 0.25,
  rule: "#b8ceff",
  ruleAlpha: 0.1,
  ink: "#f0f4ff",
  ink2: "#a0b2d8",
});

/** The chart's inks in `palette`'s theme, on `sky`. */
export const chartInk = (palette: Palette, sky: Sky): ChartInk => {
  const panel = sky === "night" ? night(palette) : null;
  return {
    page: palette.page,
    ink: palette.ink,
    ink2: palette.ink2,
    ink3: palette.ink3,
    axis: palette.ink4,
    rule: palette.ink,
    ruleAlpha: palette.dark ? 0.07 : 0.075,
    ground: panel ? panel.mid : palette.page,
    groundInk: panel ? panel.ink : palette.ink,
    groundInk2: panel ? panel.ink2 : palette.ink2,
    glow: palette.dark || panel !== null,
    night: panel,
  };
};

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

/** `color` at `k` strength over `ground`, as one solid color, so nothing behind it shows through. */
export const mix = (color: string, ground: string, k: number) => {
  const a = channels(color);
  const b = channels(ground);
  return `#${a
    .map((v, i) =>
      Math.round(v * k + b[i]! * (1 - k))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};
