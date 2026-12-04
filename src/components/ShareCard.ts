// The link-preview image (`api/og.ts`): a view's chart, drawn by the page's own `ChartDrawing` in the
// light theme, over a footer naming Warpstar; or, for a link with no repos, the landing page's title.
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
import { ChartDrawing } from "./ChartDrawing.js";
import { LogoMark } from "./LogoMark.js";

/** The image's size in pixels: X's and Open Graph's large card. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** The card is laid out at 800 by 420 and drawn at 1.5x, so the chart's lettering reads in a feed. */
const SCALE = 1.5;
const W = CARD_WIDTH / SCALE;
const H = CARD_HEIGHT / SCALE;

const PAD = { top: 24, right: 24, bottom: 20, left: 28 };
const FOOTER = 40;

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

/** The mark and name at `x`, centered on `y`, set as the page sets them at `size`. */
const wordmark = (x: number, y: number, size: number, logo: number, gap: number, track: number) => [
  h(LogoMark, { key: "logo", x, y: y - logo / 2, width: logo, height: logo }),
  h(
    "text",
    {
      key: "name",
      x: x + logo + gap,
      y,
      // Instrument Sans' capitals centered on the mark, measured from the rendered card.
      dy: "0.37em",
      fontFamily: SANS,
      fontWeight: BOLD,
      fontSize: size,
      letterSpacing: track * size,
      style: { fill: LIGHT.ink },
    },
    NAME,
  ),
];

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
        // Instrument Sans' capitals centered on the line, as the wordmark sets them.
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

/** The card for a view's chart, or the generic card without one. */
export function ShareCard({ chart, fonts }: { chart: ChartOptions | null; fonts: CardFonts }) {
  if (!chart || chart.series.length === 0) {
    return genericCard(fonts);
  }
  const layout = layoutChart(chart, prepareSeries(chart.series, chart.align), {
    width: W - PAD.left - PAD.right,
    height: H - PAD.top - PAD.bottom - FOOTER,
    size: LARGE,
    measure: fonts.script,
  });
  const footerY = H - PAD.bottom - FOOTER / 2 + 6;
  return frame(
    h(
      "g",
      { transform: `translate(${PAD.left},${PAD.top})` },
      h(ChartDrawing, { layout, colors: { ink: LIGHT.ink, page: LIGHT.page } }),
    ),
    // The sidebar's header: a 20px mark, a 6px gap, 16px type.
    ...wordmark(PAD.left, footerY, 16, 20, 6, -0.015),
    h(
      "text",
      {
        x: W - PAD.right,
        y: footerY,
        dy: "0.35em",
        textAnchor: "end",
        fontSize: 15,
        style: { fill: LIGHT.ink3 },
      },
      "warpstar.dev",
    ),
  );
}
