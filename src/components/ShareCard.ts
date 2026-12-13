// The shared image: a view's chart, drawn by the page's own `ChartDrawing`, with
// Warpstar's address in its top right corner and each repo's name in a legend or where its line ends,
// for the link preview (`api/og.ts`) and the page's PNG download, each in the view's theme,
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
import { chartDecor } from "../lib/decor.js";
import { legendGrid } from "../lib/legend.js";
import { CHART_FONT, NAME_DY } from "../lib/lettering.js";
import { chartInk, PALETTES, SKY_MID, skyColor, SUNNY, type ChartInk } from "../lib/palette.js";
import { defaultLook, placeNames, type Aspect, type Legend, type Look } from "../lib/view.js";
import { ChartDrawing, star, trailGradient } from "./ChartDrawing.js";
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
  /** Widths in the chart's lettering, as the page measures them on a canvas. */
  chart: Measure;
  /** Widths in the name's Geist at weight 600. */
  wordmark: Measure;
}

const frame = (id: string, ...children: ReactNode[]) =>
  h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      viewBox: `0 0 ${W} ${H}`,
      style: { fontFamily: CHART_FONT },
    },
    h(
      "defs",
      null,
      h(
        "linearGradient",
        { id: `${id}-sky`, x1: 0, y1: 0, x2: 0, y2: 1 },
        h("stop", { offset: 0, stopColor: SUNNY.sky!.top }),
        h("stop", { offset: SKY_MID, stopColor: SUNNY.sky!.mid }),
        h("stop", { offset: 1, stopColor: SUNNY.sky!.bottom }),
      ),
    ),
    h("rect", { width: W, height: H, fill: `url(#${id}-sky)` }),
    ...children,
  );

const NAME = "warpstar.dev";

