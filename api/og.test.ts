import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubError, type RepoData } from "../src/lib/github";
import { DUSK, MIDNIGHT } from "../src/lib/palette";
import { parseView } from "../src/lib/view";
import { loadRepo } from "./_load";
import { GET, viewChart } from "./og";

vi.mock("./_load", () => ({ loadRepo: vi.fn() }));

afterEach(() => vi.mocked(loadRepo).mockReset());

/** A repo that gains `perDay` stars a day for a year from `start`. */
const repo = (fullName: string, start: number, perDay: number): RepoData => ({
  meta: {
    fullName,
    description: null,
    stars: perDay * 365,
    avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
    htmlUrl: `https://github.com/${fullName}`,
    createdAt: "2024-01-01T00:00:00Z",
  },
  history: { start, daily: Array.from({ length: 365 }, () => perDay) },
  fetchedAt: Date.now(),
});

const REPOS: Record<string, RepoData> = {
  "colinhacks/zod": repo("colinhacks/zod", 19_700, 30),
  "vercel/swr": repo("vercel/swr", 19_800, 12),
};

const serve = () =>
  vi.mocked(loadRepo).mockImplementation(async (name) => {
    const data = REPOS[name];
    return data
      ? { data, stale: false }
      : { error: new GitHubError("not_found", `${name} wasn't found.`) };
  });

/** The width and height in a PNG's header. */
const pngSize = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  expect(new TextDecoder().decode(bytes.slice(1, 4))).toBe("PNG");
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

const og = async (query: string) => {
  const response = await GET(new Request(`http://localhost/api/og${query}`));
  return { response, bytes: new Uint8Array(await response.arrayBuffer()) };
};

describe("GET /api/og", () => {
  it("draws a view's chart as a 1200 by 630 PNG, cached for a day", async () => {
    serve();
    const { response, bytes } = await og("?repos=colinhacks/zod,vercel/swr&theme=dusk");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");
    expect(pngSize(bytes)).toEqual({ width: 1200, height: 630 });
    expect(loadRepo).toHaveBeenCalledWith("colinhacks/zod");
  });

  it("leaves out a repo that doesn't load, and is cached briefly", async () => {
    serve();
    const { response, bytes } = await og("?repos=colinhacks/zod,nobody/nothing");
    expect(pngSize(bytes)).toEqual({ width: 1200, height: 630 });
    expect(response.headers.get("cache-control")).toContain("s-maxage=600");
  });

  it("draws the generic card when nothing loads", async () => {
    serve();
    const missing = await og("?repos=nobody/nothing");
    expect(pngSize(missing.bytes)).toEqual({ width: 1200, height: 630 });
    vi.mocked(loadRepo).mockRejectedValue(new Error("box exploded"));
    const failed = await og("?repos=colinhacks/zod");
    expect(failed.response.status).toBe(200);
    expect(failed.response.headers.get("cache-control")).toContain("s-maxage=600");
  });

  it("draws the generic card for no repos, or only junk, without loading anything", async () => {
    for (const query of ["", "?repos=%3Cscript%3E,../../etc"]) {
      const { response, bytes } = await og(query);
      expect(pngSize(bytes)).toEqual({ width: 1200, height: 630 });
      expect(response.headers.get("cache-control")).toContain("s-maxage=86400");
    }
    expect(loadRepo).not.toHaveBeenCalled();
  });
});

describe("viewChart", () => {
  it("colors each repo by its place in the link, as the page does, past one that failed", () => {
    const view = parseView(
      "?repos=nobody/nothing,colinhacks/zod,vercel/swr&range=2024-01-01..2024-06-01",
    );
    const chart = viewChart(view, [null, REPOS["colinhacks/zod"]!, REPOS["vercel/swr"]!]);
    expect(chart?.series.map((s) => [s.label, s.color])).toEqual([
      ["colinhacks/zod", MIDNIGHT.series[1]],
      ["vercel/swr", MIDNIGHT.series[2]],
    ]);
    const night = viewChart({ ...view, theme: "dusk" }, [null, REPOS["colinhacks/zod"]!, null]);
    expect(night?.series.map((s) => s.color)).toEqual([DUSK.series[1]]);
    expect(chart?.zoomed).toBe(true);
    expect(chart?.domain).toEqual([
      Date.UTC(2024, 0, 1) / 86_400_000,
      Date.UTC(2024, 5, 1) / 86_400_000,
    ]);
  });

  it("draws a renamed repo named twice once", () => {
    const zod = REPOS["colinhacks/zod"]!;
    const chart = viewChart(parseView("?repos=colinhacks/zod,old/zod"), [zod, zod]);
    expect(chart?.series).toHaveLength(1);
  });
});
