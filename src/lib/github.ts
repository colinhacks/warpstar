// GitHub access shared by the browser and the /api/repo function. Keep this file free of imports:
// Vercel runs the function as plain ESM and resolves only what the function imports directly.

export const DAY_MS = 86_400_000;

/** How long a stored history is served before GitHub is asked again. */
export const FRESH_MS = 6 * 3_600_000;

/** Whole days since the Unix epoch, in UTC. */
export const dayOf = (ms: number) => Math.floor(ms / DAY_MS);

export interface RepoMeta {
  /** Canonical `owner/name`, as GitHub capitalizes it. */
  fullName: string;
  description: string | null;
  stars: number;
  avatarUrl: string;
  htmlUrl: string;
  createdAt: string;
}

export interface StarHistory {
  /** UTC day of `daily[0]`: the day of the first star that still exists. */
  start: number;
  /** Stars gained on each day from `start` through the day the history was fetched. */
  daily: number[];
}

export interface RepoData {
  meta: RepoMeta;
  history: StarHistory;
  fetchedAt: number;
}

export interface RateLimit {
  limit: number;
  remaining: number;
  /** Epoch milliseconds. */
  resetAt: number;
}

export type GitHubErrorKind = "not_found" | "rate_limited" | "bad_token" | "invalid" | "failed";

export class GitHubError extends Error {
  readonly kind: GitHubErrorKind;
  readonly resetAt: number | undefined;

  constructor(kind: GitHubErrorKind, message: string, resetAt?: number) {
    super(message);
    this.name = "GitHubError";
    this.kind = kind;
    this.resetAt = resetAt;
  }
}

export interface HistoryWeek {
  /** Unix seconds, Sunday 00:00 UTC. */
  week: number;
  total: number;
  /** Stars created on each day of the week, Sunday first. */
  days: number[];
}

export interface FetchRepoOptions {
  baseUrl?: string;
  token?: string | null;
  signal?: AbortSignal;
  userAgent?: string;
  concurrency?: number;
  /** Treat a private repo as missing, whatever the token can see. */
  publicOnly?: boolean;
  now?: number;
  /**
   * A copy fetched before, of the same repo: only the weeks since then are asked for, the newest
   * page first, and the days before them come from this copy.
   */
  previous?: RepoData | null;
  fetch?: typeof fetch;
  onProgress?: (done: number, total: number) => void;
  onRateLimit?: (rateLimit: RateLimit) => void;
}

// GitHub never allows "." or ".." as a repo name, and fetch would resolve them as path segments.
const REPO_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;

export const isValidRepoName = (name: string) => REPO_NAME.test(name);

/** Accepts `owner/repo`, `github.com/owner/repo` or any GitHub URL inside a repo. */
export const parseRepoInput = (input: string): string | null => {
  let value = input.trim();
  const url = value.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)\/([^/?#\s]+)/i);
  if (url) {
    value = `${url[1]}/${url[2]}`;
  }
  value = value.replace(/\.git$/i, "");
  return isValidRepoName(value) ? value : null;
};

/** The page count from a `Link` header's `rel="last"` entry, or 1 when there is no next page. */
export const lastPageFromLink = (link: string | null): number => {
  if (!link) {
    return 1;
  }
  for (const part of link.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="last"/);
    if (match?.[1]) {
      const page = new URL(match[1]).searchParams.get("page");
      return page ? Number(page) : 1;
    }
  }
  return 1;
};

/** Stars gained on each day the weeks mention, by UTC day. */
const countsFromWeeks = (weeks: HistoryWeek[]) => {
  // A week that starts while pages are being fetched shifts every later page by one, so the same
  // week can arrive twice. Keep one copy of each.
  const unique = new Map(weeks.map((w) => [w.week, w.days]));
  const counts = new Map<number, number>();
  for (const [week, days] of unique) {
    const sunday = dayOf(week * 1000);
    days.forEach((count, i) => {
      if (count > 0) {
        counts.set(sunday + i, count);
      }
    });
  }
  return counts;
};

const historyFromCounts = (counts: Map<number, number>, today: number): StarHistory => {
  if (counts.size === 0) {
    return { start: today, daily: [0] };
  }
  const days = [...counts.keys()];
  const first = Math.min(...days);
  const last = Math.max(today, ...days);
  const daily = Array.from({ length: last - first + 1 }, () => 0);
  for (const [day, count] of counts) {
    daily[day - first] = count;
  }
  return { start: first, daily };
};