/** The landing page's title, for a link with no repos or none that loaded. */
const genericCard = (fonts: CardFonts, id: string) => {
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
    id,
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
        style: { fill: SUNNY.ink },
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
        style: { fill: SUNNY.ink3 },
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
const CHART_PAD = { right: 24, bottom: 18, left: 24 };
const LEGEND_LINE = 26;
const SWATCH = 26;
const ITEM_GAP = 22;

/**
 * Warpstar's logo + URL in its own top-right header row above the plot: compact and quiet, inset
 * 24u from the image's top edge (matching `CHART_PAD`) and 16u above the top gridline so it reads
 * grounded to the chart rather than pinned to the ceiling.
 */
const WATERMARK = {
  top: 24,
  logo: 11.5,
  fontSize: 10,
  gap: 4,
  below: 16,
};

const WATERMARK_URL = "warpstar.dev";
/** `LogoMark`'s pink tile runs from 3 to 61 in its 64-unit viewBox. */
const LOGO_INSET = 3 / 64;
const LOGO_TILE = 58 / 64;
/** Rotated y-axis title along the card's left edge, inset to match `CHART_PAD.left`. */
const Y_TITLE = { text: "GitHub stars", pad: 18, x: 29, fontSize: 10.5 };

/** Where the image names each repo: a legend under the chart or beside it, or at the lines' ends. */
export type LegendPlace = Legend;
/** Between the plot and a legend at its right. */
const SIDE_GAP = 20;

/**
 * Where everything in the image goes, in its own units (`width` by `height`, drawn at `pxWidth /
 * width`): the watermark row at the top, the chart placed at `origin` with what `look` adds to it,
 * and each repo's key with its full name, in a legend under it (centered, in even rows when one
 * won't hold it) or beside it, ranked by where the lines end. With the names at the lines' ends
 * there are no keys. The page frames its chart in this same layout, so it shows what downloads.
 */
export const cardLayout = (
  chart: ChartOptions,
  measure: Measure,
  pxWidth: number,
  pxHeight: number,
  place: LegendPlace,
  look: Look = defaultLook,
) => {
  const scale = chartScale(pxWidth, pxHeight);
  const w = pxWidth / scale;
  const height = pxHeight / scale;
  const chartLeft = CHART_PAD.left + Y_TITLE.pad;
  const legendRoom = w - CHART_PAD.left - CHART_PAD.right;
  const room = w - chartLeft - CHART_PAD.right;
  const tile = WATERMARK.logo * LOGO_TILE;
  // The plot's top gridline (`y = 0`) sits `originY + layout.margin.top` (`originY + 16`) down.
  const originY = WATERMARK.top + tile + WATERMARK.below - 16;
  const items = chart.series.map((s) => ({
    ...s,
    w: SWATCH + measure(s.label, LARGE.label),
  }));
  const grid =
    place === "bottom"
      ? legendGrid(
          items.map((item) => item.w),
          legendRoom,
          ITEM_GAP,
        )
      : null;
  const legend = grid ? grid.rows * LEGEND_LINE + 8 : 0;
  const column = place === "right" ? Math.max(...items.map((item) => item.w)) + SIDE_GAP : 0;
  const prepared = prepareSeries(chart.series, chart.align);
  const layout = layoutChart(chart, prepared, {
    width: room - column,
    height: height - originY - CHART_PAD.bottom - legend,
    size: LARGE,
    measure,
    endNames: place === "ends",
  });
  const top = height - CHART_PAD.bottom - legend + 8;
  const plotLeft = chartLeft + layout.margin.left;
  const plotRight = plotLeft + layout.innerW;
  const plotMiddle = originY + layout.margin.top + layout.innerH / 2;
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
  // Beside the chart, the names run in the order the lines end at its right edge, the most stars first.
  const rank = new Map(
    layout.paths
      .filter((p) => p.tip)
      .sort((a, b) => a.tip!.y - b.tip!.y)
      .map((p, i) => [p.id, i]),
  );
  const listed =
    place === "right"
      ? [...items].sort(
          (a, b) => (rank.get(a.id) ?? items.length) - (rank.get(b.id) ?? items.length),
        )
      : items;
  const keys =
    place === "ends"
      ? []
      : listed.map((item, i) => ({
          id: item.id,
          label: item.label,
          color: item.color,
          ...keyAt(i),
        }));
  const wmY = WATERMARK.top + tile / 2;
  const urlWidth = measure(WATERMARK_URL, WATERMARK.fontSize);
  const rightEdge =
    place === "bottom"
      ? plotRight
      : place === "ends"
        ? w - CHART_PAD.right - 8
        : w - CHART_PAD.right;
  const tileLeft = rightEdge - urlWidth - WATERMARK.gap - tile;
  const watermark = {
    logoX: tileLeft - WATERMARK.logo * LOGO_INSET,
    logoY: wmY - WATERMARK.logo / 2,
    logo: WATERMARK.logo,
    // Anchor from the logo so the logo-to-URL gap stays locked even when a renderer's kerning differs.
    textX: tileLeft + tile + WATERMARK.gap,
    y: wmY,
    fontSize: WATERMARK.fontSize,
  };
  const decor = chartDecor(layout, prepared, look, {
    // A theme's sky is the image's whole background.
    backdrop: {
      x: plotLeft,
      y: originY + layout.margin.top,
      width: w,
      height,
    },
  });
  return {
    width: w,
    height,
    origin: { x: chartLeft, y: originY },
    layout,
    decor,
    keys,
    watermark,
    yTitle: { x: Y_TITLE.x, y: plotMiddle, fontSize: Y_TITLE.fontSize },
  };
};

export type CardLayout = ReturnType<typeof cardLayout>;

/** A key's trail, from its left edge to the star that ends it, and where its name starts. */
const KEY_TRAIL = { from: 1, to: 15, name: SWATCH };
const KEY_STAR_R = 4.6;

/**
 * The image's drawing, for an `<svg>` whose viewBox is the card's `width` by `height`: its background,
 * Warpstar's address, the chart and the keys. `children` draw over the chart in the plot's
 * coordinates.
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
  colors: ChartInk;
  xTicks?: ChartLayout["xTicks"];
  children?: ReactNode;
}) {
  const { width: w, height, decor, watermark, yTitle } = card;
  // A theme's sky is the whole image, so a key at `y` sits `y / height` of the way down it.
  const groundAt = (y: number) => (colors.sky ? skyColor(colors.sky, y / height) : colors.ground);
  // Each key is a short trail ending in its star, as the lines end.
  const keys = card.keys.flatMap(({ id: key, label, color, x, y }) => [
    h("path", {
      key: `${key}-trail`,
      d: `M${x + KEY_TRAIL.from},${y}H${x + KEY_TRAIL.to}`,
      stroke: `url(#${id}-key-${key})`,
      strokeWidth: 1.6,
      strokeLinecap: "round",
      fill: "none",
    }),
    star(`${key}-star`, x + KEY_TRAIL.to + 1, y, KEY_STAR_R, {
      fill: color,
      stroke: groundAt(y),
      strokeWidth: 1.5,
      paintOrder: "stroke",
    }),
    h(
      "text",
      {
        key,
        x: x + KEY_TRAIL.name,
        y,
        dy: NAME_DY,
        fontSize: LARGE.label,
        fill: colors.ink,
      },
      label,
    ),
  ]);
  return h(
    Fragment,
    null,
    h("rect", { width: w, height, fill: colors.page }),
    h(
      "defs",
      null,
      card.keys.map(({ id: key, color, x, y }) =>
        trailGradient(
          `${id}-key-${key}`,
          x + KEY_TRAIL.from,
          x + KEY_TRAIL.to,
          color,
          groundAt(y),
          0.3,
        ),
      ),
    ),
    h(
      "g",
      { transform: `translate(${card.origin.x},${card.origin.y})` },
      h(ChartDrawing, { id, layout: card.layout, decor, colors, xTicks }, children),
    ),
    h(
      "text",
      {
        x: yTitle.x,
        y: yTitle.y,
        dy: NAME_DY,
        textAnchor: "middle",
        fontSize: yTitle.fontSize,
        fill: colors.ink3,
        transform: `rotate(-90,${yTitle.x},${yTitle.y})`,
      },
      Y_TITLE.text,
    ),
    h(LogoMark, {
      x: watermark.logoX,
      y: watermark.logoY,
      width: watermark.logo,
      height: watermark.logo,
    }),
    h(
      "text",
      {
        x: watermark.textX,
        y: watermark.y,
        dy: NAME_DY,
        fontSize: watermark.fontSize,
        fill: colors.ink3,
      },
      WATERMARK_URL,
    ),
    ...keys,
  );
}

/** A view's chart in its theme, `pxWidth` by `pxHeight`. */
const chartCard = (
  chart: ChartOptions,
  fonts: CardFonts,
  pxWidth: number,
  pxHeight: number,
  place: LegendPlace,
  look: Look,
  id: string,
) => {
  const card = cardLayout(chart, fonts.chart, pxWidth, pxHeight, place, look);
  return h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: pxWidth,
      height: pxHeight,
      viewBox: `0 0 ${card.width} ${card.height}`,
      style: { fontFamily: CHART_FONT },
    },
    h(CardDrawing, { id, card, colors: chartInk(PALETTES[look.theme]) }),
  );
};

/**
 * The image for a view's chart, `pxWidth` by `pxHeight` (the link preview's 1200 by 630, or the
 * download's size), drawn as `look` says, in its theme, or the landing title without one.
 */
export function ShareCard({
  chart,
  fonts,
  pxWidth = CARD_WIDTH,
  pxHeight = CARD_HEIGHT,
  legend = null,
  look = defaultLook,
}: {
  chart: ChartOptions | null;
  fonts: CardFonts;
  pxWidth?: number;
  pxHeight?: number;
  /** Where the names go; null for an image's default. */
  legend?: LegendPlace | null;
  look?: Look;
}) {
  const id = useId();
  return chart && chart.series.length > 0
    ? chartCard(chart, fonts, pxWidth, pxHeight, placeNames(legend, true), look, id)
    : genericCard(fonts, id);
}
