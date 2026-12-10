import { DAY_MS, parseRepoInput } from "./github.js";
import type { Sky } from "./palette.js";

export interface View {
  repos: string[];
  /** "age" lines every repo up at its first star. */
  align: "date" | "age";
  /** A dragged zoom, in UTC days (by date) or days since the first star (by age). */
  range: { from: number; to: number } | null;
  /** Where each repo's name goes: a legend under the chart or beside it, or at the lines' ends. */
  legend: "bottom" | "right" | "ends";
  /** The downloaded image's shape, which the page's chart is framed in. The link preview keeps its own. */
  aspect: Aspect;
  /** Whether each repo's trail sheds stardust, or is a plain line. */
  stardust: boolean;
  /** What the lines are drawn on: the page, or a night sky. */
  sky: Sky;
  /** Whether each line marks, with a small star, the day it reached each round count. */
  milestones: boolean;
}

/** How the chart is drawn, apart from what it shows. */
export type Look = Pick<View, "stardust" | "sky" | "milestones">;

export const ASPECTS = ["16:9", "1:1", "4:5"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const MAX_REPOS = 8;

export const defaultView: View = {
  repos: [],
  align: "date",
  range: null,
  legend: "bottom",
  aspect: "16:9",
  stardust: true,
  sky: "page",
  milestones: false,
};

/** How `view` draws the chart. */
export const lookOf = ({ stardust, sky, milestones }: View): Look => ({
  stardust,
  sky,
  milestones,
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
  const legend = params.get("legend");
  const aspect = ASPECTS.find((a) => a === params.get("aspect"));
  return {
    repos,
    align,
    range: parseRange(params.get("range"), align),
    legend: legend === "right" || legend === "ends" ? legend : "bottom",
    aspect: aspect ?? "16:9",
    stardust: params.get("stardust") !== "off",
    sky: params.get("sky") === "night" ? "night" : "page",
    milestones: params.get("milestones") === "on",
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
  if (view.range) {
    const format = view.align === "date" ? isoDay : String;
    parts.push(`range=${format(view.range.from)}..${format(view.range.to)}`);
  }
  if (view.legend !== "bottom") {
    parts.push(`legend=${view.legend}`);
  }
  if (view.aspect !== "16:9") {
    parts.push(`aspect=${view.aspect}`);
  }
  if (!view.stardust) {
    parts.push("stardust=off");
  }
  if (view.sky === "night") {
    parts.push("sky=night");
  }
  if (view.milestones) {
    parts.push("milestones=on");
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
};
