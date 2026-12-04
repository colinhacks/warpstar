import { describe, expect, it, vi } from "vitest";
import {
  DAY_MS,
  fetchRepoData,
  fetchSuggestedRepos,
  GitHubError,
  historyFromWeeks,
  lastPageFromLink,
  parseRepoInput,
  pickSuggestions,
  type HistoryWeek,
  type RepoData,
} from "./github";

const SUNDAY = Date.UTC(2026, 10, 1) / 1000; // Sun, Nov 1, 2026
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

describe("parseRepoInput", () => {
  it.each([
    ["colinhacks/zod", "colinhacks/zod"],
    ["  vercel/next.js ", "vercel/next.js"],
    ["https://github.com/oven-sh/bun", "oven-sh/bun"],
    ["github.com/denoland/deno/tree/main/cli", "denoland/deno"],
    ["https://github.com/react/react.git", "react/react"],
    ["git@github.com:react/react", null],
    ["just-a-name", null],
    ["a/b/c", null],
    ["torvalds/..", null],
    ["owner/.", null],
    ["owner/.github", "owner/.github"],
  ])("%s → %s", (input, expected) => {
    expect(parseRepoInput(input)).toBe(expected);
  });
});

describe("lastPageFromLink", () => {
  it("reads the last page", () => {
    const link =
      '<https://api.github.com/repositories/1/stargazers/history?page=2>; rel="next", <https://api.github.com/repositories/1/stargazers/history?page=17>; rel="last"';
    expect(lastPageFromLink(link)).toBe(17);
  });

  it("is 1 without a header", () => {
    expect(lastPageFromLink(null)).toBe(1);
  });
});

describe("historyFromWeeks", () => {
  it("lays weeks out as days from the first star through today", () => {
    const weeks: HistoryWeek[] = [
      { week: SUNDAY + 7 * 86400, total: 3, days: [0, 2, 0, 1, 0, 0, 0] },
      { week: SUNDAY, total: 5, days: [0, 0, 0, 4, 1, 0, 0] },
    ];
    const history = historyFromWeeks(weeks, day("2026-11-12"));
    expect(history.start).toBe(day("2026-11-04"));
    expect(history.daily).toEqual([4, 1, 0, 0, 0, 2, 0, 1, 0]);
  });

  it("is a single zero day for a repo with no stars", () => {
    const weeks = [{ week: SUNDAY, total: 0, days: [0, 0, 0, 0, 0, 0, 0] }];
    expect(historyFromWeeks(weeks, day("2026-11-03"))).toEqual({
      start: day("2026-11-03"),
      daily: [0],
    });
  });

  it("counts a week once when it arrives on two pages", () => {
    const week = { week: SUNDAY, total: 3, days: [0, 3, 0, 0, 0, 0, 0] };
    expect(historyFromWeeks([week, { ...week }], day("2026-11-02")).daily).toEqual([3]);
  });
});

const response = (
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
) =>
  new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...init.headers },
  });

const repoBody = {
  full_name: "Owner/Repo",
  description: "A repo",
  stargazers_count: 6,
  html_url: "https://github.com/Owner/Repo",
  created_at: "2026-10-01T00:00:00Z",
  owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
};

const meta = {
  fullName: "Owner/Repo",
  description: "A repo",
  stars: 5,
  avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
  htmlUrl: "https://github.com/Owner/Repo",
};

const limits = (remaining: number) => ({
  "x-ratelimit-limit": "60",
  "x-ratelimit-remaining": String(remaining),
  "x-ratelimit-reset": "1800000000",
});

