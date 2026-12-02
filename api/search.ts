import { searchRepos } from "./_db.js";
import { json } from "./_respond.js";

/** GET /api/search?q=text: repos whose `owner/name` contains the text, for the repo field's suggestions. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 100) {
    return json({ repos: [] }, 200, "max-age=86400");
  }
  const repos = await searchRepos(q);
  if (!repos) {
    return json({ error: "unavailable", repos: [] }, 503);
  }
  return json({ repos }, 200, "max-age=3600, stale-while-revalidate=86400");
}