export const historyFromWeeks = (weeks: HistoryWeek[], today: number): StarHistory =>
  historyFromCounts(countsFromWeeks(weeks), today);

/** `previous` before day `from`, and what `weeks` say from `from` on. */
export const mergeHistory = (
  previous: StarHistory,
  weeks: HistoryWeek[],
  from: number,
  today: number,
): StarHistory => {
  const counts = new Map<number, number>();
  previous.daily.forEach((count, i) => {
    if (count > 0 && previous.start + i < from) {
      counts.set(previous.start + i, count);
    }
  });
  for (const [day, count] of countsFromWeeks(weeks)) {
    if (day >= from) {
      counts.set(day, count);
    }
  }
  return historyFromCounts(counts, today);
};

const readRateLimit = (headers: Headers): RateLimit | null => {
  const limit = headers.get("x-ratelimit-limit");
  const remaining = headers.get("x-ratelimit-remaining");
  const reset = headers.get("x-ratelimit-reset");
  if (limit === null || remaining === null || reset === null) {
    return null;
  }
  return { limit: Number(limit), remaining: Number(remaining), resetAt: Number(reset) * 1000 };
};

const mapLimit = async <T, R>(
  items: T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results = Array.from<R>({ length: items.length });
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < items.length && !failed) {
      const index = next++;
      try {
        results[index] = await run(items[index] as T);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

export const createClient = (options: FetchRepoOptions = {}) => {
  const baseUrl = (options.baseUrl || "https://api.github.com").replace(/\/$/, "");
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);

  let lastRateLimit: RateLimit | null = null;

  const request = async <T>(path: string): Promise<{ data: T; headers: Headers }> => {
    const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.userAgent) {
      headers["User-Agent"] = options.userAgent;
    }

    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${path}`, { headers, signal: options.signal });
    } catch (error) {
      if (options.signal?.aborted) {
        throw error;
      }
      throw new GitHubError("failed", "Couldn't reach GitHub. Check your connection.");
    }

    const rateLimit = readRateLimit(response.headers);
    if (rateLimit) {
      lastRateLimit = rateLimit;
      options.onRateLimit?.(rateLimit);
    }

    if (response.ok) {
      return { data: (await response.json()) as T, headers: response.headers };
    }

    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    const message = body?.message ?? response.statusText;
    if (response.status === 404) {
      throw new GitHubError("not_found", "Repository not found.");
    }
    if (response.status === 401) {
      throw new GitHubError("bad_token", "GitHub rejected the access token.");
    }
    if (
      (response.status === 403 || response.status === 429) &&
      (rateLimit?.remaining === 0 || /rate limit/i.test(message))
    ) {
      throw new GitHubError("rate_limited", "GitHub's rate limit is used up.", rateLimit?.resetAt);
    }
    throw new GitHubError("failed", `GitHub returned ${response.status}: ${message}`);
  };

  return { request, rateLimit: () => lastRateLimit };
};

interface RepoResponse {
  private: boolean;
  full_name: string;
  description: string | null;
  stargazers_count: number;
  html_url: string;
  created_at: string;
  owner: { avatar_url: string };
}

export const fetchRepoData = async (
  name: string,
  options: FetchRepoOptions = {},
): Promise<RepoData> => {
  if (!isValidRepoName(name)) {
    throw new GitHubError("invalid", `"${name}" isn't an owner/repo name.`);
  }
  const client = createClient(options);
  const { request } = client;
  const now = options.now ?? Date.now();

  const historyPath = (page: number) => `/repos/${name}/stargazers/history?page=${page}`;
  const [repo, firstPage] = await Promise.all([
    request<RepoResponse>(`/repos/${name}`),
    request<HistoryWeek[]>(historyPath(1)),
  ]);

  if (options.publicOnly && repo.data.private !== false) {
    throw new GitHubError("not_found", "Repository not found.");
  }

  const pageCount = lastPageFromLink(firstPage.headers.get("link"));
  // A repo deleted and made again under the same name starts a new history. The box writes the time
  // with microseconds, so the instants are compared, not the strings.
  const previous =
    options.previous &&
    Date.parse(options.previous.meta.createdAt) === Date.parse(repo.data.created_at)
      ? options.previous
      : null;
  // GitHub counts some stars days late, so the week before `previous` was fetched is asked again.
  const from = previous ? dayOf(previous.fetchedAt) - 7 : 0;
  let weeks: HistoryWeek[];
  if (previous) {
    // Pages run newest week first, so paging stops at the first page that reaches back to `from`.
    const reachesBack = (page: HistoryWeek[]) =>
      page.length === 0 || page.some((w) => dayOf(w.week * 1000) <= from);
    weeks = [...firstPage.data];
    let last = firstPage.data;
    for (let page = 2; page <= pageCount && !reachesBack(last); page++) {
      last = (await request<HistoryWeek[]>(historyPath(page))).data;
      weeks.push(...last);
    }
    options.onProgress?.(1, 1);
  } else {
    const remainingPages = Array.from({ length: pageCount - 1 }, (_, i) => i + 2);
    const rateLimit = client.rateLimit();
    if (rateLimit && rateLimit.remaining < remainingPages.length) {
      throw new GitHubError(
        "rate_limited",
        `This repo needs ${remainingPages.length + 2} requests and GitHub's rate limit has ${rateLimit.remaining} left.`,
        rateLimit.resetAt,
      );
    }
    let done = 1;
    options.onProgress?.(done, pageCount);
    const pages = await mapLimit(remainingPages, options.concurrency ?? 6, async (page) => {
      const { data } = await request<HistoryWeek[]>(historyPath(page));
      options.onProgress?.(++done, pageCount);
      return data;
    });
    weeks = [firstPage.data, ...pages].flat();
  }

  return {
    meta: {
      fullName: repo.data.full_name,
      description: repo.data.description,
      stars: repo.data.stargazers_count,
      avatarUrl: repo.data.owner.avatar_url,
      htmlUrl: repo.data.html_url,
      createdAt: repo.data.created_at,
    },
    history: previous
      ? mergeHistory(previous.history, weeks, from, dayOf(now))
      : historyFromWeeks(weeks, dayOf(now)),
    fetchedAt: now,
  };
};

