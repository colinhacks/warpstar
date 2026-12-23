# Warpstar

Daily star history for any GitHub repo: [warpstar.dev](https://warpstar.dev)

```
/?repos=colinhacks/zod,vercel/next.js   # up to eight
&align=age                              # line every repo up at its first star
&range=2025-01-01..2025-06-30           # a zoom; with align=age, days since the first star
&sky=night                              # page | night
&stardust=off                           # on | off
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

Sign-in and the server's own rate limit come from a GitHub App with no permissions. Set its credentials on the server:

```sh
GITHUB_APP_ID=
GITHUB_APP_PRIVATE_KEY=   # the app's .pem
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

Each origin that offers sign-in needs `<origin>/api/auth/callback` in the app's callback URLs.

The page font is [Instrument Sans](https://github.com/Instrument/instrument-sans), the name's is [Geist](https://github.com/vercel/geist-font), and the chart's is [Fredoka](https://github.com/google/fonts/tree/main/ofl/fredoka), all under the SIL OFL 1.1. Forked from [StarTrack-js](https://github.com/seladb/StarTrack-js) by seladb.
