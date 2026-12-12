import { DAY_MS } from "./github.js";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-US");

/** Axis ticks share one style: compact on an axis that reaches 10,000, in full below it. */
export const formatTicks = (ticks: number[]) => {
  const useCompact = ticks.some((t) => Math.abs(t) >= 10_000);
  return ticks.map((t) => (useCompact ? compact.format(t) : full.format(t)));
};

export const formatFull = (value: number) => full.format(Math.round(value));

const scaled = (value: number, unit: number, suffix: string) => {
  const tenths = Math.round((value * 10) / unit);
  return tenths < 1000 ? `${tenths / 10}${suffix}` : `${Math.round(value / unit)}${suffix}`;
};

/**
 * A count as GitHub's counters write it: in full below 1,000, then thousands to one decimal without a
 * trailing ".0" ("1k", "14.8k"), and whole from 100k ("144k"), rounded half up. Millions follow the
 * same steps.
 */
export const formatCompact = (value: number) => {
  const n = Math.round(value);
  if (n < 1000) {
    return String(n);
  }
  return Math.round(n / 1000) < 1000 ? scaled(n, 1000, "k") : scaled(n, 1_000_000, "m");
};

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const formatDay = (day: number) => dayFormat.format(new Date(day * DAY_MS));

export const formatTime = (ms: number) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(ms));

const utc = (day: number) => new Date(day * DAY_MS);
const monthDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * A zoomed range, short enough for the sidebar: "Mar 4 – Apr 20, 2024" within a few months of one
 * year, "Mar – Jun 2024" across more of it, "Mar 2019 – Jun 2021" across years, and "Days 120–900"
 * on a timeline counted from each first star.
 */
export const formatRange = (range: { from: number; to: number }, align: "date" | "age") => {
  if (!Number.isFinite(range.from) || !Number.isFinite(range.to)) {
    return "";
  }
  if (align === "age") {
    return `Days ${formatFull(range.from)}–${formatFull(range.to)}`;
  }
  const from = utc(range.from);
  const to = utc(range.to);
  const year = to.getUTCFullYear();
  if (from.getUTCFullYear() !== year) {
    return `${monthYear.format(from)} – ${monthYear.format(to)}`;
  }
  return range.to - range.from < 120
    ? `${monthDay.format(from)} – ${monthDay.format(to)}, ${year}`
    : `${month.format(from)} – ${month.format(to)} ${year}`;
};
