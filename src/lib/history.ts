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
