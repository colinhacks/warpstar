import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./repo";

afterEach(() => vi.unstubAllGlobals());

const stubGitHub = (handler: (url: URL) => Response) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => handler(new URL(String(input)))),
  );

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
