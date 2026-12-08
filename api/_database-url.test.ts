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

  const options = (ref: string) =>
    new URL(
      databaseUrl({ DATABASE_URL, VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: ref })!,
    ).searchParams.get("options");

  test("points a preview at a data branch named after its Git branch, keeping the URL's settings", () => {
    const url = new URL(
      databaseUrl({
        DATABASE_URL,
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "deps/@types/a+b",
      })!,
    );
    expect(url.searchParams.get("options")).toBe("branch:preview/deps/@types/a+b,data:true");
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.searchParams.get("channel_binding")).toBe("require");
    expect(url.password).toBe("secret");
  });

  const branch = (ref: string) =>
    previewBranch({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: ref });

  test("writes a ref's commas as ~, and names the branch with them", () => {
    expect(options("a,b")).toBe("branch:preview/a~b,data:true");
    expect(branch("a,b")).toBe("preview/a,b");
  });

  test("gives every ref a branch of its own", () => {
    const refs = ["stress/a+b", "stress/a-b", "stress/a@b", "stress/a,b", "stress/a.b", "é/ü"];
    expect(new Set(refs.map(options)).size).toBe(refs.length);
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
