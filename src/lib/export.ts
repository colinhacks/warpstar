import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  CARD_WIDTH,
  DOWNLOAD_HEIGHT,
  ShareCard,
  type CardFonts,
  type LegendPlace,
} from "../components/ShareCard";
import type { ChartOptions } from "./chart";
import { DAY_MS, type RepoData } from "./github";
import { cumulative } from "./history";
import { XKCD_FONT } from "./lettering";

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const download = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const fileStem = (repos: RepoData[]) =>
  repos.length === 1 && repos[0]
    ? `${repos[0].meta.fullName.replace("/", "-")}-stars`
    : "star-history";

export const downloadCsv = (repos: RepoData[]) => {
  const lines = ["repo,date,stars,total"];
  for (const { meta, history } of repos) {
    const totals = cumulative(history.daily);
    history.daily.forEach((stars, i) => {
      lines.push(`${meta.fullName},${isoDay(history.start + i)},${stars},${totals[i] ?? 0}`);
    });
  }
  download(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }), `${fileStem(repos)}.csv`);
};

let fontData: Promise<string> | null = null;
const embeddedFont = () =>
  (fontData ??= fetch("/fonts/xkcd-script.woff")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`The chart font answered ${response.status}.`);
      }
      return response.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    )
    .catch((error: unknown) => {
      // Let the next click try again.
      fontData = null;
      throw error;
    }));

let context: CanvasRenderingContext2D | null = null;
const measureIn =
  (font: (size: number) => string) =>
  (text: string, size: number): number => {
    context ??= document.createElement("canvas").getContext("2d");
    if (!context) {
      return text.length * size * 0.5;
    }
    context.font = font(size);
    return context.measureText(text).width;
  };

/** The share image's lettering, measured on a canvas in the page's own fonts. */
export const CARD_FONTS: CardFonts = {
  script: measureIn((size) => `${size}px ${XKCD_FONT}`),
  wordmark: measureIn((size) => `600 ${size}px Geist`),
};

export interface ImageSize {
  width: number;
  height: number;
}

/** The downloaded image's size until the visitor sets another: 16:9, the shape X shows whole in a feed. */
export const DEFAULT_IMAGE_SIZE: ImageSize = { width: CARD_WIDTH, height: DOWNLOAD_HEIGHT };

/**
 * Downloads the shared image of `chart` at `size`. An SVG drawn as an image can't reach the page's
 * fonts, so the handwriting travels inside it.
 */
export const downloadImage = async (
  chart: ChartOptions,
  filename: string,
  { width, height }: ImageSize = DEFAULT_IMAGE_SIZE,
  legend?: LegendPlace,
) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() =>
    root.render(
      createElement(ShareCard, {
        chart,
        fonts: CARD_FONTS,
        pxWidth: width,
        pxHeight: height,
        legend,
      }),
    ),
  );
  const svg = host.firstElementChild as SVGSVGElement;
  root.unmount();
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `@font-face { font-family: "xkcd Script"; src: url(${await embeddedFont()}) format("woff"); }`;
  svg.prepend(style);

  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }),
  );
  const image = new Image(width, height);
  image.src = url;
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob) {
    download(blob, filename);
  }
};
