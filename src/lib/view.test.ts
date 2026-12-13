import { describe, expect, it } from "vitest";
import { defaultView, formatView, parseView, placeNames } from "./view";

describe("view URLs", () => {
  it("leaves the defaults out, and drops a zoom range when there are no repos", () => {
    expect(formatView(defaultView)).toBe("");
    expect(formatView({ ...defaultView, range: { from: 20454, to: 20600 } })).toBe("");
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
      theme: "dusk" as const,
    };
    const search = formatView(view);
    expect(search).toBe(
      "?repos=denoland/deno,vitejs/vite&range=2026-01-01..2026-05-27&legend=right&aspect=4:5&stardust=off&theme=dusk",
    );
    expect(parseView(search)).toEqual(view);
  });

  it("names the repos at the lines' ends by default, and under a phone's chart", () => {
    expect(parseView("?repos=a/b").legend).toBeNull();
    expect(placeNames(null, true)).toBe("ends");
    expect(placeNames(null, false)).toBe("bottom");
    expect(placeNames("ends", false)).toBe("ends");
    expect(placeNames("right", true)).toBe("right");
    // Names picked for the lines' ends travel in the link, to a phone too.
    expect(formatView({ ...defaultView, legend: "ends" })).toBe("?legend=ends");
    expect(parseView("?legend=ends").legend).toBe("ends");
  });

  it("reads an old link's night sky as Dusk", () => {
    expect(parseView("?sky=night").theme).toBe("dusk");
    expect(parseView("?sky=night&theme=midnight").theme).toBe("midnight");
  });

  it("reads age ranges as day counts", () => {
    expect(parseView("?align=age&range=0..365").range).toEqual({ from: 0, to: 365 });
  });

  it("takes GitHub links and drops invalid, duplicate and unknown values", () => {
    const view = parseView(
      "?repos=a/b,A/B,nope,https://github.com/c/d&scale=log&range=zzz&legend=top&aspect=3:2&stardust=no&sky=day&theme=noon&milestones=yes&metric=new",
    );
    expect(view).toEqual({ ...defaultView, repos: ["a/b", "c/d"] });
  });
});
