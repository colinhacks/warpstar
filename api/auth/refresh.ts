import { exchange, OAuthError } from "../_github.js";

/** POST /api/auth/refresh with { refreshToken }: a fresh user token, since GitHub's expire in 8 hours. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { refreshToken?: unknown } | null;
  if (typeof body?.refreshToken !== "string") {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  try {
    const tokens = await exchange({
      grant_type: "refresh_token",
      refresh_token: body.refreshToken,
    });
    return Response.json(tokens, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Only GitHub refusing the refresh token ends the sign-in. Anything else is worth retrying.
    return error instanceof OAuthError && error.code === "bad_refresh_token"
      ? Response.json({ error: "expired" }, { status: 401 })
      : Response.json({ error: "failed" }, { status: 502 });
  }
}
