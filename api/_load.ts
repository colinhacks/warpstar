import { fetchRepoData, GitHubError, type RepoData } from "../src/lib/github.js";
import { readRepo, writeRepo } from "./_db.js";
import { installationToken } from "./_github.js";

/** How long a stored history is served before GitHub is asked again. */
export const FRESH_MS = 6 * 3_600_000;

/** A loaded repo, `stale` when it's an older stored copy served because GitHub failed. */
export type Loaded = { data: RepoData; stale: boolean } | { error: GitHubError };

/**
 * A public repo's metadata and daily star history, for `/api/repo` and the link-preview image: the box's
 * copy under six hours old, else GitHub's, stored for next time. Throws only on an unexpected error.
 */
export const loadRepo = async (name: string): Promise<Loaded> => {
  const stored = await readRepo(name);
  if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
    return { data: stored, stale: false };
  }
  try {
    const data = await fetchRepoData(name, {
      baseUrl: process.env.GITHUB_API_BASE_URL,
      token: (await installationToken()) ?? process.env.GITHUB_TOKEN,
      userAgent: "kirby-star-history",
      // Responses are cached and public, so a token that can read private repos must not publish one.
      publicOnly: true,
      concurrency: 8,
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
