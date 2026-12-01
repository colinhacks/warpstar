import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installationToken, resetInstallationToken, safeReturn } from "./_github";

afterEach(() => {
  vi.unstubAllEnvs();
  resetInstallationToken();
});

describe("installationToken", () => {
  it("signs a JWT as the app and caches the installation's token", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    vi.stubEnv("GITHUB_APP_ID", "6011426");
    // Vercel's dashboard keeps a pasted key's newlines as "\n".
    vi.stubEnv("GITHUB_APP_PRIVATE_KEY", pem.replaceAll("\n", "\\n"));

    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const jwt = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
      const [header, payload, signature] = jwt.split(".");
      const valid = createVerify("RSA-SHA256")
        .update(`${header}.${payload}`)
        .verify(publicKey, signature ?? "", "base64url");
      expect(valid).toBe(true);
      expect(JSON.parse(Buffer.from(payload ?? "", "base64url").toString()).iss).toBe("6011426");
      return String(input).endsWith("/app/installations")
        ? Response.json([{ id: 187929585 }])
        : Response.json({
            token: "ghs_test",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          });
    });

    expect(await installationToken(fetcher)).toBe("ghs_test");
    expect(await installationToken(fetcher)).toBe("ghs_test");
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
      "https://api.github.com/app/installations",
      "https://api.github.com/app/installations/187929585/access_tokens",
    ]);
  });

  it("is null when the app isn't configured", async () => {
    vi.stubEnv("GITHUB_APP_ID", "");
    expect(await installationToken(vi.fn())).toBeNull();
  });
});

describe("safeReturn", () => {
  // Browsers drop tabs and newlines from URLs and read "\\" as "/", so any of these after the
  // first slash would turn the path into another origin.
  const sneaky = [...Array.from({ length: 0x21 }, (_, code) => String.fromCharCode(code)), "\\"];
  it.each(sneaky.map((ch) => [JSON.stringify(ch), `/${ch}/evil.example`]))(
    "refuses a path with %s after its slash",
    (_, value) => {
      expect(safeReturn(value)).toBe("/");
    },
  );

  it.each([
    ["/?repos=colinhacks/zod", "/?repos=colinhacks/zod"],
    ["/?repos=a/b%20c#x", "/?repos=a/b%20c#x"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    [null, "/"],
  ])("keeps %s on this site as %s", (value, expected) => {
    expect(safeReturn(value)).toBe(expected);
  });
});
