// Fills the autocomplete index with every public repo of at least MIN stars, from GitHub search. Run
// it again to refresh the counts; charting a repo also indexes it.
//
//   lowkey run --reason "Seed Warpstar's autocomplete index" GITHUB_APP_ID GITHUB_APP_PRIVATE_KEY DATABASE_URL -- node scripts/seed-index.ts [MIN] [MAX]
//
// GitHub search answers at most 1,000 results a query and 30 queries a minute, so it walks down the
// star counts a window at a time: about 30 minutes for the repos of 1,000 stars or more. MAX resumes
// a run that stopped, from the last window it printed.
import { Postgres } from "kybersql";
import * as sql from "../api/_queries.ts";
import { installationToken } from "../api/_github.ts";

const min = Number(process.argv[2] ?? 1000);
const max = process.argv[3] ? Number(process.argv[3]) : null;
if (!(await installationToken())) {
  throw new Error("Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.");
}
if (!process.env.DATABASE_URL) {
  throw new Error("Set DATABASE_URL.");
}
const db = new Postgres(process.env.DATABASE_URL);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface SearchPage {
  total_count: number;
  items: Array<{ full_name: string; stargazers_count: number; private: boolean }>;
}

const search = async (query: string, page: number): Promise<SearchPage> => {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=100&page=${page}`;
  for (;;) {
    // An installation token lasts an hour; this hands back a new one before it runs out.
    const token = await installationToken();
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "kirby-star-history",
      },
    });
    if (response.ok) {
      return (await response.json()) as SearchPage;
    }
    if (response.status === 403 || response.status === 429) {
      const reset = Number(response.headers.get("x-ratelimit-reset")) * 1000;
      const wait = Math.max(5_000, reset - Date.now() + 1_000);
      console.log(`rate limited; waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    throw new Error(`GitHub search returned ${response.status}: ${await response.text()}`);
  }
};

let upper: number | null = max;
let indexed = 0;
for (;;) {
  const range = upper === null ? `>=${min}` : `${min}..${upper}`;
  let lowest = Infinity;
  let total = 0;
  for (let page = 1; page <= 10; page++) {
    const { total_count, items } = await search(`stars:${range} is:public`, page);
    total = total_count;
    const repos = items
      .filter((r) => !r.private)
      .map((r) => ({ fullName: r.full_name, stars: r.stargazers_count }));
    if (repos.length > 0) {
      await db.query(sql.indexRepos, {
        full_names: repos.map((r) => r.fullName),
        stars: repos.map((r) => r.stars),
      });
    }
    indexed += repos.length;
    lowest = Math.min(lowest, ...repos.map((r) => r.stars));
    // About 30 a minute, GitHub's limit for search.
    await sleep(2_100);
    if (items.length < 100) {
      break;
    }
  }
  console.log(`stars ${range}: ${total} repos; ${indexed} indexed so far`);
  if (total <= 1000 || !Number.isFinite(lowest)) {
    break;
  }
  // The next window starts at the lowest count seen, which repeats a few repos rather than skipping
  // any. More than 1,000 repos at one count would loop, so that count is left behind.
  upper = lowest === upper ? lowest - 1 : lowest;
}

const [row] = await db.query<{ n: number }>("select count(*)::int4 as n from repo_index");
console.log(`done: ${row?.n} repos in the index`);
await db.end();
