/**
 * The themes' colors from `src/index.css`, for drawing where no stylesheet reaches: the link-preview
 * image and the PNG download (each in the view's theme), and the chart itself, whose trails mix each
 * repo's color into the ground behind it. `palette.test.ts` checks them against the stylesheet, which
 * stays the source of truth.
 */
export const THEMES = ["sunny", "dusk", "midnight"] as const;
export type Theme = (typeof THEMES)[number];

export interface Palette {
  dark: boolean;
  page: string;
  ink: string;
  ink2: string;
  ink3: string;
  ink4: string;
  series: string[];
  /** The sky behind the page and the images, from its top down to its horizon, or none on a plain page. */
  sky: SkyColors | null;
}

export interface SkyColors {
  top: string;
  mid: string;
  bottom: string;
}

/** How far down the sky its middle color sits, as `html`'s background in index.css has it. */
export const SKY_MID = 0.62;

/** The sky's color `t` of the way down it, so what rings in the sky takes the color behind it. */
export const skyColor = (sky: SkyColors, t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k < SKY_MID
    ? mix(sky.mid, sky.top, k / SKY_MID)
    : mix(sky.bottom, sky.mid, (k - SKY_MID) / (1 - SKY_MID));
};

/** Light, under a pale blue sky that fades to white at its horizon. */
export const SUNNY: Palette = {
  dark: false,
  page: "#ffffff",
  ink: "#18181b",
  ink2: "#52525b",
  ink3: "#8a8a93",
  ink4: "#c2c2c9",
  series: ["#da3380", "#1e72e4", "#cf9105", "#7a40da", "#169b86", "#e86518", "#009ac7", "#3d9028"],
  sky: { top: "#dceafc", mid: "#edf4fe", bottom: "#ffffff" },
};

/** A navy night sky down to a lighter horizon, its stars out, and the lines lit up in it. */
export const DUSK: Palette = {
  dark: true,
  page: "#0f1836",
  ink: "#f0f4ff",
  ink2: "#a9b8dc",
  ink3: "#8392bd",
  ink4: "#3a4a78",
  series: ["#ff6eb4", "#58ccff", "#ffd65a", "#b794ff", "#49e6c1", "#ff9652", "#8de668", "#ff7575"],
  sky: { top: "#090f24", mid: "#0f1836", bottom: "#18274c" },
};

/** Dark, on a plain page all but black. */
export const MIDNIGHT: Palette = {
  dark: true,
  page: "#070708",
  ink: "#e6e6e8",
  ink2: "#a8a8b0",
  ink3: "#75757e",
  ink4: "#46464d",
  series: ["#fa5d9e", "#509dfc", "#f7cd3a", "#a17ff5", "#3ad2b7", "#f98942", "#49c1ea", "#73d25d"],
  sky: null,
};

export const PALETTES: Record<Theme, Palette> = { sunny: SUNNY, dusk: DUSK, midnight: MIDNIGHT };

/** The repo in `slot`'s color in `palette`'s theme. */
export const seriesColor = (palette: Palette, slot: number) =>
  palette.series[slot % palette.series.length] as string;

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
  /** What the lines are drawn on: the page, or its sky's middle. Trails fade into it, labels ring in it. */
  ground: string;
  /** Whether the lines glow, as they do on a dark ground. */
  glow: boolean;
  sky: Palette["sky"];
}

/** The chart's inks in `palette`'s theme. */
export const chartInk = (palette: Palette): ChartInk => ({
  page: palette.page,
  ink: palette.ink,
  ink2: palette.ink2,
  ink3: palette.ink3,
  axis: palette.ink4,
  rule: palette.ink,
  ruleAlpha: palette.dark ? (palette.sky ? 0.1 : 0.07) : 0.075,
  ground: palette.sky?.mid ?? palette.page,
  glow: palette.dark,
  sky: palette.sky,
});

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
