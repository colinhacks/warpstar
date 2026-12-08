import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RepoData } from "./github";
import { loadRepo } from "./loader";

const data: RepoData = {
  meta: {
    fullName: "react/react",
    description: null,
    stars: 1,
    avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
    htmlUrl: "https://github.com/react/react",
    createdAt: "2013-05-24T16:15:54Z",
  },
  history: { start: 15854, daily: [1] },
  fetchedAt: Date.now(),
};

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("loadRepo", () => {
  it("caches a renamed repo under both names", async () => {
    const fetch = vi.fn(async () => Response.json(data));
    vi.stubGlobal("fetch", fetch);
    await loadRepo("facebook/react", { getToken: async () => null });
    expect(await loadRepo("facebook/react", { getToken: async () => null })).toEqual(data);
    expect(await loadRepo("react/react", { getToken: async () => null })).toEqual(data);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("trusts the cached function's 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "not_found", message: "Repository not found." }, { status: 404 }),
      ),
    );
    await expect(loadRepo("nobody/nothing", { getToken: async () => null })).rejects.toMatchObject({
      kind: "not_found",
    });
  });

  it("falls back to GitHub when the function is rate limited", async () => {
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("/api/")) {
        return Response.json({ error: "rate_limited" }, { status: 429 });
      }
      return url.includes("/stargazers/history")
        ? Response.json([{ week: 1365897600, total: 1, days: [0, 1, 0, 0, 0, 0, 0] }])
        : Response.json({
            full_name: "react/react",
            description: null,
            stargazers_count: 1,
            html_url: "https://github.com/react/react",
            created_at: "2013-05-24T16:15:54Z",
            owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
          });
    });
    vi.stubGlobal("fetch", fetch);
    const result = await loadRepo("react/react", { getToken: async () => null });
    expect(result.meta.fullName).toBe("react/react");
    expect(fetch.mock.calls.map(([u]) => String(u))).toContain(
      "https://api.github.com/repos/react/react",
    );
  });
  it("asks GitHub only for the weeks since an older copy in the browser", async () => {
    localStorage.setItem(
      "kirby:repo:react/react",
      JSON.stringify({ ...data, fetchedAt: Date.now() - 2 * 3_600_000 }),
    );
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("/api/")) {
        return Response.json({ error: "rate_limited" }, { status: 429 });
      }
      return url.includes("/stargazers/history")
        ? Response.json([], { headers: { link: '<https://api.github.com/x?page=40>; rel="last"' } })
        : Response.json({
            full_name: "react/react",
            description: null,
            stargazers_count: 2,
            html_url: "https://github.com/react/react",
            created_at: data.meta.createdAt,
            owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
          });
    });
    vi.stubGlobal("fetch", fetch);
    const result = await loadRepo("react/react", { getToken: async () => null });
    expect(result.meta.stars).toBe(2);
    expect(result.history.start).toBe(data.history.start);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  describe("signed in", () => {
    const token = async () => "visitor-token";
    const repoBody = {
      full_name: "react/react",
      description: null,
      stargazers_count: 3,
      html_url: "https://github.com/react/react",
      created_at: data.meta.createdAt,
      owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
    };

    it("takes the box's fresh copy without asking GitHub", async () => {
      const fetch = vi.fn(async (_input: string | URL | Request) =>
        Response.json({ ...data, fetchedAt: Date.now() - 60_000 }),
      );
      vi.stubGlobal("fetch", fetch);
      await loadRepo("react/react", { getToken: token });
      expect(fetch.mock.calls.map(([u]) => String(u))).toEqual([
        "/api/repo?name=react%2Freact&stored",
      ]);
    });

    const ndjson = (...lines: unknown[]) =>
      new Response(lines.map((line) => JSON.stringify(line)).join("\n") + "\n", {
        headers: { "Content-Type": "application/x-ndjson" },
      });

    it("loads through Warpstar's function on the visitor's token, which stores it, with its progress", async () => {
      const fetch = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("&stored")) {
          return Response.json({ error: "not_stored" }, { status: 404 });
        }
        return url.startsWith("/api/")
          ? ndjson({ progress: [1, 2] }, { progress: [2, 2] }, { data })
          : Response.json({}, { status: 500 });
      });
      vi.stubGlobal("fetch", fetch);
      const progress: Array<[number, number]> = [];
      const result = await loadRepo("react/react", {
        getToken: token,
        onProgress: (done, total) => progress.push([done, total]),
      });
      expect(result).toEqual(data);
      expect(progress).toEqual([
        [1, 2],
        [2, 2],
      ]);
      const calls = fetch.mock.calls.map(([u, init]) => [String(u), init] as const);
      expect(calls.map(([u]) => u)).toEqual([
        "/api/repo?name=react%2Freact&stored",
        "/api/repo?name=react%2Freact",
      ]);
      expect(new Headers(calls[1]![1]?.headers).get("Authorization")).toBe("Bearer visitor-token");
    });

    it("reads GitHub straight from the browser, on the same token, when the function doesn't answer", async () => {
      const stored = { ...data, fetchedAt: Date.now() - 8 * 3_600_000 };
      const fetch = vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith("&stored")) {
          return Response.json(stored);
        }
        if (url.startsWith("/api/")) {
          return Response.json({ error: "failed" }, { status: 500 });
        }
        return url.includes("/stargazers/history")
          ? Response.json([], {
              headers: { link: '<https://api.github.com/x?page=40>; rel="last"' },
            })
          : Response.json(repoBody);
      });
      vi.stubGlobal("fetch", fetch);
      const result = await loadRepo("react/react", { getToken: token });
      expect(result.meta.stars).toBe(3);
      const calls = fetch.mock.calls as unknown as Array<[string, RequestInit | undefined]>;
      const github = calls.filter(([u]) => String(u).startsWith("https://api.github.com"));
      expect(github).toHaveLength(2);
      for (const [, init] of github) {
        expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe(
          "Bearer visitor-token",
        );
      }
    });

    it("falls back to Warpstar's copy once the visitor's limit is used up", async () => {
      const fetch = vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith("&stored")) {
          return Response.json({ error: "not_stored" }, { status: 404 });
        }
        if (url.startsWith("/api/")) {
          return Response.json(data);
        }
        return Response.json(
          { message: "API rate limit exceeded" },
          {
            status: 403,
            headers: {
              "x-ratelimit-limit": "5000",
              "x-ratelimit-remaining": "0",
              "x-ratelimit-reset": "1",
            },
          },
        );
      });
      vi.stubGlobal("fetch", fetch);
      expect(await loadRepo("react/react", { getToken: token })).toEqual(data);
    });
  });
});
