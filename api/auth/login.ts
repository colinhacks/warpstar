import { randomBytes } from "node:crypto";
import { clientId, safeReturn } from "../_github.js";

/** GET /api/auth/login?return=/path: starts GitHub's sign-in, remembering where to come back to. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = clientId();
  if (!id) {
    return new Response("Sign-in isn't configured on this deployment.", { status: 503 });
  }
  const state = randomBytes(16).toString("hex");
  const back = Buffer.from(safeReturn(url.searchParams.get("return"))).toString("base64url");
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", id);
  authorize.searchParams.set("redirect_uri", `${url.origin}/api/auth/callback`);
  authorize.searchParams.set("state", state);
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.toString(),
      "Set-Cookie": `kirby_oauth=${state}.${back}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
      "Cache-Control": "no-store",
    },
  });
}
