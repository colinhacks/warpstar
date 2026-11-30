import { DAY_MS, type StarHistory } from "./github";

export type Interval = "day" | "week" | "month";

export const lastDay = (history: StarHistory) => history.start + history.daily.length - 1;

export const cumulative = (daily: number[]) => {
  const totals = Array.from<number>({ length: daily.length });
  let sum = 0;
  for (let i = 0; i < daily.length; i++) {
    sum += daily[i] ?? 0;
    totals[i] = sum;
  }
  return totals;
};

export interface Bucket {
  /** First day the bucket covers (UTC day, or days since the first star when aligned by age). */
  x: number;
  /** One past the last day the bucket covers. */
  end: number;
  value: number;
  /** The bucket runs past the data on either side, so its total is still growing or starts mid-way. */
  partial: boolean;
}

const MONTH_DAYS = 30;

const calendarBucketStart = (day: number, interval: Interval) => {
  if (interval === "day") {
    return day;
  }
  const date = new Date(day * DAY_MS);
  return interval === "week"
    ? day - date.getUTCDay()
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth()) / DAY_MS;
};

const calendarBucketEnd = (start: number, interval: Interval) => {
  if (interval === "day") {
    return start + 1;
  }
  const date = new Date(start * DAY_MS);
  return interval === "week"
    ? start + 7
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1) / DAY_MS;
};

/** The bucket that contains `x`, as [start, end), in the same units as `x`. */
export const bucketAt = (
  x: number,
  interval: Interval,
  align: "date" | "age",
): [number, number] => {
  if (align === "age") {
    const size = interval === "day" ? 1 : interval === "week" ? 7 : MONTH_DAYS;
    const start = Math.floor(x / size) * size;
    return [start, start + size];
  }
  const start = calendarBucketStart(x, interval);
  return [start, calendarBucketEnd(start, interval)];
};

/**
 * Sums daily stars into day, week or month buckets. Calendar buckets follow GitHub's Sunday weeks
 * and calendar months; age buckets count 1, 7 or 30 days from the first star.
 */
export const bucketize = (
  history: StarHistory,
  interval: Interval,
  align: "date" | "age",
): Bucket[] => {
  const buckets: Bucket[] = [];
  const size = interval === "day" ? 1 : interval === "week" ? 7 : MONTH_DAYS;
  const first = history.start;
  const last = lastDay(history);
  let current: Bucket | null = null;

  for (let day = first; day <= last; day++) {
    const x: number =
      align === "age"
        ? Math.floor((day - first) / size) * size
        : calendarBucketStart(day, interval);
    if (!current || current.x !== x) {
      const end: number = align === "age" ? x + size : calendarBucketEnd(x, interval);
      const startDay: number = align === "age" ? first + x : x;
      current = { x, end, value: 0, partial: startDay < first };
      buckets.push(current);
    }
    current.value += history.daily[day - first] ?? 0;
  }

  const tail = buckets.at(-1);
  if (tail) {
    const tailLastDay = align === "age" ? first + tail.end - 1 : tail.end - 1;
    tail.partial ||= tailLastDay > last;
  }
  return buckets;
};

/**
 * Ticks for a log axis over [lo, hi]: 1, 2 and 5 times powers of ten, thinned to powers of ten
 * when there are too many. A range too narrow to hold three of those gets plain linear steps.
 */
export const logTicks = (lo: number, hi: number): number[] => {
  const ticks: number[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) {
      const value = m * 10 ** e;
      if (value >= lo && value <= hi) {
        ticks.push(value);
      }
    }
  }
  if (ticks.length > 7) {
    return ticks.filter((t) => String(t).startsWith("1"));
  }
  if (ticks.length >= 3) {
    return ticks;
  }
  const step = 10 ** Math.floor(Math.log10((hi - lo) / 3));
  const nice = [1, 2, 5, 10].map((m) => m * step).find((s) => (hi - lo) / s <= 5) ?? step * 10;
  const linear: number[] = [];
  for (let t = Math.ceil(lo / nice) * nice; t <= hi; t += nice) {
    linear.push(Math.round(t));
  }
  return linear;
};

export interface RepoStats {
  /** Total stars at the end of the window. */
  total: number;
  gained: number;
  days: number;
  perDay: number;
  best: { day: number; count: number } | null;
  /** Share of days in the window with at least one star, 0 to 1. */
  activeShare: number;
}

/** Stats over `[from, to]`, both UTC days and inclusive, clamped to the history. */
export const statsFor = (history: StarHistory, from: number, to: number): RepoStats => {
  const end = lastDay(history);
  const lo = Math.max(from, history.start);
  const hi = Math.min(to, end);
  let totalBefore = 0;
  for (let i = 0; i < lo - history.start; i++) {
    totalBefore += history.daily[i] ?? 0;
  }
  if (hi < lo) {
    const total = hi < history.start ? 0 : totalBefore;
    return { total, gained: 0, days: 0, perDay: 0, best: null, activeShare: 0 };
  }

  let gained = 0;
  let active = 0;
  let best: RepoStats["best"] = null;
  for (let day = lo; day <= hi; day++) {
    const count = history.daily[day - history.start] ?? 0;
    gained += count;
    if (count > 0) {
      active++;
    }
    if (count > 0 && (!best || count > best.count)) {
      best = { day, count };
    }
  }
  const days = hi - lo + 1;
  return {
    total: totalBefore + gained,
    gained,
    days,
    perDay: gained / days,
    best,
    activeShare: active / days,
  };
};

export interface Forecast {
  /** Stars per day, from a least-squares line through the recent cumulative totals. */
  slope: number;
  from: { day: number; value: number };
  to: { day: number; value: number };
}

/**
 * Projects the total `ahead` days past the last day, from a least-squares fit of the cumulative
 * totals over the last `lookback` days. Returns null when there are fewer than two days to fit.
 */
export const forecast = (
  history: StarHistory,
  lookback: number,
  ahead: number,
): Forecast | null => {
  const totals = cumulative(history.daily);
  const n = Math.min(lookback, totals.length);
  if (n < 2) {
    return null;
  }
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = totals.length - n; i < totals.length; i++) {
    const y = totals[i] ?? 0;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const slope = Math.max(0, (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX));
  const day = lastDay(history);
  const value = totals.at(-1) ?? 0;
  return {
    slope,
    from: { day, value },
    to: { day: day + ahead, value: Math.round(value + slope * ahead) },
  };
};
