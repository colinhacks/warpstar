# Kirby

Star history for any GitHub repo: [kirby-stars.vercel.app](https://kirby-stars.vercel.app)

```
/?repos=colinhacks/zod,vercel/next.js   # up to eight
&metric=new                             # total | new
&interval=week                          # day | week | month
&scale=log                              # linear | log
&align=age                              # date | age (since first star)
&range=1y                               # 1m | 3m | 6m | 1y | all | 2025-01-01..2025-06-30
&forecast=1
```

Counts come from GitHub's [star history API](https://docs.github.com/rest/activity/starring#get-repository-star-history), which leaves out removed stars.

## Development

```sh
pnpm install
pnpm dev
pnpm test
pnpm lint
pnpm build
```

Set `GITHUB_TOKEN` on the server to raise its limit from 60 to 5,000 requests an hour. A fine-grained token with no permissions is enough.

Forked from [StarTrack-js](https://github.com/seladb/StarTrack-js) by seladb.
