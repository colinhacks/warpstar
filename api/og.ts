import type { ChartOptions } from "../src/lib/chart.js";
import { viewDomain } from "../src/lib/chart.js";
import type { RepoData } from "../src/lib/github.js";
import { PALETTES, seriesColor } from "../src/lib/palette.js";
import { lookOf, parseView, type View } from "../src/lib/view.js";
import { renderCard } from "./_card.js";
import { loadRepo } from "./_load.js";

/** How long the image waits for a repo before leaving it out. */
const BUDGET_MS = 8000;

const LONG = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
/** A card missing a repo that failed to load is redrawn sooner. */
const SHORT = "public, max-age=60, s-maxage=600";

/** A repo's history, or null when it didn't load in time. */
const loadWithin = async (name: string): Promise<{ data: RepoData; stale: boolean } | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), BUDGET_MS);
  });
  try {
    const loaded = await Promise.race([loadRepo(name.toLowerCase()), late]);
    return loaded && "data" in loaded ? loaded : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * The chart a view draws from the repos that loaded, each in the color of its place in the link in the
 * view's theme, as the page colors them when it opens the link. Null when none loaded.
 */
export const viewChart = (view: View, repos: Array<RepoData | null>): ChartOptions | null => {
  const palette = PALETTES[lookOf(view).theme];
  const seen = new Set<string>();
  const series = repos.flatMap((data, slot) => {
    const id = data?.meta.fullName.toLowerCase();
    if (!data || !id || seen.has(id)) {
      return [];
    }
    seen.add(id);
    const color = seriesColor(palette, slot);
    return [{ id, label: data.meta.fullName, color, history: data.history }];
  });
  if (series.length === 0) {
    return null;
  }
  const domain = viewDomain(
    series.map((s) => s.history),
    view.align,
    view.range,
  );
  if (!domain) {
    return null;
  }
  return {
    series,
    align: view.align,
    domain,
    zoomed: view.range !== null,
  };
};

const png = (body: Uint8Array, cache: string) =>
  new Response(new Uint8Array(body), {
    headers: { "Content-Type": "image/png", "Cache-Control": cache },
  });

/**
 * GET /api/og?repos=…: the link-preview image for a view, taking the page's query as it is. Repos that
 * don't load are left out, and with none the generic card stands in.
 */
export async function GET(request: Request) {
  const view = parseView(new URL(request.url).search);
  const loaded = await Promise.all(view.repos.map(loadWithin));
  const complete = loaded.every((l) => l && !l.stale);
  try {
    return png(
      renderCard(
        viewChart(
          view,
          loaded.map((l) => l?.data ?? null),
        ),
        view.legend,
        lookOf(view),
      ),
      complete ? LONG : SHORT,
    );
  } catch (error) {
    console.error("kirby og:", error instanceof Error ? error.message : error);
    return png(renderCard(null), SHORT);
  }
}

export const HEAD = GET;
