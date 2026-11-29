import { DAY_MS } from "./github";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-US");

/** 1,284 under ten thousand, 12.9K above it. */
export const formatCount = (value: number) =>
  Math.abs(value) < 10_000 ? full.format(Math.round(value)) : compact.format(value);

/** Axis ticks share one style: compact on an axis that reaches 10,000, in full below it. */
export const formatTicks = (ticks: number[]) => {
  const useCompact = ticks.some((t) => Math.abs(t) >= 10_000);
  return ticks.map((t) => (useCompact ? compact.format(t) : full.format(t)));
};

export const formatFull = (value: number) => full.format(Math.round(value));

export const formatRate = (value: number) =>
  value >= 100 ? formatCount(value) : value >= 10 ? value.toFixed(0) : value.toFixed(1);

export const formatPercent = (share: number) => `${Math.round(share * 100)}%`;

const dateFormats = {
  day: new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }),
  weekday: new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }),
  month: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
  monthShort: new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }),
};

export const formatDay = (day: number, style: keyof typeof dateFormats = "day") =>
  dateFormats[style].format(new Date(day * DAY_MS));

/** "3 days", "5 months", "2.4 years": the span a count of days covers. */
export const formatSpan = (days: number) => {
  if (days < 60) {
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  if (days < 730) {
    const months = Math.round(days / 30.44);
    return `${months} months`;
  }
  const years = days / 365.25;
  return `${years < 10 ? years.toFixed(1).replace(/\.0$/, "") : Math.round(years)} years`;
};

export const formatTime = (ms: number) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(ms));
