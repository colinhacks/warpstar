// GitHub access shared by the browser and the /api/repo function. Keep this file free of imports:
// Vercel runs the function as plain ESM and resolves only what the function imports directly.

export const DAY_MS = 86_400_000;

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

export const historyFromWeeks = (weeks: HistoryWeek[], today: number): StarHistory => {
  // A week that starts while pages are being fetched shifts every later page by one, so the same
  // week can arrive twice. Keep one copy of each.
  const unique = new Map(weeks.map((w) => [w.week, w.days]));
  const counts = new Map<number, number>();
  let first = Infinity;
  let last = today;
  for (const [week, days] of unique) {
    const sunday = dayOf(week * 1000);
    days.forEach((count, i) => {
      if (count > 0) {
        const day = sunday + i;
        counts.set(day, count);
        first = Math.min(first, day);
        last = Math.max(last, day);
      }
    });
  }
  if (first === Infinity) {
    return { start: today, daily: [0] };
  }
  const daily = Array.from({ length: last - first + 1 }, () => 0);
  for (const [day, count] of counts) {
    daily[day - first] = count;
  }
  return { start: first, daily };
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

  return {
    meta: {
      fullName: repo.data.full_name,
      description: repo.data.description,
      stars: repo.data.stargazers_count,
      avatarUrl: repo.data.owner.avatar_url,
      htmlUrl: repo.data.html_url,
      createdAt: repo.data.created_at,
    },
    history: historyFromWeeks([firstPage.data, ...pages].flat(), dayOf(now)),
    fetchedAt: now,
  };
};

export interface SearchResult {
  fullName: string;
  description: string | null;
  stars: number;
  avatarUrl: string;
}

/** Repository suggestions for the search box. `owner/partial` searches within that owner. */
export const searchRepos = async (
  query: string,
  options: FetchRepoOptions = {},
): Promise<SearchResult[]> => {
  const trimmed = query.trim();
  const slash = trimmed.indexOf("/");
  const q =
    slash === -1
      ? `${trimmed} in:name`
      : `${trimmed.slice(slash + 1)} user:${trimmed.slice(0, slash)}`.trim();
  const sort = slash === -1 ? "" : "&sort=stars";
  const { request } = createClient(options);
  const { data } = await request<{
    items: Array<RepoResponse & { owner: { avatar_url: string } }>;
  }>(`/search/repositories?q=${encodeURIComponent(q)}&per_page=6${sort}`);
  return data.items.map((item) => ({
    fullName: item.full_name,
    description: item.description,
    stars: item.stargazers_count,
    avatarUrl: item.owner.avatar_url,
  }));
};
