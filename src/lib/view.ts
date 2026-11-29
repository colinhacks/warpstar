import { DAY_MS, parseRepoInput } from "./github";
import type { Interval } from "./history";

export const PRESETS = ["1m", "3m", "6m", "1y", "all"] as const;
export type Preset = (typeof PRESETS)[number];

export const PRESET_DAYS: Record<Exclude<Preset, "all">, number> = {
  "1m": 30,
  "3m": 91,
  "6m": 182,
  "1y": 365,
};

export type Range = { preset: Preset } | { from: number; to: number };

export interface View {
  repos: string[];
  metric: "total" | "new";
  scale: "linear" | "log";
  align: "date" | "age";
  interval: Interval | "auto";
  range: Range;
  forecast: boolean;
}

export const MAX_REPOS = 8;

export const defaultView: View = {
  repos: [],
  metric: "total",
  scale: "linear",
  align: "date",
  interval: "auto",
  range: { preset: "all" },
  forecast: false,
};

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const parseIsoDay = (value: string) => {
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / DAY_MS);
};

const parseRange = (value: string | null, align: View["align"]): Range => {
  if (!value) {
    return defaultView.range;
  }
  if ((PRESETS as readonly string[]).includes(value)) {
    return { preset: value as Preset };
  }
  const [a, b] = value.split("..");
  if (a === undefined || b === undefined) {
    return defaultView.range;
  }
  const from = align === "date" ? parseIsoDay(a) : Number.parseInt(a, 10);
  const to = align === "date" ? parseIsoDay(b) : Number.parseInt(b, 10);
  if (from === null || to === null || Number.isNaN(from) || Number.isNaN(to) || to <= from) {
    return defaultView.range;
  }
  return { from, to };
};

const formatRange = (range: Range, align: View["align"]) => {
  if ("preset" in range) {
    return range.preset;
  }
  return align === "date"
    ? `${isoDay(range.from)}..${isoDay(range.to)}`
    : `${range.from}..${range.to}`;
};

const oneOf = <T extends string>(value: string | null, options: readonly T[], fallback: T): T =>
  value !== null && (options as readonly string[]).includes(value) ? (value as T) : fallback;

/**
 * Reads the view from the query string. Also reads StarTrack's `#/preload?r=owner,repo` links.
 */
export const parseView = (search: string, hash = ""): View => {
  const params = new URLSearchParams(search);
  const repos = (params.get("repos") ?? "").split(",");

  const legacy = hash.match(/^#\/preload\?(.*)$/);
  if (legacy?.[1]) {
    for (const value of new URLSearchParams(legacy[1]).getAll("r")) {
      repos.push(value.replace(",", "/"));
    }
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const repo of repos) {
    const name = parseRepoInput(repo);
    if (name && !seen.has(name.toLowerCase()) && unique.length < MAX_REPOS) {
      seen.add(name.toLowerCase());
      unique.push(name);
    }
  }

  const align = oneOf(params.get("align"), ["date", "age"], defaultView.align);
  return {
    repos: unique,
    metric: oneOf(params.get("metric"), ["total", "new"], defaultView.metric),
    scale: oneOf(params.get("scale"), ["linear", "log"], defaultView.scale),
    align,
    interval: oneOf(params.get("interval"), ["auto", "day", "week", "month"], "auto"),
    range: parseRange(params.get("range"), align),
    forecast: params.get("forecast") === "1",
  };
};

/** The query string for a view, listing only what differs from the defaults. */
export const formatView = (view: View) => {
  const parts: string[] = [];
  if (view.repos.length > 0) {
    // Slashes and commas stay readable; URLSearchParams would escape them.
    parts.push(`repos=${view.repos.map(encodeURIComponent).join(",").replaceAll("%2F", "/")}`);
  }
  const add = (key: string, value: string, fallback: string) => {
    if (value !== fallback) {
      parts.push(`${key}=${encodeURIComponent(value)}`);
    }
  };
  add("metric", view.metric, defaultView.metric);
  add("scale", view.scale, defaultView.scale);
  add("align", view.align, defaultView.align);
  add("interval", view.interval, defaultView.interval);
  add("range", formatRange(view.range, view.align), "all");
  add("forecast", view.forecast ? "1" : "0", "0");
  return parts.length > 0 ? `?${parts.join("&")}` : "";
};
