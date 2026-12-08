// The database a deployment reads and migrates: main for production, and for a preview a Kyberbase
// branch named after its Git branch, which its first connection makes from main's rows. Free of
// imports, so the build's migration step (scripts/migrate.ts) runs it under plain Node.

type Env = Partial<Record<string, string>>;

/** The longest branch name Kyberbase takes. */
const MAX_BRANCH = 200;

/** FNV-1a, as 8 hex digits: enough to keep apart the few refs a repo has open at once. */
const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
};

/** The preview's branch of the database, or null for production and local runs. */
export const previewBranch = (env: Env = process.env): string | null => {
  const ref = env.VERCEL_ENV === "preview" ? env.VERCEL_GIT_COMMIT_REF?.trim() : undefined;
  if (!ref) {
    return null;
  }
  const name = `preview/${ref}`;
  if (/^[A-Za-z0-9._/-]+$/.test(ref) && name.length <= MAX_BRANCH) {
    return name;
  }
  // Kyberbase names take letters, digits, `.`, `_`, `-` and `/`, and Git's take more. A ref it can't
  // name as it is gets the nearest name plus a hash of the ref, so `a+b` and `a-b` don't share one.
  const suffix = `-${hash(ref)}`;
  return name.replace(/[^A-Za-z0-9._/-]/g, "-").slice(0, MAX_BRANCH - suffix.length) + suffix;
};

/** DATABASE_URL, pointed at the preview's branch on a preview. Null without one. */
export const databaseUrl = (env: Env = process.env): string | null => {
  const url = env.DATABASE_URL?.trim();
  const branch = previewBranch(env);
  if (!url || !branch) {
    return url || null;
  }
  const withBranch = new URL(url);
  withBranch.searchParams.set("options", `branch:${branch},data:true`);
  return withBranch.toString();
};
