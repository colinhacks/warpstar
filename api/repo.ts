import { isValidRepoName } from "../src/lib/github.js";
import { readRepo } from "./_db.js";
import { loadRepo } from "./_load.js";
import { json } from "./_respond.js";

export { FRESH_MS } from "./_load.js";

const EDGE = "max-age=3600, stale-while-revalidate=86400";

/**
 * A signed-in visitor's load, on their token, as lines of JSON: `{"progress":[done,total]}` for each
 * page GitHub answers, so the page can show how far along it is, then `{"data":…}` or
 * `{"error":…,"message":…}`. Never cached.
 */
const streamed = (name: string, token: string) => {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: unknown) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        const loaded = await loadRepo(name, {
          token,
          onProgress: (done, total) => send({ progress: [done, total] }),
        });
        send(
          "data" in loaded
            ? { data: loaded.data }
            : { error: loaded.error.kind, message: loaded.error.message },
        );
      } catch {
        send({ error: "failed", message: "Couldn't load the repo." });
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
};

/**
 * GET /api/repo?name=owner/repo: a repo's metadata and daily star history, cached at the edge and in the
 * box. With `&stored`, the box's copy however old, or a 404 without asking GitHub. With a signed-in
 * visitor's token as `Authorization: Bearer …`, GitHub is asked on their rate limit rather than
 * Warpstar's, and what it answers is stored all the same, streamed with its progress (`streamed`); the
 * token is used for that request's calls only.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = params.get("name")?.trim().toLowerCase() ?? "";
  if (!isValidRepoName(name)) {
    return json({ error: "invalid", message: "Pass ?name=owner/repo." }, 400);
  }
  if (params.has("stored")) {
    const stored = await readRepo(name);
    return stored
      ? json(stored, 200, "max-age=300")
      : json({ error: "not_stored", message: "Not stored yet." }, 404, "max-age=60");
  }
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (token) {
    return streamed(name, token);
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
