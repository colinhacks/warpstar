// Server-side GitHub App access: the installation token /api/repo reads with, and the OAuth calls
// behind "Sign in with GitHub". Files starting with "_" are helpers, not Vercel functions.
import { createSign } from "node:crypto";

const API = "https://api.github.com";

const env = (name: string) => process.env[name]?.trim() || undefined;

export const clientId = () => env("GITHUB_CLIENT_ID");

const appJwt = (appId: string, privateKey: string) => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  // Backdated a minute, since GitHub rejects an iat ahead of its own clock.
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ iat: now - 60, exp: now + 540, iss: appId })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(privateKey, "base64url");
  return `${unsigned}.${signature}`;
};

let cached: { token: string; expiresAt: number } | null = null;

/**
 * A token for the app's installation on its owner's account. It has no permissions, so it reads
 * public data only, on the installation's own rate limit. Null when the app isn't configured.
 */
export const installationToken = async (fetcher: typeof fetch = fetch): Promise<string | null> => {
  const appId = env("GITHUB_APP_ID");
  const privateKey = env("GITHUB_APP_PRIVATE_KEY")?.replaceAll("\\n", "\n");
  if (!appId || !privateKey) {
    return null;
  }
  if (cached && cached.expiresAt - Date.now() > 5 * 60_000) {
    return cached.token;
  }
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${appJwt(appId, privateKey)}`,
    "User-Agent": "kirby-star-history",
  };
  try {
    const installations = (await (
      await fetcher(`${API}/app/installations`, { headers })
    ).json()) as Array<{
      id: number;
    }>;
    const id = installations[0]?.id;
    if (!id) {
      return null;
    }
    const response = await fetcher(`${API}/app/installations/${id}/access_tokens`, {
      method: "POST",
      headers,
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as { token: string; expires_at: string };
    cached = { token: body.token, expiresAt: Date.parse(body.expires_at) };
    return body.token;
  } catch {
    return null;
  }
};

/** Clears the cached installation token. For tests. */
export const resetInstallationToken = () => {
  cached = null;
};

export interface Session {
  token: string;
  refreshToken: string | null;
  /** Epoch milliseconds, or null for a token that doesn't expire. */
  expiresAt: number | null;
  login: string;
  avatarUrl: string;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

/** GitHub's OAuth error, such as `bad_refresh_token`, or "failed" when it didn't answer with one. */
export class OAuthError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "OAuthError";
    this.code = code;
  }
}

/** Exchanges an authorization code or a refresh token at GitHub's OAuth endpoint. */
export const exchange = async (
  params: Record<string, string>,
  fetcher: typeof fetch = fetch,
): Promise<Omit<Session, "login" | "avatarUrl">> => {
  const id = clientId();
  const secret = env("GITHUB_CLIENT_SECRET");
  if (!id || !secret) {
    throw new Error("Sign-in isn't configured on this deployment.");
  }
  const response = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: id, client_secret: secret, ...params }),
  });
  const body = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!body.access_token) {
    throw new OAuthError(
      body.error ?? "failed",
      body.error_description ?? "GitHub didn't return a token.",
    );
  }
  return {
    token: body.access_token,
    refreshToken: body.refresh_token ?? null,
    expiresAt: body.expires_in ? Date.now() + body.expires_in * 1000 : null,
  };
};

export const fetchUser = async (token: string, fetcher: typeof fetch = fetch) => {
  const response = await fetcher(`${API}/user`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "kirby-star-history",
    },
  });
  if (!response.ok) {
    throw new Error("GitHub didn't return the signed-in user.");
  }
  const user = (await response.json()) as { login: string; avatar_url: string };
  return { login: user.login, avatarUrl: user.avatar_url };
};

/** Revokes a user token, so signing out ends it at GitHub too. */
export const revoke = async (token: string, fetcher: typeof fetch = fetch) => {
  const id = clientId();
  const secret = env("GITHUB_CLIENT_SECRET");
  if (!id || !secret) {
    return;
  }
  await fetcher(`${API}/applications/${id}/token`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
      "User-Agent": "kirby-star-history",
    },
    body: JSON.stringify({ access_token: token }),
  });
};

const SELF = "https://kirby.invalid";

/**
 * A path on this site to come back to, never another origin. Browsers drop tabs and newlines from
 * a URL and read "\\" as "/", so "/\t/evil.com" means "//evil.com": resolve the value the way a
 * browser would and keep it only if it stays here.
 */
export const safeReturn = (value: string | null) => {
  if (!value?.startsWith("/") || [...value].some((ch) => ch <= " " || ch === "\\")) {
    return "/";
  }
  const url = new URL(value, SELF);
  return url.origin === SELF ? `${url.pathname}${url.search}${url.hash}` : "/";
};
