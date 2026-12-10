// The shared image: a view's chart, drawn by the page's own `ChartDrawing`, with
// Warpstar's address in its top left corner and each repo's name in a legend or where its line ends,
// for the link preview (`api/og.ts`, always light) and the page's PNG download (in the page's theme),
// in the shape the page's Aspect setting picks (and the page frames its chart in the same layout); or,
// for a link with no repos, the landing page's title.
// Written with `createElement` in a `.ts` file, since Vercel's function builder follows a function's
// imports to `.ts` files only (see AGENTS.md).
import { createElement as h, Fragment, useId, type ReactNode } from "react";
import {
  LARGE,
  layoutChart,
  prepareSeries,
  type ChartLayout,
  type ChartOptions,
  type Measure,
} from "../lib/chart.js";
import { legendGrid } from "../lib/legend.js";
import { NAME_DY, XKCD_FONT } from "../lib/lettering.js";
import { LIGHT, type Palette } from "../lib/palette.js";
import type { Aspect, View } from "../lib/view.js";
import { ChartDrawing, halo, type ChartInk } from "./ChartDrawing.js";
import { LogoMark } from "./LogoMark.js";

/** The link preview's size in pixels: X's and Open Graph's large card. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** The downloaded image's height at 16:9, the shape X shows whole in a feed. */
export const DOWNLOAD_HEIGHT = 675;
/** The landing title is laid out at 800 by 420 and drawn at 1.5x. */
const SCALE = 1.5;
const W = CARD_WIDTH / SCALE;
const H = CARD_HEIGHT / SCALE;

const SANS = '"Instrument Sans", sans-serif';
/** The name's typeface and weight, as the page sets it. */
const WORDMARK = "Geist, sans-serif";
const WORDMARK_WEIGHT = 600;

export interface CardFonts {
  /** Widths in the chart's handwriting, as the page measures them on a canvas. */
  script: Measure;
  /** Widths in the name's Geist at weight 600. */
  wordmark: Measure;
}

const frame = (...children: ReactNode[]) =>
  h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      viewBox: `0 0 ${W} ${H}`,
      style: { fontFamily: XKCD_FONT },
    },
    h("rect", { width: W, height: H, style: { fill: LIGHT.page } }),
    ...children,
  );

const NAME = "Warpstar";

/** The landing page's title, for a link with no repos or none that loaded. */
const genericCard = (fonts: CardFonts) => {
  // The landing page's 48px mark over its 44px name, 14px above the capitals, and its 15px tagline
  // 12px under, scaled up.
  const size = 72;
  const k = size / 44;
  const logo = 48 * k;
  const gap = 7.6 * k;
  const taglineSize = 15 * k;
  const taglineGap = 12 * k;
  const track = -0.03;
  const word = fonts.wordmark(NAME, size) + NAME.length * track * size;
  const top = (H - (logo + gap + size + taglineGap + taglineSize)) / 2;
  const nameY = top + logo + gap + size / 2;
  return frame(
    h(LogoMark, { x: (W - logo) / 2, y: top, width: logo, height: logo }),
    h(
      "text",
      {
        // Shifted 0.6px left at the page's size, as the page shifts its name to centre the ink.
        x: (W - word) / 2 - 0.6 * k,
        y: nameY,
        // Geist's capitals, 0.71em tall, centered on the line.
        dy: "0.355em",
        fontFamily: WORDMARK,
        fontWeight: WORDMARK_WEIGHT,
        fontSize: size,
        letterSpacing: track * size,
        style: { fill: LIGHT.ink },
      },
      NAME,
    ),
    h(
      "text",
      {
        x: W / 2,
        y: nameY + size / 2 + taglineGap + taglineSize / 2,
        dy: "0.35em",
        textAnchor: "middle",
        fontFamily: SANS,
        fontSize: taglineSize,
        style: { fill: LIGHT.ink3 },
      },
      "Track and compare GitHub stars over time",
    ),
  );
};

