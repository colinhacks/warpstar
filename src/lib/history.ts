import type { StarHistory } from "./github.js";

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
