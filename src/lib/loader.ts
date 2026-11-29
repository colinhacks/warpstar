import { fetchRepoData, GitHubError, type RateLimit, type RepoData } from "./github";

const CACHE_PREFIX = "kirby:repo:";
const CACHE_TTL_MS = 60 * 60 * 1000;
const githubBaseUrl = import.meta.env.VITE_GITHUB_API_BASE_URL as string | undefined;

const readCache = (name: string): RepoData | null => {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + name.toLowerCase());
    if (!raw) {
      return null;
    }
    const data = JSON.parse(raw) as RepoData;
    return Date.now() - data.fetchedAt < CACHE_TTL_MS ? data : null;
  } catch {
    return null;
  }
};

/** Stores under the name asked for and the canonical one, which differ for a renamed repo. */
const writeCache = (name: string, data: RepoData) => {
  const json = JSON.stringify(data);
  try {
    for (const key of new Set([name.toLowerCase(), data.meta.fullName.toLowerCase()])) {
      localStorage.setItem(CACHE_PREFIX + key, json);
    }
  } catch {
    // Storage is full or blocked: drop the older entries and carry on uncached.
    for (const stale of Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX))) {
      localStorage.removeItem(stale);
    }
  }
};

export interface LoadOptions {
  token: string | null;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  onRateLimit?: (rateLimit: RateLimit) => void;
}

interface ApiError {
  error: string;
  message: string;
}

/**
 * Loads a repo from the browser cache, then from Kirby's cached `/api/repo`, then straight from
 * GitHub with the visitor's own rate limit (and token, if they added one).
 */
export const loadRepo = async (name: string, options: LoadOptions): Promise<RepoData> => {
  const cached = readCache(name);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(`/api/repo?name=${encodeURIComponent(name.toLowerCase())}`, {
      signal: options.signal,
    });
    if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
      const data = (await response.json()) as RepoData;
      writeCache(name, data);
      return data;
    }
    // Private repos are only visible with the visitor's own token, so only trust a 404 without one.
    if (response.status === 404 && !options.token) {
      const body = (await response.json().catch(() => null)) as ApiError | null;
      if (body?.error === "not_found") {
        throw new GitHubError("not_found", body.message);
      }
    }
  } catch (error) {
    if (error instanceof GitHubError || options.signal?.aborted) {
      throw error;
    }
  }

  const data = await fetchRepoData(name, {
    baseUrl: githubBaseUrl,
    token: options.token,
    signal: options.signal,
    onProgress: options.onProgress,
    onRateLimit: options.onRateLimit,
  });
  writeCache(name, data);
  return data;
};
