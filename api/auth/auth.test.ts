import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as callback } from "./callback";
import { GET as login } from "./login";

beforeEach(() => {
  vi.stubEnv("GITHUB_CLIENT_ID", "Iv23test");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const signIn = async (back: string) => {
  const response = await login(
    new Request(`https://kirby.example/api/auth/login?return=${encodeURIComponent(back)}`),
  );
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const state = new URL(response.headers.get("location") ?? "").searchParams.get("state");
  return { response, cookie, state };
};

describe("GET /api/auth/login", () => {
  it("sends the visitor to GitHub with a state that the cookie remembers", async () => {
    const { response, cookie, state } = await signIn("/?repos=colinhacks/zod");
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("Iv23test");
    expect(location.searchParams.get("redirect_uri")).toBe(
      "https://kirby.example/api/auth/callback",
    );
    expect(cookie.startsWith(`kirby_oauth=${state}.`)).toBe(true);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("answers 503 when sign-in isn't configured", async () => {
    vi.stubEnv("GITHUB_CLIENT_ID", "");
    const response = await login(new Request("https://kirby.example/api/auth/login"));
    expect(response.status).toBe(503);
  });
});

describe("GET /api/auth/callback", () => {
  it("refuses a state that doesn't match the cookie", async () => {
    const { cookie } = await signIn("/");
    const response = await callback(
      new Request("https://kirby.example/api/auth/callback?code=abc&state=forged", {
        headers: { cookie },
      }),
    );
    expect(response.status).toBe(400);
  });

  it("takes a visitor who cancelled back where they were", async () => {
    const { cookie, state } = await signIn("/?repos=colinhacks/zod");
    const response = await callback(
      new Request(`https://kirby.example/api/auth/callback?error=access_denied&state=${state}`, {
        headers: { cookie },
      }),
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/?repos=colinhacks/zod");
  });

  it("stores the session in the browser and returns to the page", async () => {
    const fetcher = vi.fn(async (input: string | URL | Request, _init?: RequestInit) =>
      String(input).startsWith("https://github.com/login/oauth/access_token")
        ? Response.json({ access_token: "ghu_test", refresh_token: "ghr_test", expires_in: 28800 })
        : Response.json({
            login: "</script><script>alert(1)</script>",
            avatar_url: "https://a/u/1?v=4",
          }),
    );
    vi.stubGlobal("fetch", fetcher);
    const { cookie, state } = await signIn("/?repos=colinhacks/zod");
    const response = await callback(
      new Request(`https://kirby.example/api/auth/callback?code=abc&state=${state}`, {
        headers: { cookie },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    const html = await response.text();
    // One script tag: the login can't close it.
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain('"token":"ghu_test"');
    expect(html).toContain('location.replace("/?repos=colinhacks/zod")');
    const [, init] = fetcher.mock.calls[0] as [unknown, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      client_id: "Iv23test",
      code: "abc",
      redirect_uri: "https://kirby.example/api/auth/callback",
    });
  });

  it("escapes GitHub's error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "bad", error_description: "<img src=x onerror=alert(1)>" }),
      ),
    );
    const { cookie, state } = await signIn("/");
    const response = await callback(
      new Request(`https://kirby.example/api/auth/callback?code=abc&state=${state}`, {
        headers: { cookie },
      }),
    );
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("<img");
  });
});
