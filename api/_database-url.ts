// The database a deployment reads and migrates: main for production, and for a preview a Kyberbase
// branch named after its Git branch, which its first connection makes from main's rows. Free of
// imports, so the build's migration step (scripts/migrate.ts) runs it under plain Node.

type Env = Partial<Record<string, string>>;

/** The preview's branch of the database, or null for production and local runs. */
export const previewBranch = (env: Env = process.env): string | null => {
  const ref = env.VERCEL_ENV === "preview" ? env.VERCEL_GIT_COMMIT_REF?.trim() : undefined;
  return ref ? `preview/${ref}` : null;
};

/** DATABASE_URL, pointed at the preview's branch on a preview. Null without one. */
export const databaseUrl = (env: Env = process.env): string | null => {
  const url = env.DATABASE_URL?.trim();
  const branch = previewBranch(env);
  if (!url || !branch) {
    return url || null;
  }
  const withBranch = new URL(url);
  // `,` separates the options, so a name's `,` goes as `~`, which no Git name holds.
  withBranch.searchParams.set("options", `branch:${branch.replaceAll(",", "~")},data:true`);
  return withBranch.toString();
};