describe("fetchRepoData", () => {
  it("fetches every page and builds the history", async () => {
    const pages: Record<string, HistoryWeek[]> = {
      "1": [{ week: SUNDAY + 7 * 86400, total: 2, days: [1, 1, 0, 0, 0, 0, 0] }],
      "2": [{ week: SUNDAY, total: 4, days: [0, 0, 3, 0, 0, 0, 1] }],
    };
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const u = new URL(String(url));
      if (u.pathname === "/repos/owner/repo") {
        return response(repoBody, { headers: limits(59) });
      }
      const page = u.searchParams.get("page")!;
      return response(pages[page], {
        headers: {
          ...limits(58),
          ...(page === "1"
            ? {
                link: '<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=2>; rel="last"',
              }
            : {}),
        },
      });
    });
    const onProgress = vi.fn();
    const data = await fetchRepoData("owner/repo", {
      fetch: fetch as typeof globalThis.fetch,
      now: Date.UTC(2026, 10, 10),
      onProgress,
    });
    expect(data.meta.fullName).toBe("Owner/Repo");
    expect(data.history.start).toBe(day("2026-11-03"));
    expect(data.history.daily).toEqual([3, 0, 0, 0, 1, 1, 1, 0]);
    expect(onProgress).toHaveBeenLastCalledWith(2, 2);
  });

  describe("from a copy fetched before", () => {
    const week = (days: number) => SUNDAY + days * 86400;
    // Newest week first, as GitHub pages them.
    const pages: Record<string, HistoryWeek[]> = {
      "1": [
        { week: week(21), total: 3, days: [0, 3, 0, 0, 0, 0, 0] },
        { week: week(14), total: 2, days: [2, 0, 0, 0, 0, 0, 0] },
      ],
      "2": [
        { week: week(7), total: 4, days: [0, 0, 4, 0, 0, 0, 0] },
        { week: week(0), total: 9, days: [0, 9, 0, 0, 0, 0, 0] },
      ],
      "3": [{ week: week(-7), total: 5, days: [5, 0, 0, 0, 0, 0, 0] }],
    };
    const github = () =>
      vi.fn(async (url: string | URL | Request) => {
        const u = new URL(String(url));
        if (u.pathname === "/repos/owner/repo") {
          return response(repoBody, { headers: limits(59) });
        }
        const page = u.searchParams.get("page")!;
        const link =
          page === "1"
            ? { link: '<https://api.github.com/x?page=3>; rel="last"' }
            : ({} as Record<string, string>);
        return response(pages[page], { headers: { ...limits(58), ...link } });
      });
    const history = (counts: Record<string, number>, from: string, to: string) => {
      const daily = Array.from({ length: day(to) - day(from) + 1 }, () => 0);
      for (const [iso, count] of Object.entries(counts)) {
        daily[day(iso) - day(from)] = count;
      }
      return { start: day(from), daily };
    };
    // Fetched on Tuesday, Nov 10, when GitHub had counted one star that day and one the day before.
    const previous = (createdAt: string): RepoData => ({
      meta: { ...meta, createdAt },
      history: history(
        { "2026-10-25": 5, "2026-11-02": 7, "2026-11-09": 1, "2026-11-10": 1 },
        "2026-10-25",
        "2026-11-10",
      ),
      fetchedAt: Date.UTC(2026, 10, 10, 12),
    });
    const now = Date.UTC(2026, 10, 24);

    it("asks only for the pages back to the day it was fetched, and keeps the days before", async () => {
      const fetch = github();
      const data = await fetchRepoData("owner/repo", {
        fetch: fetch as typeof globalThis.fetch,
        now,
        // As the box writes it.
        previous: previous("2026-10-01T00:00:00.000000Z"),
      });
      const asked = fetch.mock.calls.map(([u]) => new URL(String(u)).searchParams.get("page"));
      expect(asked).not.toContain("3");
      expect(data.history).toEqual(
        history(
          {
            "2026-10-25": 5,
            "2026-11-02": 7,
            "2026-11-09": 1,
            "2026-11-10": 4,
            "2026-11-15": 2,
            "2026-11-23": 3,
          },
          "2026-10-25",
          "2026-11-24",
        ),
      );
    });

    it("asks for every page of a repo made again under the same name", async () => {
      const fetch = github();
      const data = await fetchRepoData("owner/repo", {
        fetch: fetch as typeof globalThis.fetch,
        now,
        previous: previous("2020-01-01T00:00:00Z"),
      });
      expect(fetch).toHaveBeenCalledTimes(4);
      expect(data.history).toEqual(
        history(
          { "2026-10-25": 5, "2026-11-02": 9, "2026-11-10": 4, "2026-11-15": 2, "2026-11-23": 3 },
          "2026-10-25",
          "2026-11-24",
        ),
      );
    });
  });

  it("stops before paging when the rate limit can't cover the remaining pages", async () => {
    const fetch = vi.fn(async (url: string | URL | Request) =>
      new URL(String(url)).pathname === "/repos/owner/repo"
        ? response(repoBody, { headers: limits(2) })
        : response([], {
            headers: { ...limits(1), link: '<https://api.github.com/x?page=9>; rel="last"' },
          }),
    );
    await expect(
      fetchRepoData("owner/repo", { fetch: fetch as typeof globalThis.fetch }),
    ).rejects.toMatchObject({ kind: "rate_limited", resetAt: 1_800_000_000_000 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [404, { message: "Not Found" }, {}, "not_found"],
    [401, { message: "Bad credentials" }, {}, "bad_token"],
    [403, { message: "API rate limit exceeded" }, limits(0), "rate_limited"],
    [500, { message: "Server Error" }, {}, "failed"],
  ])("maps HTTP %i to %s", async (status, body, headers, kind) => {
    const fetch = vi.fn(async () => response(body, { status, headers }));
    const error = await fetchRepoData("owner/repo", {
      fetch: fetch as typeof globalThis.fetch,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GitHubError);
    expect((error as GitHubError).kind).toBe(kind);
  });

  it("rejects a name that isn't owner/repo without a request", async () => {
    const fetch = vi.fn();
    await expect(fetchRepoData("nope", { fetch })).rejects.toMatchObject({ kind: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("pickSuggestions", () => {
  it("puts pins first, skips private pins and repeats, and stops at the limit", () => {
    const response = {
      data: {
        viewer: {
          pinnedItems: {
            nodes: [
              { nameWithOwner: "colinhacks/zod", isPrivate: false, stargazerCount: 44_578 },
              { nameWithOwner: "colinhacks/secret", isPrivate: true },
              {},
              { nameWithOwner: "trpc/trpc", isPrivate: false, stargazerCount: 39_000 },
            ],
          },
          repositories: {
            nodes: [
              { nameWithOwner: "colinhacks/Zod", stargazerCount: 44_578 },
              { nameWithOwner: "colinhacks/zshy" },
              null,
            ],
          },
        },
      },
    };
    expect(pickSuggestions(response)).toEqual([
      { fullName: "colinhacks/zod", stars: 44_578 },
      { fullName: "trpc/trpc", stars: 39_000 },
      { fullName: "colinhacks/zshy", stars: 0 },
    ]);
    expect(pickSuggestions(response, 2).map((r) => r.fullName)).toEqual([
      "colinhacks/zod",
      "trpc/trpc",
    ]);
  });

  it("returns nothing when GitHub answered with errors", () => {
    expect(pickSuggestions({ errors: [{ message: "Something went wrong" }] })).toEqual([]);
  });
});

describe("fetchSuggestedRepos", () => {
  it("posts the query with the visitor's token", async () => {
    const fetch = vi.fn(async () =>
      Response.json({
        data: {
          viewer: {
            pinnedItems: { nodes: [] },
            repositories: { nodes: [{ nameWithOwner: "a/b", stargazerCount: 5 }] },
          },
        },
      }),
    );
    await expect(fetchSuggestedRepos("tok", { fetch })).resolves.toEqual([
      { fullName: "a/b", stars: 5 },
    ]);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.github.com/graphql");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("reports a rejected token as bad_token", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 401 }));
    await expect(fetchSuggestedRepos("tok", { fetch })).rejects.toMatchObject({
      kind: "bad_token",
    });
  });
});
