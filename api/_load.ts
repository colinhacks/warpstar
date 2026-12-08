import {
  fetchRepoData,
  FRESH_MS,
  GitHubError,
  type RateLimit,
  type RepoData,
} from "../src/lib/github.js";
import { readRepo, writeRepo } from "./_db.js";
import { installationToken } from "./_github.js";

export { FRESH_MS };

/** What GitHub last said about the installation's requests, in this instance. */
let budget: RateLimit | null = null;

/** Whether GitHub has said the requests are used up until a reset that hasn't come yet. */
const spent = () => budget !== null && budget.remaining < 2 && Date.now() < budget.resetAt;

/** Forgets the budget, for tests. */
export const resetBudget = () => {
  budget = null;
};

/** A loaded repo, `stale` when it's an older stored copy served because GitHub failed. */
export type Loaded = { data: RepoData; stale: boolean } | { error: GitHubError };

/**
 * A public repo's metadata and daily star history, for `/api/repo` and the link-preview image: the box's
 * copy under six hours old, else GitHub's (just the weeks since the box's copy, when it has one),
 * stored for next time. GitHub is asked on a signed-in visitor's `token` when there is one, else on
 * Warpstar's, which isn't asked again in this instance once it says its requests are used up, until
 * they reset, so the browser gets its 429 at once and reads on the visitor's own limit. Throws only on
 * an unexpected error.
 */
export const loadRepo = async (
  name: string,
  {
    token,
    onProgress,
  }: { token?: string; onProgress?: (done: number, total: number) => void } = {},
): Promise<Loaded> => {
  const stored = await readRepo(name);
  if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
    return { data: stored, stale: false };
  }
  try {
    if (!token && spent()) {
      throw new GitHubError("rate_limited", "GitHub's rate limit is used up.", budget?.resetAt);
    }
    const data = await fetchRepoData(name, {
      baseUrl: process.env.GITHUB_API_BASE_URL,
      token: token ?? (await installationToken()) ?? process.env.GITHUB_TOKEN,
      userAgent: "warpstar",
      // Responses are cached and public, so a token that can read private repos must not publish one.
      publicOnly: true,
      concurrency: 8,
      onProgress,
      // Only the weeks since the stored copy was fetched.
      previous: stored,
      onRateLimit: (rateLimit) => {
        if (!token) {
          budget = rateLimit;
        }
      },
    });
    await writeRepo(name, data);
    return { data, stale: false };
  } catch (error) {
    if (!(error instanceof GitHubError)) {
      throw error;
    }
    // GitHub is down or out of requests: an older copy beats an error. Never for a repo GitHub now
    // says is missing, which may have gone private, and never when a visitor's own limit is spent:
    // they get the 429, and read on Warpstar's next.
    if (stored && (error.kind === "failed" || (error.kind === "rate_limited" && !token))) {
      return { data: stored, stale: true };
    }
    return { error };
  }
};
