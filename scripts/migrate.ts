// Runs Reylo's migrations on the deployment's database, as the last step of Vercel's build
// (`buildCommand` in vercel.json): production's main, or the preview's branch
// (api/_database-url.ts). A preview's branch whose history the migrations can't go onto, such as one
// that ran a draft migration its Git branch has since edited, is reset to a fresh copy of main and
// migrated again. Without DATABASE_URL it does nothing.
import { execFileSync } from "node:child_process";
import { Postgres } from "kybersql";
import { databaseUrl, previewBranch } from "../api/_database-url.ts";

// The problems Reylo reports when a database ran migrations the files no longer list as it ran them,
// which a fresh copy of main fixes. Every other problem is in the files or the rows, where a reset
// would only throw the branch's data away and fail again.
const HISTORY = new Set([
  "applied-migration-edited",
  "applied-migration-missing",
  "history-out-of-order",
  "database-not-at-migrations",
]);

type Result = {
  ok: boolean;
  problems?: { code: string }[];
  /** The migrations a database ran after the last one the files list. */
  result?: { ahead?: string[] };
  log: string[];
};

const url = databaseUrl();
if (!url) {
  console.log("migrate: no DATABASE_URL, so no migrations to run");
  process.exit(0);
}

// The URL goes to Reylo through .reylo.yaml's direct_url, never on a command line.
const deploy = (): Result => {
  let stdout: string;
  try {
    stdout = execFileSync("node_modules/.bin/reylo", ["migrate", "deploy", "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, REYLO_DIRECT_URL: url },
    });
  } catch (error) {
    stdout = (error as { stdout?: string }).stdout ?? "";
  }
  let result: Result;
  try {
    result = JSON.parse(stdout) as Result;
  } catch {
    // Reylo stopped before it could report, and said why on stderr.
    console.log(stdout);
    process.exit(1);
  }
  console.log(result.log.join("\n"));
  return result;
};

const branch = previewBranch();
if (branch) {
  // A preview's first connection makes its branch, which can take longer than Reylo waits to connect
  // (13 s for the first branch on a rebuilt box). Make it here, with time to spare, so a failure below
  // is the migrations' and the reset finds a branch to reset.
  const db = new Postgres(url, { max: 1, connectTimeoutMs: 120_000 });
  await db.query("select 1");
  await db.end();
}
let result = deploy();
// Deploy runs nothing and succeeds on a database that is only ahead of the files, which is right for
// production after a rollback. A preview's branch got there by running a migration since deleted.
const stale = result.ok
  ? (result.result?.ahead?.length ?? 0) > 0
  : result.problems?.every((problem) => HISTORY.has(problem.code));
if (branch && stale) {
  // The box's own database acts on a database's branches; the credential opens it too.
  const box = new URL(process.env.DATABASE_URL!);
  const database = decodeURIComponent(box.pathname.slice(1));
  box.pathname = "/kyberbase";
  const db = new Postgres(box.toString(), { max: 1 });
  await db.query("select kyberbase.reset($1, $2)", [database, branch]);
  await db.end();
  console.log(`migrate: reset ${branch} to a fresh copy of main`);
  result = deploy();
}
process.exit(result.ok ? 0 : 1);
