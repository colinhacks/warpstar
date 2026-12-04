import { fetchRepoData, FRESH_MS, GitHubError, type RepoData } from "./github";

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

/** The box's copy of a repo however old, or null when it has none or didn't answer. */
const readStored = async (name: string, signal?: AbortSignal): Promise<RepoData | null> => {
  try {
    const response = await fetch(
      `/api/repo?name=${encodeURIComponent(name.toLowerCase())}&stored`,
      { signal },
    );
    return response.ok && response.headers.get("content-type")?.includes("application/json")
      ? ((await response.json()) as RepoData)
      : null;
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    return null;
  }
};

const newest = (...copies: Array<RepoData | null>) =>
  copies.reduce<RepoData | null>((a, b) => (b && (!a || b.fetchedAt > a.fetchedAt) ? b : a), null);

/**
 * Loads a repo from the browser cache, then:
 *
 * - for a signed-in visitor, from the box's copy when it's fresh, else from GitHub on their own rate
 *   limit, asking only for the weeks since the newest copy, so Warpstar's own requests go to visitors
 *   who haven't signed in;
 * - for everyone else, or a signed-in visitor whose limit is used up, from Warpstar's `/api/repo`, then
 *   straight from GitHub on the visitor's own limit.
 */
export const loadRepo = async (name: string, options: LoadOptions): Promise<RepoData> => {
  const cached = readCache(name);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }
  const direct = (token: string | null, previous: RepoData | null) =>
    fetchRepoData(name, {
      baseUrl: import.meta.env.VITE_GITHUB_API_BASE_URL as string | undefined,
      token,
      previous,
      signal: options.signal,
      onProgress: options.onProgress,
    });

  const token = await options.getToken();
  if (token) {
    const stored = await readStored(name, options.signal);
    if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
      writeCache(name, stored);
      return stored;
    }
    try {
      const data = await direct(token, newest(stored, cached));
      writeCache(name, data);
      return data;
    } catch (error) {
      if (!(error instanceof GitHubError) || error.kind !== "rate_limited") {
        throw error;
      }
    }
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

  // Without a sign-in, or past its limit, on the visitor's address's own limit. Only the weeks since
  // this browser's older copy, when it has one.
  const data = await direct(null, cached);
  writeCache(name, data);
  return data;
};
