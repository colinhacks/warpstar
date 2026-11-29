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
      repos: ["denoland/deno", "oven-sh/bun"],
      metric: "new" as const,
      scale: "log" as const,
      align: "date" as const,
      interval: "week" as const,
      range: { from: 20454, to: 20600 },
      forecast: true,
    };
    const search = formatView(view);
    expect(search).toBe(
      "?repos=denoland/deno,oven-sh/bun&metric=new&scale=log&interval=week&range=2026-01-01..2026-05-27&forecast=1",
    );
    expect(parseView(search)).toEqual(view);
  });

  it("reads age ranges as day offsets", () => {
    expect(parseView("?align=age&range=0..365").range).toEqual({ from: 0, to: 365 });
  });

  it("reads StarTrack's preload links", () => {
    expect(parseView("", "#/preload?r=seladb,pickledb-rs&r=colinhacks,zod").repos).toEqual([
      "seladb/pickledb-rs",
      "colinhacks/zod",
    ]);
  });

  it("drops invalid and duplicate repos and bad values", () => {
    const view = parseView("?repos=a/b,A/B,nope,https://github.com/c/d&metric=bogus&range=zzz");
    expect(view.repos).toEqual(["a/b", "c/d"]);
    expect(view.metric).toBe("total");
    expect(view.range).toEqual({ preset: "all" });
  });
});
