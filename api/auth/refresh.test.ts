import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./refresh";

beforeEach(() => {
  vi.stubEnv("GITHUB_CLIENT_ID", "Iv23test");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const refresh = () =>
  POST(
    new Request("https://kirby.example/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: "ghr_old" }),
    }),
  );

describe("POST /api/auth/refresh", () => {
  it("returns the new tokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ access_token: "ghu_new", refresh_token: "ghr_new", expires_in: 28800 }),
      ),
    );
    const response = await refresh();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ token: "ghu_new", refreshToken: "ghr_new" });
  });

  it("answers 401 only when GitHub refuses the refresh token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "bad_refresh_token" })),
    );
    expect((await refresh()).status).toBe(401);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Bad gateway", { status: 502 })),
    );
    expect((await refresh()).status).toBe(502);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("fetch failed"))),
    );
    expect((await refresh()).status).toBe(502);
  });
});
