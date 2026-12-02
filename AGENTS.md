# Kirby

Every push to `main` deploys to production on Vercel. Run `pnpm lint && pnpm test && pnpm build` first: there is no CI.

- `src/lib/github.ts` makes every GitHub call, for the browser and `api/repo.ts`. Keep it free of imports: Vercel runs the function as plain ESM.
- `api/repo.ts` serves public, cached responses, so it passes `publicOnly` and never returns a private repo.
- `api/_db.ts` is the cache on Kirby's [Kyberbase](https://github.com/colinhacks/kyber) box: each repo's daily star history, and the index `/api/search` reads for the repo field's suggestions. Every call fails soft, so with no `DATABASE_URL` or the box down, `/api/repo` reads from GitHub as before. The driver is `kybersql`, unpublished, packed into `vendor/` from the kyber repo, which runs Reylo's queries as they are.
- [Reylo](https://reylo.dev) keeps the schema and types the queries. The schema is `reylo/schema.sql`: change it, then `reylo migrate new <name>` and `reylo migrate dev`. The queries are `api/sql/*.sql`, which `pnpm db:generate` writes into `api/_queries.ts`. Both read the development database `.reylo.yaml` names, a local Postgres 18 on port 54329 that also holds the shadow databases, since the box's credential opens only its own database (`initdb -U postgres -A trust` and `pg_ctl start -o "-p 54329"` from `postgresql@18`, then `createdb kirby` and `reylo migrate dev`).
- Vercel's build migrates, as its last step (`buildCommand` in `vercel.json` runs `scripts/migrate.ts`, never a `vercel-build` script, which Vercel's function builder runs again for each function): production's main, or a preview's own database, the Kyberbase branch `preview/<Git branch>` that `api/_database-url.ts` names for the functions too. Its first connection makes it from main's rows, a branch the migrations can't go onto is reset from main, and one idle for 30 days is archived.
- Scripts run under plain Node, which can't follow the `.js` imports the functions use for their `.ts` siblings: a script imports only modules that load there (`api/_queries.ts`, not `api/_db.ts`), which `scripts/imports.test.ts` checks.
- `scripts/seed-index.ts` fills the suggestion index from GitHub search. Charting a repo indexes it too.
- `api/_github.ts` holds the GitHub App ([settings](https://github.com/settings/apps/kirby-star-history)): the installation token `api/repo.ts` reads with, and the OAuth calls behind sign-in. Files starting with `_` aren't functions, and `.vercelignore` keeps the tests in `api/` from deploying as functions.
- A visitor's token reaches the browser only through the page `api/auth/callback.ts` serves, never in a URL. A new deployment origin needs its callback URL added to the app.
- Dependencies are exact versions at least 7 days old (`pnpm-workspace.yaml`).
- Series colors are the `--series-*` slots in `src/index.css`, in that order. A repo keeps its slot until it's removed.
- The chart is lettered in xkcd Script (`public/fonts`, CC BY-NC 3.0, credited in the sidebar's footnote). `StarChart` measures text on a canvas, so it measures again once the font loads.
- The page is set in Instrument Sans (`public/fonts`, SIL OFL 1.1). `src/components/Sidebar.tsx` holds everything beside the chart, in 28px rows on a 13px/20px line. Its marks carry sub-pixel nudges measured with the optical-spacing skill: re-measure after changing one.
