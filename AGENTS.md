# Kirby

Vite + React 19 + Tailwind v4 single-page app, plus one Vercel function (`api/repo.ts`). Data comes from GitHub's `GET /repos/{owner}/{repo}/stargazers/history` (30 weeks a page, newest first, current stargazers only).

## Commands

```sh
pnpm dev          # set GITHUB_TOKEN to give the local /api/repo a 5,000/hour limit
pnpm test         # vitest
pnpm lint && pnpm typecheck && pnpm format:check && pnpm build   # what CI runs
```

## Layout

- `src/lib/github.ts`: every GitHub call, shared by the browser and `api/repo.ts`. Keep it free of imports: Vercel runs the function as plain ESM.
- `src/lib/history.ts`: daily series, buckets, stats and the forecast.
- `src/lib/view.ts`: the view state and its URL format. Every view setting lives in the URL.
- `src/components/StarChart.tsx`: the SVG chart (d3-scale and d3-shape only).

## UI rules

- Series colors are the eight `--series-*` slots in `src/index.css`, light and dark, in the validated order. A repo keeps its slot until it's removed.
- 13px controls use `leading-5` with no vertical padding. That puts Inter's cap band within 0.25px of the box centre at 28px and 32px heights. Icons beside 13px labels in `Button` take `-translate-y-[0.25px]`.
- Re-measure with the optical-spacing skill's `ink-align.mjs` against `fixtures/ink.html` (served by `pnpm dev`) after changing a control.
