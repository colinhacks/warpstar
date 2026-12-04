import { fetchRepoData, GitHubError, type RateLimit, type RepoData } from "../src/lib/github.js";
import { readRepo, writeRepo } from "./_db.js";
import { installationToken } from "./_github.js";

/** How long a stored history is served before GitHub is asked again. */
export const FRESH_MS = 6 * 3_600_000;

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
 * stored for next time. GitHub isn't asked again in this instance once it says the requests are used
 * up, until they reset, so the browser gets its 429 at once and reads on the visitor's own limit. Throws only on an unexpected error.
 */
export const loadRepo = async (name: string): Promise<Loaded> => {
  const stored = await readRepo(name);
  if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
    return { data: stored, stale: false };
  }
  try {
    if (spent()) {
      throw new GitHubError("rate_limited", "GitHub's rate limit is used up.", budget?.resetAt);
    }
    const data = await fetchRepoData(name, {
      baseUrl: process.env.GITHUB_API_BASE_URL,
      token: (await installationToken()) ?? process.env.GITHUB_TOKEN,
      userAgent: "kirby-star-history",
      // Responses are cached and public, so a token that can read private repos must not publish one.
      publicOnly: true,
      concurrency: 8,
      // Only the weeks since the stored copy was fetched.
      previous: stored,
      onRateLimit: (rateLimit) => {
        budget = rateLimit;
      },
    });
    await writeRepo(name, data);
    return { data, stale: false };
  } catch (error) {
    if (!(error instanceof GitHubError)) {
      throw error;
    }
    // GitHub is down or out of requests: an older copy beats an error. Never for a repo GitHub now
    // says is missing, which may have gone private.
    if (stored && (error.kind === "rate_limited" || error.kind === "failed")) {
      return { data: stored, stale: true };
    }
    return { error };
  }
};
