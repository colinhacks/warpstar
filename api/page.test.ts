import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultView } from "../src/lib/view";

// The page as Vite builds it: index.html with its script swapped for the bundle.
const BUILT = readFileSync("index.html", "utf8").replace(
  '<script type="module" src="/src/main.tsx"></script>',
  '<script type="module" crossorigin src="/assets/index-abc123.js"></script>',
);

let GET: typeof import("./page").GET;

beforeEach(async () => {
  // A fresh module each time: it keeps the page it fetched.
  vi.resetModules();
  ({ GET } = await import("./page"));
});

afterEach(() => vi.unstubAllGlobals());

const stubPage = (response: () => Response) => {
  const fetcher = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => response());
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

const page = async (query: string, init?: RequestInit) => {
  const response = await GET(new Request(`https://warpstar.dev/api/page${query}`, init));
  return { response, html: await response.text() };
};

/** Each value a tag carries, unescaped. */
const content = (html: string, key: string) =>
  [...html.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, "g"))].map(
    (m) => m[1]!.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code))),
  );

describe("GET /api/page", () => {
  it("tags the page with the view's chart and repos", async () => {
    stubPage(() => new Response(BUILT));
    const { response, html } = await page(
      "?repos=colinhacks/zod,vercel/swr&align=age&range=10..400&sky=night",
    );
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("vercel-cdn-cache-control")).toBe("max-age=86400");
    // An old link's night sky is Dusk's.
    const query = "?repos=colinhacks/zod,vercel/swr&align=age&range=10..400&theme=dusk";
    expect(content(html, "og:image")).toEqual([`https://warpstar.dev/api/og${query}`]);
    expect(content(html, "twitter:image")).toEqual([`https://warpstar.dev/api/og${query}`]);
    expect(content(html, "twitter:card")).toEqual(["summary_large_image"]);
    expect(content(html, "og:url")).toEqual([`https://warpstar.dev/${query}`]);
    expect(content(html, "og:title")).toEqual(["zod vs swr · GitHub stars"]);
    expect(content(html, "description")).toEqual([
      "Daily star history of colinhacks/zod and vercel/swr.",
    ]);
    // The rest of the page is the build's.
    expect(html).toContain('src="/assets/index-abc123.js"');
    expect(html).toContain("<title>warpstar.dev · GitHub star history</title>");
  });

  it("puts the deployment's commit in the image's URL, so crawlers fetch a redesigned card", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "8a08a66f00d");
    stubPage(() => new Response(BUILT));
    const { html } = await page("?repos=colinhacks/zod");
    vi.unstubAllEnvs();
    const image = "https://warpstar.dev/api/og?repos=colinhacks/zod&v=8a08a66";
    expect(content(html, "og:image")).toEqual([image]);
    expect(content(html, "twitter:image")).toEqual([image]);
    expect(content(html, "og:url")).toEqual(["https://warpstar.dev/?repos=colinhacks/zod"]);
  });

  it("names repos that share a name in full", async () => {
    stubPage(() => new Response(BUILT));
    const { html } = await page("?repos=a/zod,b/zod,c/swr");
    expect(content(html, "og:title")).toEqual(["a/zod vs b/zod vs swr · GitHub stars"]);
    expect(content(html, "og:description")).toEqual([
      "Daily star history of a/zod, b/zod and c/swr.",
    ]);
  });

  it("drops junk from the query, so nothing it carries reaches the HTML", async () => {
    stubPage(() => new Response(BUILT));
    const { html } = await page(
      `?repos=${encodeURIComponent('"><script>alert(1)</script>')},colinhacks/zod&scale=${encodeURIComponent('"><b>')}&range=x..y`,
    );
    expect(html).not.toContain("alert");
    expect(html).not.toContain("<b>");
    expect(content(html, "og:image")).toEqual(["https://warpstar.dev/api/og?repos=colinhacks/zod"]);
  });

  it("escapes what it writes", async () => {
    const { shareTags } = await import("./page");
    const tags = shareTags({ ...defaultView, repos: ['a"b/<c>&d'] }, "https://x.test");
    expect(tags).not.toMatch(/<c>|"b|&d/);
    expect(tags).toContain("&#60;c&#62;&#38;d");
  });

  it("serves the page untouched for a query with no repos", async () => {
    stubPage(() => new Response(BUILT));
    const { html } = await page("?repos=nope");
    expect(html).toBe(BUILT);
  });

  it("fetches the page once, sending the visitor's cookie along", async () => {
    const fetcher = stubPage(() => new Response(BUILT));
    await page("?repos=colinhacks/zod", { headers: { cookie: "_vercel_jwt=abc" } });
    await page("?repos=vercel/swr");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe("https://warpstar.dev/index.html");
    expect(init?.headers).toEqual({ cookie: "_vercel_jwt=abc" });
  });

  it("passes a preview's bypass along, and won't keep a sign-in page served in its place", async () => {
    const signIn =
      "<!doctype html><html><head><title>Login – Vercel</title></head><body></body></html>";
    const fetcher = stubPage(() => new Response(signIn));
    const first = await page("?repos=colinhacks/zod", {
      headers: { "x-vercel-protection-bypass": "secret" },
    });
    expect(fetcher.mock.calls[0]![1]?.headers).toEqual({ "x-vercel-protection-bypass": "secret" });
    expect(first.html).not.toContain("Login");
    expect(first.response.headers.get("cache-control")).toBe("no-store");
    fetcher.mockImplementation(async () => new Response(BUILT));
    const second = await page("?repos=colinhacks/zod");
    expect(second.html).toContain("/assets/index-abc123.js");
  });

  it("still serves the tags when the page won't load, and sends a browser on to it", async () => {
    stubPage(() => new Response("Unauthorized", { status: 401 }));
    const { response, html } = await page("?repos=colinhacks/zod");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(content(html, "og:image")).toEqual(["https://warpstar.dev/api/og?repos=colinhacks/zod"]);
    expect(html).toContain('location.replace("/index.html?repos=colinhacks/zod")');
  });
});
