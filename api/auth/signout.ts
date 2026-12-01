import { revoke } from "../_github.js";

/** POST /api/auth/signout with { token }: revokes the token at GitHub. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (typeof body?.token === "string") {
    await revoke(body.token).catch(() => {});
  }
  return new Response(null, { status: 204 });
}
