// Runs _db.ts's real SQL on a throwaway Postgres, started from the `initdb` and `pg_ctl` on PATH
// (Homebrew's `postgresql`), with Reylo's migrations deployed. Skipped where there are none.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { type AddressInfo, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { RepoData } from "../src/lib/github";

const has = (bin: string) => {
  try {
    execFileSync("which", [bin], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });

const repo = (fullName: string, stars: number, fetchedAt = 1_700_000_000_000): RepoData => ({
  meta: {
    fullName,
    description: null,
    stars,
    avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
    htmlUrl: `https://github.com/${fullName}`,
    createdAt: "2020-03-08T13:01:28.000000Z",
  },
  history: { start: 18_329, daily: [3, 0, 12] },
  fetchedAt,
});

describe.skipIf(!has("initdb") || !has("pg_ctl"))("_db on Postgres", () => {
  const dir = mkdtempSync(join(tmpdir(), "kirby-db-"));
  const data = join(dir, "data");
  let db: typeof import("./_db");

  beforeAll(async () => {
    const port = await freePort();
    execFileSync("initdb", ["-D", data, "-U", "postgres", "-A", "trust", "--no-sync"], {
      stdio: "ignore",
    });
    execFileSync("pg_ctl", [
      "start",
      "-D",
      data,
      "-w",
      "-l",
      join(dir, "log"),
      "-o",
      `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c fsync=off`,
    ]);
    const url = `postgres://postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
    execFileSync("node_modules/.bin/reylo", ["migrate", "deploy", "--url", url], {
      stdio: "ignore",
    });
    process.env.DATABASE_URL = url;
    db = await import("./_db");
  }, 120_000);

  afterAll(() => {
    execFileSync("pg_ctl", ["stop", "-D", data, "-m", "immediate"], { stdio: "ignore" });
    rmSync(dir, { recursive: true, force: true });
  });

  test("stores a history and reads it back", async () => {
    expect(await db.readRepo("colinhacks/zod")).toBeNull();
    const zod = repo("colinhacks/zod", 40_000);
    zod.meta.description = "TypeScript-first schema validation";
    await db.writeRepo("colinhacks/zod", zod);
    expect(await db.readRepo("colinhacks/zod")).toEqual(zod);

    await db.writeRepo("colinhacks/zod", repo("colinhacks/zod", 41_000, 1_800_000_000_000));
    const stored = await db.readRepo("colinhacks/zod");
    expect(stored?.meta.stars).toBe(41_000);
    expect(stored?.fetchedAt).toBe(1_800_000_000_000);
  });

  test("stores a renamed repo under both names", async () => {
    await db.writeRepo("old-owner/old-name", repo("New-Owner/New-Name", 7));
    expect((await db.readRepo("old-owner/old-name"))?.meta.fullName).toBe("New-Owner/New-Name");
    expect((await db.readRepo("new-owner/new-name"))?.meta.fullName).toBe("New-Owner/New-Name");
    expect(await db.searchRepos("new-owner")).toEqual([
      { fullName: "New-Owner/New-Name", stars: 7 },
    ]);
  });

  test("searches the index, prefix matches first, then by stars", async () => {
    await db.indexRepos([
      { fullName: "vercel/next.js", stars: 140_000 },
      { fullName: "vercel/swr", stars: 32_000 },
      { fullName: "someone/vercel-tools", stars: 200_000 },
      { fullName: "acme/my_vercel", stars: 500_000 },
      // A repo twice in one batch must not drop the batch.
      { fullName: "vercel/swr", stars: 32_000 },
    ]);
    expect((await db.searchRepos("vercel"))?.map((r) => r.fullName)).toEqual([
      "someone/vercel-tools",
      "vercel/next.js",
      "vercel/swr",
      "acme/my_vercel",
    ]);
    expect((await db.searchRepos("y_v"))?.map((r) => r.fullName)).toEqual(["acme/my_vercel"]);
    expect(await db.searchRepos("y%v")).toEqual([]);
  });
});

test("leaves a box that failed to answer alone for a while", async () => {
  let connections = 0;
  // A box that hangs up on every connection.
  const server = createServer((socket) => {
    connections++;
    socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const url = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
  vi.resetModules();
  const db = await import("./_db");
  const now = vi.spyOn(Date, "now");
  vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await db.searchRepos("react")).toBeNull();
    const tried = connections;
    expect(tried).toBeGreaterThan(0);
    expect(await db.readRepo("vercel/swr")).toBeNull();
    expect(connections).toBe(tried);

    now.mockReturnValue(Date.now() + 11_000);
    expect(await db.searchRepos("react")).toBeNull();
    expect(connections).toBeGreaterThan(tried);
  } finally {
    vi.restoreAllMocks();
    process.env.DATABASE_URL = url;
    server.close();
  }
});