/** The downloaded image's size in pixels for each shape the page offers. */
export const IMAGE_SIZES: Record<Aspect, { width: number; height: number }> = {
  "16:9": { width: CARD_WIDTH, height: DOWNLOAD_HEIGHT },
  "1:1": { width: 1200, height: 1200 },
  "4:5": { width: 1080, height: 1350 },
};

/**
 * The chart is laid out at half size and drawn at 2x, so its lettering reads in a feed. An image
 * bigger than the download's 1200 by 675 both ways is drawn bigger still, so it holds the same
 * drawing at a higher resolution rather than smaller lettering.
 */
const chartScale = (pxWidth: number, pxHeight: number) =>
  2 * Math.max(1, Math.min(pxWidth / CARD_WIDTH, pxHeight / DOWNLOAD_HEIGHT));
const CHART_PAD = { top: 14, right: 24, bottom: 18, left: 24 };
const LEGEND_LINE = 26;
const SWATCH = 26;
const ITEM_GAP = 22;
/** Room over the chart's highest value for Warpstar's address, in the plot's top left corner. */
const HEADROOM = 26;

/** Where the image names each repo: a legend under the chart or beside it, or at the lines' ends. */
export type LegendPlace = View["legend"];
/** Between the plot and a legend at its right. */
const SIDE_GAP = 20;

/**
 * Where everything in the image goes, in its own units (`width` by `height`, drawn at `pxWidth /
 * width`): the chart, placed at `origin`, and each repo's key with its full name, in a legend under it
 * (centered, in even rows when one won't hold it) or beside it. With the names at the lines' ends
 * there are no keys. The page frames its chart in this same layout, so it shows what downloads.
 */
export const cardLayout = (
  chart: ChartOptions,
  measure: Measure,
  pxWidth: number,
  pxHeight: number,
  place: LegendPlace,
) => {
  const scale = chartScale(pxWidth, pxHeight);
  const w = pxWidth / scale;
  const height = pxHeight / scale;
  const room = w - CHART_PAD.left - CHART_PAD.right;
  const items = chart.series.map((s) => ({
    ...s,
    w: SWATCH + measure(s.label, LARGE.label),
  }));
  const grid =
    place === "bottom"
      ? legendGrid(
          items.map((item) => item.w),
          room,
          ITEM_GAP,
        )
      : null;
  const legend = grid ? grid.rows * LEGEND_LINE + 8 : 0;
  const column = place === "right" ? Math.max(...items.map((item) => item.w)) + SIDE_GAP : 0;
  const layout = layoutChart(chart, prepareSeries(chart.series, chart.align), {
    width: room - column,
    height: height - CHART_PAD.top - CHART_PAD.bottom - legend,
    size: LARGE,
    measure,
    headroom: HEADROOM,
    endNames: place === "ends",
  });
  const top = height - CHART_PAD.bottom - legend + 8;
  const plotMiddle = CHART_PAD.top + layout.margin.top + layout.innerH / 2;
  // Each key's left edge and middle: in the grid under the chart, centered, or one per row beside it.
  const keyAt = (i: number) => {
    if (grid) {
      const cell = grid.cells[i] as { row: number; x: number };
      return {
        x: (w - grid.width) / 2 + cell.x,
        y: top + cell.row * LEGEND_LINE + LEGEND_LINE / 2,
      };
    }
    return {
      x: w - CHART_PAD.right - column + SIDE_GAP,
      y: plotMiddle + (i - (items.length - 1) / 2) * LEGEND_LINE,
    };
  };
  const keys =
    place === "ends"
      ? []
      : items.map((item, i) => ({
          id: item.id,
          label: item.label,
          color: item.color,
          ...keyAt(i),
        }));
  return { width: w, height, origin: { x: CHART_PAD.left, y: CHART_PAD.top }, layout, keys };
};

export type CardLayout = ReturnType<typeof cardLayout>;

