import { fetchRepoData, GitHubError, isValidRepoName } from "../src/lib/github.js";
import { installationToken } from "./_github.js";

const json = (body: unknown, status: number, cdnCache?: string) => {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  if (cdnCache) {
    headers.set("Cache-Control", "public, max-age=300");
    headers.set("Vercel-CDN-Cache-Control", cdnCache);
  } else {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(JSON.stringify(body), { status, headers });
};

/** GET /api/repo?name=owner/repo: a repo's metadata and daily star history, cached at the edge. */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim().toLowerCase() ?? "";
  if (!isValidRepoName(name)) {
    return json({ error: "invalid", message: "Pass ?name=owner/repo." }, 400);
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
    return json(data, 200, "max-age=3600, stale-while-revalidate=86400");
  } catch (error) {
    if (error instanceof GitHubError) {
      const status = { not_found: 404, invalid: 400, rate_limited: 429 }[error.kind as string];
      const cache = error.kind === "not_found" ? "max-age=600" : undefined;
      return json({ error: error.kind, message: error.message }, status ?? 502, cache);
    }
    return json({ error: "failed", message: "Couldn't load the repo." }, 500);
  }
}