interface SuggestionsResponse {
  data?: {
    viewer: {
      pinnedItems: {
        nodes: Array<{
          nameWithOwner?: string;
          isPrivate?: boolean;
          stargazerCount?: number;
        } | null>;
      };
      repositories: { nodes: Array<{ nameWithOwner: string; stargazerCount?: number } | null> };
    } | null;
  };
  errors?: Array<{ message: string }>;
}

const SUGGESTIONS_QUERY = `{
  viewer {
    pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { nameWithOwner isPrivate stargazerCount } } }
    repositories(first: 6, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, orderBy: { field: STARGAZERS, direction: DESC }) { nodes { nameWithOwner stargazerCount } }
  }
}`;

/** A repo to offer, with its star count. */
export interface SuggestedRepo {
  fullName: string;
  stars: number;
}

/** Pinned repos first, then owned ones, public only, without repeats, at most `limit`. */
export const pickSuggestions = (response: SuggestionsResponse, limit = 6): SuggestedRepo[] => {
  const viewer = response.data?.viewer;
  if (!viewer) {
    return [];
  }
  const repos = [
    ...viewer.pinnedItems.nodes.filter((n) => n?.nameWithOwner && n.isPrivate === false),
    ...viewer.repositories.nodes,
  ].flatMap((n) =>
    n?.nameWithOwner ? [{ fullName: n.nameWithOwner, stars: n.stargazerCount ?? 0 }] : [],
  );
  const key = (repo: SuggestedRepo) => repo.fullName.toLowerCase();
  return repos
    .filter((repo, i) => repos.findIndex((other) => key(other) === key(repo)) === i)
    .slice(0, limit);
};

/**
 * A signed-in visitor's own repos to offer as one-click adds: the ones they pinned on their
 * profile, then their most-starred. Pins are public, so the app needs no permission to read them.
 */
export const fetchSuggestedRepos = async (
  token: string,
  options: Pick<FetchRepoOptions, "fetch" | "signal"> = {},
): Promise<SuggestedRepo[]> => {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const response = await doFetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: SUGGESTIONS_QUERY }),
    signal: options.signal,
  });
  if (response.status === 401) {
    throw new GitHubError("bad_token", "GitHub rejected the access token.");
  }
  if (!response.ok) {
    throw new GitHubError("failed", `GitHub returned ${response.status}.`);
  }
  return pickSuggestions((await response.json()) as SuggestionsResponse);
};
