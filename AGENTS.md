# Kirby

Every push to `main` deploys to production on Vercel. Run `pnpm lint && pnpm test && pnpm build` first: there is no CI.

- `src/lib/github.ts` makes every GitHub call, for the browser and `api/repo.ts`. Keep it free of imports: Vercel runs the function as plain ESM.
- `api/repo.ts` serves public, cached responses, so it passes `publicOnly` and never returns a private repo.
- Dependencies are exact versions at least 7 days old (`pnpm-workspace.yaml`).
- Series colors are the `--series-*` slots in `src/index.css`, in that order. A repo keeps its slot until it's removed.
- 13px controls use `leading-5` with no vertical padding, and their icons take `-translate-y-[0.25px]`. Re-measure with the optical-spacing skill after changing one.
