import { DAY_MS } from "./github";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-US");

/** Axis ticks share one style: compact on an axis that reaches 10,000, in full below it. */
export const formatTicks = (ticks: number[]) => {
  const useCompact = ticks.some((t) => Math.abs(t) >= 10_000);
  return ticks.map((t) => (useCompact ? compact.format(t) : full.format(t)));
};

export const formatFull = (value: number) => full.format(Math.round(value));

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const formatDay = (day: number) => dayFormat.format(new Date(day * DAY_MS));

export const formatTime = (ms: number) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(ms));
