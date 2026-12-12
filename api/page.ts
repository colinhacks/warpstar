// The app's page for a link with repos in it (`vercel.json` routes `/?repos=…` here), with link-preview
// tags for that view: the chart from `/api/og` as its image, and the repos in its title. Crawlers don't
// run the app, so the tags have to be in the HTML. The page is the deployment's own `/index.html`, which
// Vercel builds after the functions, so it's fetched rather than bundled.
import { shortNames } from "../src/lib/labels.js";
import { formatView, parseView, type View } from "../src/lib/view.js";

/**
 * The deployment's commit, in each image's URL: X and other crawlers keep a preview image by its URL for
 * days, so a redesigned card needs a new one.
 */
const cardVersion = () => process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The tags a link to `view` on `origin` carries. */
export const shareTags = (view: View, origin: string) => {
  const query = formatView(view);
  const title = `${shortNames(view.repos).join(" vs ")} · GitHub stars`;
  const names = view.repos;
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
  const version = cardVersion();
  const image = `${origin}/api/og${query}${version ? `&v=${version}` : ""}`;
  const tags: Array<[string, string, string]> = [
    ["name", "description", `Daily star history of ${list}.`],
    ["property", "og:type", "website"],
    ["property", "og:site_name", "warpstar.dev"],
    ["property", "og:title", title],
    ["property", "og:description", `Daily star history of ${list}.`],
    ["property", "og:url", `${origin}/${query}`],
    ["property", "og:image", image],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", `Chart of GitHub stars over time for ${list}`],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:image", image],
  ];
  return tags
    .map(([key, name, content]) => `<meta ${key}="${name}" content="${escapeHtml(content)}" />`)
    .join("\n    ");
};

/** The page with its own description and preview tags swapped for `view`'s. */
export const injectTags = (html: string, view: View, origin: string) =>
  html
    .replace(
      /[ \t]*<meta (?:name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*>\n?/g,
      "",
    )
    .replace(/\s*<\/head>/, `\n    ${shareTags(view, origin)}\n  </head>`);

let template: string | null = null;

export const isAppPage = (html: string) =>
  html.includes("</head>") &&
  html.includes('<div id="root">') &&
  html.includes("<title>warpstar.dev");

/** Passes a protected preview's checks: the visitor's sign-in cookie, or an automation bypass. */
const FORWARDED = ["cookie", "x-vercel-protection-bypass"];

/**
 * The built `/index.html`, fetched once per instance. Only the app's own page is kept: a protected
 * preview answers a request without its pass with Vercel's sign-in page, and a 200.
 */
const loadTemplate = async (request: Request, origin: string) => {
  if (template) {
    return template;
  }
  try {
    const headers = Object.fromEntries(
      FORWARDED.flatMap((name) => {
        const value = request.headers.get(name);
        return value ? [[name, value]] : [];
      }),
    );
    const response = await fetch(`${origin}/index.html`, {
      headers,
      signal: AbortSignal.timeout(3000),
    });
    const html = await response.text();
    if (response.ok && isAppPage(html)) {
      template = html;
    }
    return template;
  } catch {
    return null;
  }
};

/** GET /api/page?repos=…: the page, tagged for the view in its query. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const view = parseView(url.search);
  const html = await loadTemplate(request, url.origin);
  const headers = { "Content-Type": "text/html; charset=utf-8" };
  if (!html) {
    // Without the page, crawlers still get the tags, and a browser goes on to the static page.
    const target = JSON.stringify(`/index.html${formatView(view)}`).replaceAll("<", "\\u003c");
    return new Response(
      `<!doctype html><html><head><meta charset="utf-8" /><title>warpstar.dev</title>\n    ${shareTags(view, url.origin)}\n  </head><body><script>location.replace(${target})</script></body></html>`,
      { headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }
  return new Response(view.repos.length > 0 ? injectTags(html, view, url.origin) : html, {
    headers: {
      ...headers,
      "Cache-Control": "public, max-age=0, must-revalidate",
      // Cached at the edge per link until the next deployment, which builds a new page.
      "Vercel-CDN-Cache-Control": "max-age=86400",
    },
  });
}

export const HEAD = GET;
