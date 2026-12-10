import { describe, expect, it } from "vitest";
import { defaultView, formatView, parseView } from "./view";

describe("view URLs", () => {
  it("leaves the defaults out", () => {
    expect(formatView(defaultView)).toBe("");
    expect(formatView({ ...defaultView, repos: ["colinhacks/zod", "vercel/next.js"] })).toBe(
      "?repos=colinhacks/zod,vercel/next.js",
    );
  });

  it("round-trips every setting", () => {
    const view = {
      repos: ["denoland/deno", "vitejs/vite"],
      align: "date" as const,
      range: { from: 20454, to: 20600 },
      legend: "right" as const,
      aspect: "4:5" as const,
      stardust: false,
      sky: "night" as const,
      milestones: true,
    };
    const search = formatView(view);
    expect(search).toBe(
      "?repos=denoland/deno,vitejs/vite&range=2026-01-01..2026-05-27&legend=right&aspect=4:5&stardust=off&sky=night&milestones=on",
    );
    expect(parseView(search)).toEqual(view);
  });

  it("reads age ranges as day counts", () => {
    expect(parseView("?align=age&range=0..365").range).toEqual({ from: 0, to: 365 });
  });

  it("takes GitHub links and drops invalid, duplicate and unknown values", () => {
    const view = parseView(
      "?repos=a/b,A/B,nope,https://github.com/c/d&scale=log&range=zzz&legend=top&aspect=3:2&stardust=no&sky=day&milestones=yes&metric=new",
    );
    expect(view).toEqual({ ...defaultView, repos: ["a/b", "c/d"] });
  });
});