/**
 * The image's drawing, for an `<svg>` whose viewBox is the card's `width` by `height`: its background,
 * Warpstar's address, the chart and the keys. `children` draw over the chart in the plot's
 * coordinates. `ink3` is the address's quieter ink.
 */
export function CardDrawing({
  id,
  card,
  colors,
  xTicks,
  children,
}: {
  id: string;
  card: CardLayout;
  colors: ChartInk & { ink3: string };
  xTicks?: ChartLayout["xTicks"];
  children?: ReactNode;
}) {
  const legendSketch = `${id}-legend-sketch`;
  const { width: w, height } = card;
  const keys = card.keys.flatMap(({ id: key, label, color, x, y }) => [
    h("path", {
      key: `${key}-swatch`,
      d: `M${x + 2},${y}H${x + 18}`,
      filter: `url(#${legendSketch})`,
      strokeWidth: 4,
      strokeLinecap: "round",
      style: { stroke: color, fill: "none" },
    }),
    h(
      "text",
      {
        key,
        x: x + SWATCH,
        y,
        dy: NAME_DY,
        fontSize: LARGE.label,
        style: { fill: colors.ink },
      },
      label,
    ),
  ]);
  return h(
    Fragment,
    null,
    h("rect", { width: w, height, style: { fill: colors.page } }),
    h(
      "defs",
      null,
      h(
        "filter",
        { id: legendSketch, filterUnits: "userSpaceOnUse", x: 0, y: 0, width: w, height },
        h("feTurbulence", { type: "fractalNoise", baseFrequency: "0.05", result: "noise" }),
        h("feDisplacementMap", {
          in: "SourceGraphic",
          in2: "noise",
          scale: "5",
          xChannelSelector: "R",
          yChannelSelector: "G",
        }),
      ),
    ),
    h(
      "g",
      { transform: `translate(${card.origin.x},${card.origin.y})` },
      h(
        ChartDrawing,
        { id, layout: card.layout, colors, xTicks },
        // In the headroom, which no line reaches, ringed in the page's colour in case a rule runs under it.
        h(
          "text",
          {
            x: 12,
            y: -HEADROOM / 2 - 3,
            dy: NAME_DY,
            fontSize: LARGE.value,
            style: { ...halo(colors.page), fill: colors.ink3 },
          },
          "warpstar.dev",
        ),
        children,
      ),
    ),
    ...keys,
  );
}

/** A view's chart in `palette`'s colors, `pxWidth` by `pxHeight`. */
const chartCard = (
  chart: ChartOptions,
  fonts: CardFonts,
  pxWidth: number,
  pxHeight: number,
  place: LegendPlace,
  palette: Palette,
  id: string,
) => {
  const card = cardLayout(chart, fonts.script, pxWidth, pxHeight, place);
  return h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: pxWidth,
      height: pxHeight,
      viewBox: `0 0 ${card.width} ${card.height}`,
      style: { fontFamily: XKCD_FONT },
    },
    h(CardDrawing, {
      id,
      card,
      colors: { ink: palette.ink, page: palette.page, ink3: palette.ink3 },
    }),
  );
};

/**
 * The image for a view's chart, `pxWidth` by `pxHeight` (the link preview's 1200 by 630, or the
 * download's size), or the landing title without one. Always in the light theme.
 */
export function ShareCard({
  chart,
  fonts,
  pxWidth = CARD_WIDTH,
  pxHeight = CARD_HEIGHT,
  legend = "bottom",
  palette = LIGHT,
}: {
  chart: ChartOptions | null;
  fonts: CardFonts;
  pxWidth?: number;
  pxHeight?: number;
  legend?: LegendPlace;
  /** The chart's colors: light for the link preview, the page's theme for the download. */
  palette?: Palette;
}) {
  const id = useId();
  return chart && chart.series.length > 0
    ? chartCard(chart, fonts, pxWidth, pxHeight, legend, palette, id)
    : genericCard(fonts);
}
