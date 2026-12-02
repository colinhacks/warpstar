import { fetchRepoData, GitHubError, isValidRepoName } from "../src/lib/github.js";
import { readRepo, writeRepo } from "./_db.js";
import { installationToken } from "./_github.js";
import { json } from "./_respond.js";

/** How long a stored history is served before GitHub is asked again. */
export const FRESH_MS = 6 * 3_600_000;

const EDGE = "max-age=3600, stale-while-revalidate=86400";

/** GET /api/repo?name=owner/repo: a repo's metadata and daily star history, cached at the edge and in the box. */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim().toLowerCase() ?? "";
  if (!isValidRepoName(name)) {
    return json({ error: "invalid", message: "Pass ?name=owner/repo." }, 400);
  }

  const stored = await readRepo(name);
  if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
    return json(stored, 200, EDGE);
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
    return json(data, 200, EDGE);
  } catch (error) {
    if (error instanceof GitHubError) {
      // GitHub is down or out of requests: an older copy beats an error. Never for a repo GitHub now
      // says is missing, which may have gone private.
      if (stored && (error.kind === "rate_limited" || error.kind === "failed")) {
        return json(stored, 200, "max-age=600");
      }
      const status = { not_found: 404, invalid: 400, rate_limited: 429 }[error.kind as string];
      const cache = error.kind === "not_found" ? "max-age=600" : undefined;
      return json({ error: error.kind, message: error.message }, status ?? 502, cache);
    }
    return json({ error: "failed", message: "Couldn't load the repo." }, 500);
  }
}
