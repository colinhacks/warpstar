/** A JSON response: cached at Vercel's edge for `cdnCache`, or never cached without one. */
export const json = (body: unknown, status: number, cdnCache?: string) => {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  if (cdnCache) {
    headers.set("Cache-Control", "public, max-age=300");
    headers.set("Vercel-CDN-Cache-Control", cdnCache);
  } else {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(JSON.stringify(body), { status, headers });
};
