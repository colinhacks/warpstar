// Kirby's mark, for the page and the link-preview image. Written with `createElement` in a `.ts` file,
// since Vercel's function builder follows a function's imports to `.ts` files only (see AGENTS.md).
import { createElement as h, useId, type SVGProps } from "react";

const SHADOW =
  "M32.55,15.7 Q34.35,12.82 35.52,16.02 L38.77,24.9 Q39.49,26.88 41.53,27.39 L50.71,29.69 Q54.01,30.52 51.33,32.62 L43.88,38.46 Q42.23,39.76 42.37,41.85 L43.02,51.29 Q43.25,54.69 40.43,52.79 L32.57,47.51 Q30.83,46.34 28.88,47.12 L20.1,50.65 Q16.94,51.92 17.88,48.65 L20.47,39.55 Q21.04,37.53 19.7,35.92 L13.63,28.66 Q11.45,26.05 14.84,25.92 L24.3,25.58 Q26.4,25.5 27.52,23.72 Z";
export const STAR =
  "M32.55,13 Q34.35,10.12 35.52,13.32 L38.77,22.2 Q39.49,24.18 41.53,24.69 L50.71,26.99 Q54.01,27.82 51.33,29.92 L43.88,35.76 Q42.23,37.06 42.37,39.15 L43.02,48.59 Q43.25,51.99 40.43,50.09 L32.57,44.81 Q30.83,43.64 28.88,44.42 L20.1,47.95 Q16.94,49.22 17.88,45.95 L20.47,36.85 Q21.04,34.83 19.7,33.22 L13.63,25.96 Q11.45,23.35 14.84,23.22 L24.3,22.88 Q26.4,22.8 27.52,21.02 Z";

const gradient = (id: string, [x1, y1, x2, y2]: number[], from: string, to: string) =>
  h(
    "linearGradient",
    { id, x1, y1, x2, y2, gradientUnits: "userSpaceOnUse" },
    h("stop", { offset: "0", stopColor: from }),
    h("stop", { offset: "1", stopColor: to }),
  );

/** Yellow star on a pink tile (matches `public/favicon.svg`). */
export function LogoMark(props: SVGProps<SVGSVGElement>) {
  const id = useId();
  const tileId = `${id}-tile`;
  const starId = `${id}-star`;
  return h(
    "svg",
    { viewBox: "0 0 64 64", "aria-hidden": true, ...props },
    h(
      "defs",
      null,
      gradient(tileId, [4, 4, 60, 60], "#ff68aa", "#dc5290"),
      gradient(starId, [20, 10, 44, 54], "#ffe761", "#f2c418"),
    ),
    h("rect", { x: "3", y: "3", width: "58", height: "58", rx: "16", fill: `url(#${tileId})` }),
    h("path", { d: SHADOW, fill: "#b5336f", opacity: "0.34" }),
    h("path", { d: STAR, fill: `url(#${starId})` }),
  );
}
