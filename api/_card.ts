// Renders the link-preview image: `ShareCard`, the page's own chart drawing, to SVG markup with React,
// then to a PNG with resvg. resvg reads fonts only as OpenType files, so `_fonts/` holds the page's
// fonts unwrapped from their web formats (xkcd Script as it is, Instrument Sans instanced at 400, and
// the name's Geist at 600). The page measures lettering on a canvas; here opentype.js reads the same widths from the font.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShareCard, type LegendPlace } from "../src/components/ShareCard.js";
import type { ChartOptions } from "../src/lib/chart.js";

const font = (file: string) => fileURLToPath(new URL(`./_fonts/${file}`, import.meta.url));
const FONT_FILES = [
  font("xkcd-script.otf"),
  font("instrument-sans-400.ttf"),
  font("geist-600.ttf"),
];

let metrics: { script: opentype.Font; wordmark: opentype.Font } | null = null;
const loadMetrics = () => {
  const parse = (path: string) => {
    const buffer = readFileSync(path);
    return opentype.parse(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length),
    );
  };
  return (metrics ??= { script: parse(FONT_FILES[0]!), wordmark: parse(FONT_FILES[2]!) });
};

const measureWith = (font: opentype.Font) => (text: string, size: number) =>
  font.getAdvanceWidth(text, size, { kerning: true });

/** The card's SVG markup, for a view's chart or, with none, the generic card. */
export const cardSvg = (chart: ChartOptions | null, legend: LegendPlace = "bottom") => {
  const { script, wordmark } = loadMetrics();
  const fonts = { script: measureWith(script), wordmark: measureWith(wordmark) };
  return renderToStaticMarkup(createElement(ShareCard, { chart, fonts, legend }));
};

/** The card as a PNG. */
export const renderCard = (chart: ChartOptions | null, legend?: LegendPlace) =>
  new Resvg(cardSvg(chart, legend), {
    font: { loadSystemFonts: false, fontFiles: FONT_FILES, defaultFontFamily: "xkcd Script" },
  })
    .render()
    .asPng();
