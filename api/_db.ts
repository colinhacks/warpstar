// Warpstar's cache on its Kyberbase box (`reylo/schema.sql`): each repo's star history, and the index the
// repo field's autocomplete searches. The queries are `api/sql/*.sql`, typed by Reylo into
// `api/_queries.ts`. A preview reads its own branch of the database (`api/_database-url.ts`). Every call
// fails soft: with no DATABASE_URL, or the box slow or down, Warpstar reads from GitHub as it would
// without it, and an instance the box failed to answer leaves it alone for PAUSE_MS.
import { Postgres, PostgresError } from "kybersql";
import type { RepoData } from "../src/lib/github.js";
import { databaseUrl } from "./_database-url.js";
import * as sql from "./_queries.js";

/**
 * How long a box answer may take before Warpstar goes to GitHub instead. Production's main never idles
 * (AGENTS.md), and a preview's branch waking from idle (5 to 8 s) misses it once.
 */
const BUDGET_MS = 4000;

/**
 * How long an instance leaves the box alone after it failed to answer, so an outage costs one request
 * the budget rather than every call in every request. Longer than a preview's branch takes to wake, so
 * the next try finds it awake.
 */
const PAUSE_MS = 10_000;

let pausedUntil = 0;

/** Whether an error says the box is in trouble, rather than that it refused this query's SQL or data. */
const boxFailed = (error: unknown) =>
  !(error instanceof PostgresError && /^(22|23|42)/.test(error.code));

let db: Postgres | null | undefined;

const client = () => {
  if (db === undefined) {
    const url = databaseUrl();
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

/** What `query` answers, or null when there's no box, or it didn't answer in time or lately. */
const run = async <T>(query: (pg: Postgres) => Promise<T>): Promise<T | null> => {
  const pg = client();
  if (!pg || Date.now() < pausedUntil) {
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.error(`kirby db: no answer within ${BUDGET_MS} ms`);
      pausedUntil = Date.now() + PAUSE_MS;
      resolve(null);
    }, BUDGET_MS);
  });
  try {
    return await Promise.race([query(pg), late]);
  } catch (error) {
    console.error("kirby db:", error instanceof Error ? error.message : error);
    if (boxFailed(error)) {
      pausedUntil = Date.now() + PAUSE_MS;
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/** The stored history of a repo, by its lowercased name, however old. */
export const readRepo = async (name: string): Promise<RepoData | null> => {
  const row = await run((pg) => pg.query(sql.readRepo, { name }));
  return row
    ? {
        meta: {
          fullName: row.full_name,
          description: row.description,
          stars: row.stars,
          avatarUrl: row.avatar_url,
          htmlUrl: row.html_url,
          createdAt: row.created_at,
        },
        history: { start: row.start, daily: row.daily },
        fetchedAt: row.fetched_at,
      }
    : null;
};

/**
 * Stores a repo's history under the name asked for and its canonical one, which differ for a renamed
 * repo, and puts it in the autocomplete index.
 */
export const writeRepo = async (name: string, { meta, history, fetchedAt }: RepoData) => {
  await run((pg) =>
    pg.query(sql.writeRepo, {
      name,
      full_name: meta.fullName,
      description: meta.description,
      stars: meta.stars,
      avatar_url: meta.avatarUrl,
      html_url: meta.htmlUrl,
      created_at: meta.createdAt,
      start: history.start,
      daily: history.daily,
      fetched_at: fetchedAt,
    }),
  );
  await indexRepos([{ fullName: meta.fullName, stars: meta.stars }]);
};

export interface IndexedRepo {
  fullName: string;
  stars: number;
}

export const indexRepos = async (repos: IndexedRepo[]) => {
  if (repos.length === 0) {
    return;
  }
  await run((pg) =>
    pg.query(sql.indexRepos, {
      full_names: repos.map((r) => r.fullName),
      stars: repos.map((r) => r.stars),
    }),
  );
};

/**
 * Repos whose `owner/name` contains `text`, most stars first, with those whose owner or name starts
 * with it ahead of the rest. Null when the box didn't answer.
 */
export const searchRepos = async (text: string, limit = 8): Promise<IndexedRepo[] | null> => {
  const rows = await run((pg) =>
    pg.query(sql.searchRepos, {
      text: text
        .trim()
        .toLowerCase()
        .replace(/[\\%_]/g, "\\$&"),
      limit,
    }),
  );
  return rows?.map((r) => ({ fullName: r.full_name, stars: r.stars })) ?? null;
};
