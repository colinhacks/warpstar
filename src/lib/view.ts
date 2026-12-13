import { DAY_MS, parseRepoInput } from "./github.js";
import { THEMES, type Theme } from "./palette.js";

/** Where each repo's name goes: at its line's end, or in a legend under the chart or beside it. */
export type Legend = "ends" | "bottom" | "right";
const LEGENDS: Legend[] = ["ends", "bottom", "right"];

export interface View {
  repos: string[];
  /** "age" lines every repo up at its first star. */
  align: "date" | "age";
  /** A dragged zoom, in UTC days (by date) or days since the first star (by age). */
  range: { from: number; to: number } | null;
  /** Where each repo's name goes; null for the default, which `placeNames` gives. */
  legend: Legend | null;
  /** The downloaded image's shape, which the page's chart is framed in. The link preview keeps its own. */
  aspect: Aspect;
  /** Whether each repo's trail sheds stardust, or is a plain line. */
  stardust: boolean;
  /**
   * The theme the link was made in, which the page, the PNG and the link preview take; null for the
   * default (Sunny).
   */
  theme: Theme | null;
}

/**
 * Where a chart names its repos: where `legend` says, or by default at the lines' ends in an image
 * and the page's frame, and under a phone's chart, which names at the ends would narrow.
 */
export const placeNames = (legend: Legend | null, framed: boolean): Legend =>
  legend ?? (framed ? "ends" : "bottom");

/** How the chart is drawn, apart from what it shows. */
export type Look = Pick<View, "stardust"> & { theme: Theme };

export const ASPECTS = ["16:9", "1:1", "4:5"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const MAX_REPOS = 8;

export const defaultView: View = {
  repos: [],
  align: "date",
  range: null,
  legend: null,
  aspect: "16:9",
  stardust: true,
  theme: null,
};

/** How `view` draws the chart, in `theme` where the view doesn't name one. */
export const lookOf = ({ stardust, theme }: View, fallback: Theme = "sunny"): Look => ({
  stardust,
  theme: theme ?? fallback,
});
export const defaultLook = lookOf(defaultView);

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const parseDay = (value: string, align: View["align"]) => {
  if (align === "age") {
    return /^\d+$/.test(value) ? Number(value) : null;
  }
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / DAY_MS);
};

const parseRange = (value: string | null, align: View["align"]): View["range"] => {
  const [a, b] = value?.split("..") ?? [];
  const from = a === undefined ? null : parseDay(a, align);
  const to = b === undefined ? null : parseDay(b, align);
  return from !== null && to !== null && to > from ? { from, to } : null;
};

/** Reads the view from the query string. Unknown or bad values fall back to the defaults. */
export const parseView = (search: string): View => {
  const params = new URLSearchParams(search);
  const repos: string[] = [];
  for (const value of (params.get("repos") ?? "").split(",")) {
    const name = parseRepoInput(value);
    if (
      name &&
      repos.length < MAX_REPOS &&
      !repos.some((r) => r.toLowerCase() === name.toLowerCase())
    ) {
      repos.push(name);
    }
  }
  const align = params.get("align") === "age" ? "age" : "date";
  const aspect = ASPECTS.find((a) => a === params.get("aspect"));
  // A link from before the themes said `sky=night`.
  const theme =
    THEMES.find((t) => t === params.get("theme")) ??
    (params.get("sky") === "night" ? "dusk" : null);
  return {
    repos,
    align,
    range: parseRange(params.get("range"), align),
    legend: LEGENDS.find((l) => l === params.get("legend")) ?? null,
    aspect: aspect ?? "16:9",
    stardust: params.get("stardust") !== "off",
    theme,
  };
};

/** The query string for a view, listing only what differs from the defaults. */
export const formatView = (view: View) => {
  const parts: string[] = [];
  if (view.repos.length > 0) {
    // Slashes and commas stay readable; URLSearchParams would escape them.
    parts.push(`repos=${view.repos.map(encodeURIComponent).join(",").replaceAll("%2F", "/")}`);
  }
  if (view.align === "age") {
    parts.push("align=age");
  }
  if (view.repos.length > 0 && view.range) {
    const format = view.align === "date" ? isoDay : String;
    parts.push(`range=${format(view.range.from)}..${format(view.range.to)}`);
  }
  if (view.legend) {
    parts.push(`legend=${view.legend}`);
  }
  if (view.aspect !== "16:9") {
    parts.push(`aspect=${view.aspect}`);
  }
  if (!view.stardust) {
    parts.push("stardust=off");
  }
  if (view.theme) {
    parts.push(`theme=${view.theme}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
};
