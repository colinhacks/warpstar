import { exchange, fetchUser, safeReturn } from "../_github.js";

const page = (status: number, body: string, cookie?: string) =>
  new Response(`<!doctype html><meta charset="utf-8"><title>warpstar.dev</title>${body}`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const CLEAR = "kirby_oauth=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0";

const failed = (message: string) =>
  page(400, `<p>${escapeHtml(message)} <a href="/">Back to warpstar.dev</a></p>`, CLEAR);

/**
 * GET /api/auth/callback: GitHub sends the visitor back here. The token goes to the browser's
 * storage through a tiny page, never through a URL.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cookie = request.headers.get("cookie") ?? "";
  const [state, back] = /(?:^|;\s*)kirby_oauth=([^;]*)/.exec(cookie)?.[1]?.split(".") ?? [];
  const code = url.searchParams.get("code");
  if (!state || url.searchParams.get("state") !== state) {
    return failed("That sign-in link expired. Try signing in again.");
  }
  const returnTo = safeReturn(back ? Buffer.from(back, "base64url").toString() : null);
  if (!code) {
    // The visitor pressed Cancel on GitHub's page: take them back where they were.
    return new Response(null, {
      status: 302,
      headers: { Location: returnTo, "Cache-Control": "no-store", "Set-Cookie": CLEAR },
    });
  }
  try {
    const tokens = await exchange({ code, redirect_uri: `${url.origin}/api/auth/callback` });
    const user = await fetchUser(tokens.token);
    // JSON inside a script: escape "<" so no value can close the tag.
    const session = JSON.stringify({ ...tokens, ...user }).replaceAll("<", "\\u003c");
    return page(
      200,
      `<script>try{localStorage.setItem("kirby:session",JSON.stringify(${session}))}catch(e){}location.replace(${JSON.stringify(returnTo).replaceAll("<", "\\u003c")});</script>`,
      CLEAR,
    );
  } catch (error) {
    return failed(error instanceof Error ? error.message : "Sign-in failed.");
  }
}
