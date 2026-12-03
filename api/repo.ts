import { isValidRepoName } from "../src/lib/github.js";
import { loadRepo } from "./_load.js";
import { json } from "./_respond.js";

export { FRESH_MS } from "./_load.js";

const EDGE = "max-age=3600, stale-while-revalidate=86400";

/** GET /api/repo?name=owner/repo: a repo's metadata and daily star history, cached at the edge and in the box. */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim().toLowerCase() ?? "";
  if (!isValidRepoName(name)) {
    return json({ error: "invalid", message: "Pass ?name=owner/repo." }, 400);
  }
  try {
    const loaded = await loadRepo(name);
    if ("data" in loaded) {
      return json(loaded.data, 200, loaded.stale ? "max-age=600" : EDGE);
    }
    const { kind, message } = loaded.error;
    const status = { not_found: 404, invalid: 400, rate_limited: 429 }[kind as string];
    const cache = kind === "not_found" ? "max-age=600" : undefined;
    return json({ error: kind, message }, status ?? 502, cache);
  } catch {
    return json({ error: "failed", message: "Couldn't load the repo." }, 500);
  }
}
