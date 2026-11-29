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
    await loadRepo("facebook/react", { token: null });
    expect(await loadRepo("facebook/react", { token: null })).toEqual(data);
    expect(await loadRepo("react/react", { token: null })).toEqual(data);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("trusts the cached function's 404 without a token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "not_found", message: "Repository not found." }, { status: 404 }),
      ),
    );
    await expect(loadRepo("nobody/nothing", { token: null })).rejects.toMatchObject({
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
    const result = await loadRepo("react/react", { token: null });
    expect(result.meta.fullName).toBe("react/react");
    expect(fetch.mock.calls.map(([u]) => String(u))).toContain(
      "https://api.github.com/repos/react/react",
    );
  });
});
