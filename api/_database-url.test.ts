import { describe, expect, test } from "vitest";
import { databaseUrl, previewBranch } from "./_database-url";

const DATABASE_URL =
  "postgres://kb_1:secret@192.0.2.1/kirby?sslmode=require&channel_binding=require";

describe("databaseUrl", () => {
  test("is DATABASE_URL in production and locally", () => {
    expect(
      databaseUrl({ DATABASE_URL, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" }),
    ).toBe(DATABASE_URL);
    expect(databaseUrl({ DATABASE_URL })).toBe(DATABASE_URL);
  });

  test("points a preview at a data branch named after its Git branch, keeping the URL's settings", () => {
    const url = new URL(
      databaseUrl({ DATABASE_URL, VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "feat/a b" })!,
    );
    expect(url.searchParams.get("options")).toMatch(
      /^branch:preview\/feat\/a-b-[0-9a-f]{8},data:true$/,
    );
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.searchParams.get("channel_binding")).toBe("require");
    expect(url.password).toBe("secret");
  });

  const branch = (ref: string) =>
    previewBranch({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: ref });

  test("keeps a ref Kyberbase can name as it is", () => {
    expect(branch("dependabot/npm_and_yarn/vite-8.1.6")).toBe(
      "preview/dependabot/npm_and_yarn/vite-8.1.6",
    );
  });

  test("gives refs that read alike once rewritten branches of their own", () => {
    const names = [
      "stress/a+b",
      "stress/a-b",
      "stress/a@b",
      "stress/a b",
      "stress/a#b",
      "stress/aéb",
    ].map(branch);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name).toMatch(/^preview\/[A-Za-z0-9._/-]+$/);
    }
  });

  test("keeps a long ref within Kyberbase's 200 characters, apart from another with the same start", () => {
    const long = `deps/${"x".repeat(300)}`;
    expect(branch(`${long}-1`)!.length).toBeLessThanOrEqual(200);
    expect(branch(`${long}-1`)).not.toBe(branch(`${long}-2`));
  });

  test("never names main's own branch, even for a preview of main", () => {
    expect(previewBranch({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "main" })).toBe(
      "preview/main",
    );
  });

  test("is null without DATABASE_URL", () => {
    expect(databaseUrl({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "x" })).toBeNull();
    expect(databaseUrl({ DATABASE_URL: " " })).toBeNull();
  });
});
