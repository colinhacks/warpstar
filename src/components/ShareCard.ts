// The shared image: a view's chart, drawn by the page's own `ChartDrawing` in the light theme with
// Warpstar's address in its top left corner, over a legend naming each repo, for the link preview
// (`api/og.ts`) and the page's PNG download; or, for a link with no repos, the landing page's title.
// Written with `createElement` in a `.ts` file, since Vercel's function builder follows a function's
// imports to `.ts` files only (see AGENTS.md).
import { createElement as h, type ReactNode } from "react";
import {
  LARGE,
  layoutChart,
  prepareSeries,
  type ChartOptions,
  type Measure,
} from "../lib/chart.js";
import { XKCD_FONT } from "../lib/lettering.js";
import { LIGHT } from "../lib/palette.js";
import { ChartDrawing, halo } from "./ChartDrawing.js";
import { LogoMark } from "./LogoMark.js";

/** The link preview's size in pixels: X's and Open Graph's large card. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** The downloaded image's height: 16:9, the shape X shows whole in a feed. */
export const DOWNLOAD_HEIGHT = 675;
/** The landing title is laid out at 800 by 420 and drawn at 1.5x. */
const SCALE = 1.5;
const W = CARD_WIDTH / SCALE;
const H = CARD_HEIGHT / SCALE;

const SANS = '"Instrument Sans", sans-serif';
/** The page's 640. resvg reads weights in hundreds only, and 600 finds the 640 instance it's given. */
const BOLD = 600;

export interface CardFonts {
  /** Widths in the chart's handwriting, as the page measures them on a canvas. */
  script: Measure;
  /** Widths in Instrument Sans at weight 640. */
  sansBold: Measure;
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
  const gap = 7.7 * k;
  const taglineSize = 15 * k;
  const taglineGap = 12 * k;
  const track = -0.03;
  const word = fonts.sansBold(NAME, size) + NAME.length * track * size;
  const top = (H - (logo + gap + size + taglineGap + taglineSize)) / 2;
  const nameY = top + logo + gap + size / 2;
  return frame(
    h(LogoMark, { x: (W - logo) / 2, y: top, width: logo, height: logo }),
    h(
      "text",
      {
        // Shifted 1.2px left at the page's size, as the page shifts its name to centre the ink.
        x: (W - word) / 2 - 1.2 * k,
        y: nameY,
        // Instrument Sans' capitals centered on the line, measured from the rendered card.
        dy: "0.37em",
        fontFamily: SANS,
        fontWeight: BOLD,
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

/** The chart is laid out at half size and drawn at 2x, so its lettering reads in a feed. */
const CHART_SCALE = 2;
const CHART_PAD = { top: 14, right: 24, bottom: 18, left: 24 };
const LEGEND_LINE = 26;
const SWATCH = 26;
const ITEM_GAP = 22;
const LEGEND_SKETCH = "kirby-legend-sketch";
/** Room over the chart's highest value for Warpstar's address, in the plot's top left corner. */
const HEADROOM = 26;

/** A view's chart over a legend naming each repo in full, centered, wrapping onto more lines as needed. */
const chartCard = (chart: ChartOptions, fonts: CardFonts, pxHeight: number) => {
  const w = CARD_WIDTH / CHART_SCALE;
  const height = pxHeight / CHART_SCALE;
  const room = w - CHART_PAD.left - CHART_PAD.right;
  const items = chart.series.map((s) => ({
    ...s,
    w: SWATCH + fonts.script(s.label, LARGE.label),
  }));
  const lines: Array<typeof items> = [];
  let used = 0;
  for (const item of items) {
    const line = lines.at(-1);
    if (line && used + ITEM_GAP + item.w <= room) {
      line.push(item);
      used += ITEM_GAP + item.w;
    } else {
      lines.push([item]);
      used = item.w;
    }
  }
  const legend = lines.length * LEGEND_LINE + 8;
  const layout = layoutChart(chart, prepareSeries(chart.series, chart.align), {
    width: room,
    height: height - CHART_PAD.top - CHART_PAD.bottom - legend,
    size: LARGE,
    measure: fonts.script,
    headroom: HEADROOM,
  });
  const top = height - CHART_PAD.bottom - legend + 8;
  const keys = lines.flatMap((line, row) => {
    const y = top + row * LEGEND_LINE + LEGEND_LINE / 2;
    let x = (w - line.reduce((sum, item, i) => sum + item.w + (i ? ITEM_GAP : 0), 0)) / 2;
    return line.flatMap((item) => {
      const at = x;
      x += item.w + ITEM_GAP;
      return [
        h("path", {
          key: `${item.id}-swatch`,
          d: `M${at + 2},${y}H${at + 18}`,
          filter: `url(#${LEGEND_SKETCH})`,
          strokeWidth: 4,
          strokeLinecap: "round",
          style: { stroke: item.color, fill: "none" },
        }),
        h(
          "text",
          {
            key: item.id,
            x: at + SWATCH,
            y,
            dy: "0.35em",
            fontSize: LARGE.label,
            style: { fill: LIGHT.ink },
          },
          item.label,
        ),
      ];
    });
  });
  return h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: CARD_WIDTH,
      height: pxHeight,
      viewBox: `0 0 ${w} ${height}`,
      style: { fontFamily: XKCD_FONT },
    },
    h("rect", { width: w, height, style: { fill: LIGHT.page } }),
    h(
      "defs",
      null,
      h(
        "filter",
        { id: LEGEND_SKETCH, filterUnits: "userSpaceOnUse", x: 0, y: 0, width: w, height },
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
      { transform: `translate(${CHART_PAD.left},${CHART_PAD.top})` },
      h(
        ChartDrawing,
        { layout, colors: { ink: LIGHT.ink, page: LIGHT.page } },
        // In the headroom, which no line reaches, ringed in white in case a rule runs under it.
        h(
          "text",
          {
            x: 12,
            y: -HEADROOM / 2 - 3,
            dy: "0.35em",
            fontSize: LARGE.value,
            style: { ...halo(LIGHT.page), fill: LIGHT.ink3 },
          },
          "warpstar.dev",
        ),
      ),
    ),
    ...keys,
  );
};

/**
 * The image for a view's chart, `pxHeight` tall (the link preview's 630 or the download's 675), or
 * the landing title without one. Always in the light theme.
 */
export function ShareCard({
  chart,
  fonts,
  pxHeight = CARD_HEIGHT,
}: {
  chart: ChartOptions | null;
  fonts: CardFonts;
  pxHeight?: number;
}) {
  return chart && chart.series.length > 0 ? chartCard(chart, fonts, pxHeight) : genericCard(fonts);
}
