import { afterEach, describe, expect, it, vi } from "vitest";
import type { RepoData } from "../src/lib/github";
import { readRepo, writeRepo } from "./_db";
import { resetBudget } from "./_load";
import { FRESH_MS, GET } from "./repo";

vi.mock("./_db", () => ({ readRepo: vi.fn(async () => null), writeRepo: vi.fn(async () => {}) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(readRepo).mockReset().mockResolvedValue(null);
  vi.mocked(writeRepo).mockClear();
  resetBudget();
});

const stubGitHub = (handler: (url: URL) => Response) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => handler(new URL(String(input)))),
  );

const zodRepo = () =>
  Response.json({
    private: false,
    full_name: "colinhacks/zod",
    description: null,
    stargazers_count: 2,
    html_url: "https://github.com/colinhacks/zod",
    created_at: "2020-03-07T20:59:08Z",
    owner: { avatar_url: "https://avatars.githubusercontent.com/u/3084745?v=4" },
  });

const stored = (ageMs: number): RepoData => ({
  meta: {
    fullName: "colinhacks/zod",
    description: null,
    stars: 1,
    avatarUrl: "https://avatars.githubusercontent.com/u/3084745?v=4",
    htmlUrl: "https://github.com/colinhacks/zod",
    createdAt: "2020-03-07T20:59:08Z",
  },
  history: { start: 20000, daily: [1] },
  fetchedAt: Date.now() - ageMs,
});

const rateLimited = () =>
  Response.json(
    { message: "API rate limit exceeded" },
    { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1" } },
  );

describe("GET /api/repo from the box", () => {
  const zod = () => GET(new Request("http://localhost/api/repo?name=colinhacks/zod"));

  it("serves a stored copy under six hours old without asking GitHub", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS - 60_000));
    stubGitHub(() => {
      throw new Error("GitHub was asked");
    });
    const response = await zod();
    expect(response.status).toBe(200);
    expect((await response.json()).meta.stars).toBe(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks GitHub again for an older copy, and stores the answer", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    stubGitHub((url) => (url.pathname.endsWith("/history") ? Response.json([]) : zodRepo()));
    const response = await zod();
    expect((await response.json()).meta.stars).toBe(2);
    expect(writeRepo).toHaveBeenCalledWith(
      "colinhacks/zod",
      expect.objectContaining({ meta: expect.objectContaining({ stars: 2 }) }),
    );
  });

  it("serves the older copy when GitHub is out of requests", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    stubGitHub(rateLimited);
    const response = await zod();
    expect(response.status).toBe(200);
    expect((await response.json()).meta.stars).toBe(1);
  });

  it("serves the stored copy however old, without GitHub, when asked for it alone", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    stubGitHub(() => {
      throw new Error("GitHub was asked");
    });
    const response = await GET(new Request("http://localhost/api/repo?name=colinhacks/zod&stored"));
    expect(response.status).toBe(200);
    expect((await response.json()).meta.stars).toBe(1);
    vi.mocked(readRepo).mockResolvedValue(null);
    const missing = await GET(new Request("http://localhost/api/repo?name=colinhacks/zod&stored"));
    expect(missing.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks GitHub only for the weeks since the stored copy", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    stubGitHub((url) =>
      url.pathname.endsWith("/history")
        ? Response.json([], {
            headers: { link: '<https://api.github.com/x?page=40>; rel="last"' },
          })
        : zodRepo(),
    );
    await zod();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(writeRepo).toHaveBeenCalledWith(
      "colinhacks/zod",
      expect.objectContaining({ history: expect.objectContaining({ start: 20000 }) }),
    );
  });

  it("stops asking GitHub once it says the requests are used up, until they reset", async () => {
    const inAnHour = String(Math.floor(Date.now() / 1000) + 3600);
    stubGitHub(() =>
      Response.json(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: {
            "x-ratelimit-limit": "5000",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": inAnHour,
          },
        },
      ),
    );
    expect((await zod()).status).toBe(429);
    const asked = vi.mocked(fetch).mock.calls.length;
    expect((await zod()).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(asked);
  });

  it("never serves a stored copy of a repo GitHub now calls missing", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    stubGitHub(() => Response.json({ message: "Not Found" }, { status: 404 }));
    const response = await zod();
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("colinhacks/zod");
  });
});

