# Kirby

Star history for any GitHub repo, from GitHub's [star history API](https://docs.github.com/rest/activity/starring#get-repository-star-history).

![Kirby charting the star history of zod, next.js, react and bun](.github/screenshot.png)

- Daily stars since each repo's first star, for up to eight repos at once
- Total stars or new stars per day, week or month, on a linear or log scale
- A calendar timeline, or every repo lined up at its first star
- Stats for any range: stars gained, stars per day, best day, active days
- A 90-day forecast from the last 90 days' trend
- Links that reopen the same view, and CSV, JSON or PNG export

GitHub's history counts current stargazers only, so stars that were later removed don't appear.

## Links

The URL carries the whole view, so a copied link opens the same chart.

```
/?repos=colinhacks/zod,vercel/next.js   # repos, up to eight
&metric=new                             # total | new
&interval=week                          # day | week | month
&scale=log                              # linear | log
&align=age                              # date | age (since first star)
&range=1y                               # 1m | 3m | 6m | 1y | all | 2025-01-01..2025-06-30
&forecast=1
```

StarTrack links (`#/preload?r=owner,repo`) still open.

## How data loads

Each repo loads from the first source that answers:

1. The browser's cache, kept for an hour
2. `/api/repo?name=owner/repo`, a Vercel function that reads every page of the history and caches the result at the edge for an hour
3. GitHub directly from the browser, on the visitor's own rate limit, or their token if they added one

The function authenticates with `GITHUB_TOKEN` when it's set. A fine-grained token with no permissions can read every public repo, at 5,000 requests an hour.

## Development

```sh
pnpm install
GITHUB_TOKEN=github_pat_… pnpm dev   # the dev server also serves /api/repo
pnpm test
```

CI also runs `pnpm lint`, `pnpm typecheck` and `pnpm build`.

## Credits

Kirby started as a fork of [StarTrack-js](https://github.com/seladb/StarTrack-js) by seladb, MIT licensed.
