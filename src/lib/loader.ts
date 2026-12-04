import { fetchRepoData, GitHubError, type RepoData } from "./github";

const CACHE_PREFIX = "kirby:repo:";
const CACHE_TTL_MS = 60 * 60 * 1000;

/** The copy this browser stored, however old. */
const readCache = (name: string): RepoData | null => {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + name.toLowerCase());
    return raw ? (JSON.parse(raw) as RepoData) : null;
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
  getToken: () => Promise<string | null>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Loads a repo from the browser cache, then from Warpstar's cached `/api/repo`, then straight from
 * GitHub on the visitor's own rate limit (their sign-in's, if they signed in), asking only for the weeks
 * since the browser's older copy.
 */
export const loadRepo = async (name: string, options: LoadOptions): Promise<RepoData> => {
  const cached = readCache(name);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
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
    // Warpstar's sign-in reads public repos only, so the function's 404 holds for everyone.
    if (response.status === 404) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;
      if (body?.error === "not_found") {
        throw new GitHubError("not_found", body.message ?? "Repository not found.");
      }
    }
  } catch (error) {
    if (error instanceof GitHubError || options.signal?.aborted) {
      throw error;
    }
  }

  const data = await fetchRepoData(name, {
    baseUrl: import.meta.env.VITE_GITHUB_API_BASE_URL as string | undefined,
    token: await options.getToken(),
    // Only the weeks since this browser's older copy, when it has one.
    previous: cached,
    signal: options.signal,
    onProgress: options.onProgress,
  });
  writeCache(name, data);
  return data;
};