describe("GET /api/repo on a signed-in visitor's token", () => {
  const zod = () =>
    GET(
      new Request("http://localhost/api/repo?name=colinhacks/zod", {
        headers: { Authorization: "Bearer visitor-token" },
      }),
    );
  const lines = async (response: Response) =>
    (await response.text())
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);

  it("asks GitHub on that token, stores the answer, streams its progress, and is never cached", async () => {
    stubGitHub((url) => (url.pathname.endsWith("/history") ? Response.json([]) : zodRepo()));
    const response = await zod();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Vercel-CDN-Cache-Control")).toBeNull();
    const sent = await lines(response);
    expect(sent.some((line) => "progress" in line)).toBe(true);
    expect((sent.at(-1)!.data as RepoData).meta.stars).toBe(2);
    expect(writeRepo).toHaveBeenCalledWith(
      "colinhacks/zod",
      expect.objectContaining({ meta: expect.objectContaining({ stars: 2 }) }),
    );
    for (const [, init] of vi.mocked(fetch).mock.calls) {
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer visitor-token");
    }
  });

  it("answers a spent limit with the error, not an older copy, and leaves Warpstar's own budget alone", async () => {
    vi.mocked(readRepo).mockResolvedValue(stored(FRESH_MS + 60_000));
    const inAnHour = String(Math.floor(Date.now() / 1000) + 3600);
    stubGitHub(() =>
      Response.json(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": inAnHour },
        },
      ),
    );
    expect((await lines(await zod())).at(-1)?.error).toBe("rate_limited");
    vi.mocked(readRepo).mockResolvedValue(null);
    stubGitHub((url) => (url.pathname.endsWith("/history") ? Response.json([]) : zodRepo()));
    const response = await GET(new Request("http://localhost/api/repo?name=colinhacks/zod"));
    expect(response.status).toBe(200);
  });
});

describe("GET /api/repo", () => {
  it("returns the history with an edge cache header", async () => {
    stubGitHub((url) =>
      url.pathname.endsWith("/history")
        ? Response.json([{ week: 1793491200, total: 1, days: [0, 1, 0, 0, 0, 0, 0] }])
        : Response.json({
            private: false,
            full_name: "colinhacks/zod",
            description: null,
            stargazers_count: 1,
            html_url: "https://github.com/colinhacks/zod",
            created_at: "2020-03-07T20:59:08Z",
            owner: { avatar_url: "https://avatars.githubusercontent.com/u/3084745?v=4" },
          }),
    );
    const response = await GET(new Request("http://localhost/api/repo?name=ColinHacks/Zod"));
    expect(response.status).toBe(200);
    expect(response.headers.get("vercel-cdn-cache-control")).toContain("max-age=3600");
    const body = await response.json();
    expect(body.meta.fullName).toBe("colinhacks/zod");
    // One star on its first day, then a zero for each day since, through today.
    expect(body.history.daily[0]).toBe(1);
    expect(body.history.daily.reduce((a: number, b: number) => a + b)).toBe(1);
    const requested = vi.mocked(fetch).mock.calls.map(([u]) => new URL(String(u)).pathname);
    expect(requested).toContain("/repos/colinhacks/zod");
  });

  it("caches a 404 briefly and never caches a rate limit", async () => {
    stubGitHub(() => Response.json({ message: "Not Found" }, { status: 404 }));
    const missing = await GET(new Request("http://localhost/api/repo?name=nobody/nothing"));
    expect(missing.status).toBe(404);
    expect(missing.headers.get("vercel-cdn-cache-control")).toBe("max-age=600");

    stubGitHub(() =>
      Response.json(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: {
            "x-ratelimit-limit": "60",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": "1",
          },
        },
      ),
    );
    const limited = await GET(new Request("http://localhost/api/repo?name=a/b"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("cache-control")).toBe("no-store");
  });

  it.each([true, undefined])("answers 404 for a repo whose private flag is %s", async (flag) => {
    stubGitHub((url) =>
      url.pathname.endsWith("/history")
        ? Response.json([{ week: 1793491200, total: 1, days: [0, 1, 0, 0, 0, 0, 0] }])
        : Response.json({
            private: flag,
            full_name: "acme/secret",
            description: "Not for the public",
            stargazers_count: 1,
            html_url: "https://github.com/acme/secret",
            created_at: "2026-01-01T00:00:00Z",
            owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
          }),
    );
    const response = await GET(new Request("http://localhost/api/repo?name=acme/secret"));
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("acme/secret");
  });

  it("rejects a bad name", async () => {
    const response = await GET(new Request("http://localhost/api/repo?name=../../etc"));
    expect(response.status).toBe(400);
  });
});
