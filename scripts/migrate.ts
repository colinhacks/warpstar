// Runs Reylo's migrations on the deployment's database, as the last step of Vercel's build
// (`buildCommand` in vercel.json): production's main, or the preview's branch
// (api/_database-url.ts). A preview's branch the migrations can't go onto, such as one that ran a
// draft migration its Git branch has since edited, is reset to a fresh copy of main and migrated
// again. Without DATABASE_URL it does nothing.
import { execFileSync } from "node:child_process";
import { Postgres } from "kybersql";
import { databaseUrl, previewBranch } from "../api/_database-url.ts";

const url = databaseUrl();
if (!url) {
  console.log("migrate: no DATABASE_URL, so no migrations to run");
  process.exit(0);
}

// The URL goes to Reylo through .reylo.yaml's direct_url, never on a command line.
const deploy = () =>
  execFileSync("node_modules/.bin/reylo", ["migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, REYLO_DIRECT_URL: url },
  });

const branch = previewBranch();
if (branch) {
  // A preview's first connection makes its branch, which can take longer than Reylo waits to connect
  // (13 s for the first branch on a rebuilt box). Make it here, with time to spare, so a failure below
  // is the migrations' and the reset finds a branch to reset.
  const db = new Postgres(url, { max: 1, connectTimeoutMs: 120_000 });
  await db.query("select 1");
  await db.end();
}
try {
  deploy();
} catch (error) {
  if (!branch) {
    throw error;
  }
  // The box's own database acts on a database's branches; the credential opens it too.
  const box = new URL(process.env.DATABASE_URL!);
  const database = decodeURIComponent(box.pathname.slice(1));
  box.pathname = "/kyberbase";
  const db = new Postgres(box.toString(), { max: 1 });
  await db.query("select kyberbase.reset($1, $2)", [database, branch]);
  await db.end();
  console.log(`migrate: reset ${branch} to a fresh copy of main`);
  deploy();
}
