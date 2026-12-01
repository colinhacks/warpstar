import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "./session";

const KEY = "kirby:session";
let store: Map<string, string>;

const expiring: Session = {
  token: "ghu_old",
  refreshToken: "ghr_old",
  expiresAt: Date.now() + 60_000,
  login: "octocat",
  avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
};

// session.ts keeps the session in module state, so each test loads a fresh copy.
const load = () => import("./session");

beforeEach(() => {
  vi.resetModules();
  store = new Map([[KEY, JSON.stringify(expiring)]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
});

afterEach(() => vi.unstubAllGlobals());

describe("getToken", () => {
  it("stores the refreshed token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          token: "ghu_new",
          refreshToken: "ghr_new",
          expiresAt: Date.now() + 28_800_000,
        }),
      ),
    );
    const session = await load();
    expect(await session.getToken()).toBe("ghu_new");
    expect(JSON.parse(store.get(KEY) ?? "null").token).toBe("ghu_new");
  });

  it("keeps the sign-in when the refresh fails for any reason but an expired token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "failed" }, { status: 502 })),
    );
    const session = await load();
    expect(await session.getToken()).toBe("ghu_old");
    expect(session.getSession()?.token).toBe("ghu_old");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    );
    expect(await session.getToken()).toBe("ghu_old");
    expect(store.has(KEY)).toBe(true);
  });

  it("signs out when GitHub refuses the refresh token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "expired" }, { status: 401 })),
    );
    const session = await load();
    expect(await session.getToken()).toBeNull();
    expect(store.has(KEY)).toBe(false);
  });

  it("takes another tab's refresh instead of signing out", async () => {
    const newer = { ...expiring, token: "ghu_other_tab", expiresAt: Date.now() + 28_800_000 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        // The other tab refreshed first, so this tab's refresh token is spent.
        store.set(KEY, JSON.stringify(newer));
        return Response.json({ error: "expired" }, { status: 401 });
      }),
    );
    const session = await load();
    expect(await session.getToken()).toBe("ghu_other_tab");
    expect(JSON.parse(store.get(KEY) ?? "null").token).toBe("ghu_other_tab");
  });

  it("stays signed out when the visitor signs out during a refresh", async () => {
    const session = await load();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/auth/refresh") {
          session.signOut();
          return Response.json({
            token: "ghu_new",
            refreshToken: "ghr_new",
            expiresAt: Date.now() + 28_800_000,
          });
        }
        return new Response(null, { status: 204 });
      }),
    );
    expect(await session.getToken()).toBeNull();
    expect(store.has(KEY)).toBe(false);
    expect(session.getSession()).toBeNull();
  });
});
