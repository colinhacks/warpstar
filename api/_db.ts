// Kirby's cache on its Kyberbase box (`db/schema.sql`): each repo's star history, and the index the
// repo field's autocomplete searches. Every call fails soft: with no DATABASE_URL, or the box slow or
// down, Kirby reads from GitHub as it would without it.
import { Postgres } from "kybersql";
import type { RepoData } from "../src/lib/github.js";

/** How long a box answer may take before Kirby goes to GitHub instead. */
const BUDGET_MS = 1500;

let db: Postgres | null | undefined;

const client = () => {
  if (db === undefined) {
    const url = process.env.DATABASE_URL?.trim();
    db = url
      ? new Postgres(url, {
          max: 4,
          applicationName: "kirby",
          connectTimeoutMs: BUDGET_MS,
          connection: { statement_timeout: String(BUDGET_MS) },
        })
      : null;
  }
  return db;
};

/** The query's rows, or null when there's no box or it didn't answer in time. */
const run = async <R>(text: string, params: unknown[]): Promise<R[] | null> => {
  const pg = client();
  if (!pg) {
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), BUDGET_MS);
  });
  try {
    return await Promise.race([pg.query<R>(text, params), late]);
  } catch (error) {
    console.error("kirby db:", error instanceof Error ? error.message : error);
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/** The stored history of a repo, by its lowercased name, however old. */
export const readRepo = async (name: string): Promise<RepoData | null> => {
  const rows = await run<{ data: RepoData }>("select data from repo_history where name = $1", [
    name,
  ]);
  return rows?.[0]?.data ?? null;
};

/**
 * Stores a repo's history under the name asked for and its canonical one, which differ for a renamed
 * repo, and puts it in the autocomplete index.
 */
export const writeRepo = async (name: string, data: RepoData): Promise<void> => {
  const canonical = data.meta.fullName.toLowerCase();
  await run(
    `insert into repo_history (name, data, fetched_at)
       select distinct n, $3::jsonb, to_timestamp($4::float8 / 1000) from unnest(array[$1::text, $2::text]) as n
     on conflict (name) do update set data = excluded.data, fetched_at = excluded.fetched_at`,
    [name, canonical, JSON.stringify(data), data.fetchedAt],
  );
  await indexRepos([{ fullName: data.meta.fullName, stars: data.meta.stars }]);
};

export interface IndexedRepo {
  fullName: string;
  stars: number;
}

export const indexRepos = async (repos: IndexedRepo[]): Promise<void> => {
  if (repos.length === 0) {
    return;
  }
  await run(
    `insert into repo_index (name, full_name, stars)
       select distinct on (lower(f)) lower(f), f, s from unnest($1::text[], $2::int4[]) as r(f, s)
     on conflict (name) do update set full_name = excluded.full_name, stars = excluded.stars, updated_at = now()`,
    [repos.map((r) => r.fullName), repos.map((r) => r.stars)],
  );
};

/**
 * Repos whose `owner/name` contains `text`, most stars first, with those whose owner or name starts
 * with it ahead of the rest. Null when the box didn't answer.
 */
export const searchRepos = async (text: string, limit = 8): Promise<IndexedRepo[] | null> => {
  const q = text
    .trim()
    .toLowerCase()
    .replace(/[\\%_]/g, "\\$&");
  const rows = await run<{ full_name: string; stars: number }>(
    `select full_name, stars from repo_index
       where name like '%' || $1 || '%'
       order by (name like $1 || '%' or split_part(name, '/', 2) like $1 || '%') desc, stars desc
       limit $2`,
    [q, limit],
  );
  return rows?.map((r) => ({ fullName: r.full_name, stars: r.stars })) ?? null;
};
