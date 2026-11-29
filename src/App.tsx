import {
  Check,
  Download,
  Info,
  KeyRound,
  Link2,
  Moon,
  Sun,
  TrendingUp,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RepoChips } from "./components/RepoChips";
import { RepoSearch } from "./components/RepoSearch";
import { StarChart, type ChartSeries } from "./components/StarChart";
import { StatsTable, type StatsRow } from "./components/StatsTable";
import { describeRateLimit, TokenDialog } from "./components/TokenDialog";
import { Button, cx, IconButton, Logo, Menu, Segmented } from "./components/ui";
import { downloadCsv, downloadJson, downloadPng, fileStem } from "./lib/export";
import { formatDay, formatTime } from "./lib/format";
import { dayOf, type RateLimit, type RepoData } from "./lib/github";
import { forecast, lastDay, statsFor, type Interval } from "./lib/history";
import { getToken, setToken } from "./lib/storage";
import {
  formatView,
  MAX_REPOS,
  parseView,
  PRESET_DAYS,
  type Preset,
  type Range,
  type View,
} from "./lib/view";
import { seriesColor, useRepos, type RepoEntry } from "./state/useRepos";
import { useTheme } from "./state/useTheme";

const FORECAST_LOOKBACK = 90;
const FORECAST_AHEAD = 90;

const EXAMPLES: Array<{ label: string; repos: string[] }> = [
  { label: "colinhacks/zod", repos: ["colinhacks/zod"] },
  { label: "vercel/next.js", repos: ["vercel/next.js"] },
  { label: "react/react", repos: ["react/react"] },
  { label: "Deno vs. Bun", repos: ["denoland/deno", "oven-sh/bun"] },
];

const PRESET_OPTIONS: Array<{ value: Preset; label: string }> = [
  { value: "1m", label: "1M" },
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "1y", label: "1Y" },
  { value: "all", label: "All" },
];

const PRESET_NAMES: Record<Exclude<Preset, "all">, string> = {
  "1m": "30 days",
  "3m": "3 months",
  "6m": "6 months",
  "1y": "year",
};

type Ready = Extract<RepoEntry, { status: "ready" }>;

const autoInterval = (span: number): Interval =>
  span <= 120 ? "day" : span <= 1100 ? "week" : "month";

/** The x range the view covers, in UTC days (by date) or days since each first star (by age). */
const windowFor = (
  range: Range,
  align: View["align"],
  extent: [number, number],
): [number, number] => {
  if ("preset" in range) {
    if (range.preset === "all") {
      return extent;
    }
    const days = PRESET_DAYS[range.preset];
    return align === "date" ? [extent[1] - days + 1, extent[1]] : [0, days - 1];
  }
  const from = Math.max(range.from, extent[0]);
  const to = Math.min(range.to, extent[1] + FORECAST_AHEAD);
  return to > from ? [from, to] : extent;
};

const describeWindow = (
  range: Range,
  align: View["align"],
  [from, to]: [number, number],
  count: number,
) => {
  if (align === "age") {
    const each = count > 1 ? "each repo's" : "the";
    if ("preset" in range) {
      return range.preset === "all"
        ? `Since ${each} first star`
        : `First ${PRESET_NAMES[range.preset]} after ${each} first star`;
    }
    return `Days ${from}–${to} after ${each} first star`;
  }
  if ("preset" in range && range.preset !== "all") {
    return `Last ${PRESET_NAMES[range.preset]}`;
  }
  return `${formatDay(from)} – ${formatDay(to)}`;
};

function Header({
  rateLimit,
  hasToken,
  onToken,
  onHome,
}: {
  rateLimit: RateLimit | null;
  hasToken: boolean;
  onToken: () => void;
  onHome: () => void;
}) {
  const [theme, toggleTheme] = useTheme();
  const low = rateLimit && rateLimit.remaining < rateLimit.limit;
  return (
    <header className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <a
        href="/"
        onClick={(event) => {
          event.preventDefault();
          onHome();
        }}
        className="flex items-center gap-2 rounded-lg text-[15px] font-semibold tracking-[-0.01em]"
      >
        <span className="flex size-7 -translate-y-[0.5px] items-center justify-center rounded-lg bg-[#18181b] text-star dark:ring-1 dark:ring-white/15">
          <Logo className="size-4" />
        </span>
        Kirby
      </a>
      <div className="flex items-center gap-1">
        {low && (
          <button
            type="button"
            onClick={onToken}
            title={describeRateLimit(rateLimit)}
            className="tabular mr-1 hidden h-8 cursor-pointer items-center rounded-lg px-2.5 text-xs text-ink-3 hover:bg-raised hover:text-ink sm:inline-flex"
          >
            {rateLimit.remaining}/{rateLimit.limit} requests
          </button>
        )}
        <Button variant="ghost" onClick={onToken} className="px-2.5">
          <KeyRound aria-hidden="true" />
          <span className="hidden sm:inline">{hasToken ? "Token added" : "Add token"}</span>
        </Button>
        <IconButton
          className="-ml-1"
          label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </IconButton>
      </div>
    </header>
  );
}

function Hero({
  onAdd,
  token,
  onExample,
}: {
  onAdd: (name: string) => void;
  token: string | null;
  onExample: (repos: string[]) => void;
}) {
  return (
    <section className="relative isolate mx-auto flex max-w-2xl flex-col items-center px-4 pt-[12vh] pb-24 text-center sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-56px] left-1/2 -z-10 h-[560px] w-[min(1100px,100vw)] -translate-x-1/2 [background-image:radial-gradient(var(--line-strong)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_50%_60%_at_50%_35%,black,transparent)]"
      />
      <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[56px]">
        Star history for any GitHub repo
      </h1>
      <p className="mt-5 max-w-md text-[15px] leading-relaxed text-balance text-ink-2">
        Daily stars since the first one, for up to eight repos side by side.
      </p>
      <div className="mt-9 w-full">
        <RepoSearch
          onAdd={onAdd}
          token={token}
          size="lg"
          autoFocus
          placeholder="Search repos or paste a GitHub URL"
        />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <span className="mr-1 text-[13px] text-ink-3">Try</span>
        {EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            onClick={() => onExample(example.repos)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface pr-3 pl-1.5 text-[13px] text-ink-2 shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-colors hover:text-ink"
          >
            <span className="flex -space-x-1.5">
              {example.repos.map((repo) => (
                <img
                  key={repo}
                  src={`https://github.com/${repo.split("/")[0]}.png?size=40`}
                  alt=""
                  className="size-5 rounded-full bg-raised ring-2 ring-surface"
                />
              ))}
            </span>
            {example.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={cx(
        "rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.03)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function App() {
  const initial = useMemo(() => parseView(window.location.search, window.location.hash), []);
  const [view, setView] = useState<View>(initial);
  const [token, setTokenState] = useState(getToken);
  const [rateLimit, setRateLimit] = useState<RateLimit | null>(null);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const [now] = useState(() => dayOf(Date.now()));

  const { entries, add, remove, retry, clear } = useRepos(initial.repos, {
    token,
    onRateLimit: setRateLimit,
  });

  const patch = useCallback((next: Partial<View>) => setView((v) => ({ ...v, ...next })), []);

  useEffect(() => {
    const search = formatView({ ...view, repos: entries.map((e) => e.name) });
    const url = `${window.location.pathname}${search}`;
    if (url !== `${window.location.pathname}${window.location.search}` || window.location.hash) {
      window.history.replaceState(null, "", url);
    }
  }, [view, entries]);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleAdd = (name: string) => {
    if (entries.some((e) => e.key === name.toLowerCase())) {
      setNotice(`${name} is already on the chart.`);
    } else if (entries.length >= MAX_REPOS) {
      setNotice(`The chart holds ${MAX_REPOS} repos. Remove one to add another.`);
    } else {
      add(name);
    }
  };

  const ready = useMemo(() => entries.filter((e): e is Ready => e.status === "ready"), [entries]);
  const today = ready.length ? Math.max(...ready.map((e) => lastDay(e.data.history))) : now;

  const extent = useMemo((): [number, number] => {
    if (ready.length === 0) {
      return [today - 30, today];
    }
    if (view.align === "age") {
      return [0, Math.max(1, ...ready.map((e) => lastDay(e.data.history) - e.data.history.start))];
    }
    return [Math.min(...ready.map((e) => e.data.history.start)), today];
  }, [ready, view.align, today]);

  const [from, to] = windowFor(view.range, view.align, extent);
  const zoomed = !("preset" in view.range && view.range.preset === "all");
  const interval = view.interval === "auto" ? autoInterval(to - from) : view.interval;
  const showForecast = view.forecast && view.metric === "total";

  const series: ChartSeries[] = useMemo(
    () =>
      ready.map((e) => ({
        id: e.key,
        label: e.name,
        color: seriesColor(e.slot),
        history: e.data.history,
        forecast: view.forecast
          ? forecast(e.data.history, FORECAST_LOOKBACK, FORECAST_AHEAD)
          : null,
      })),
    [ready, view.forecast],
  );

  const chartDomain = useMemo((): [number, number] => {
    // Presets that reach today stretch to show the forecast. A dragged range stays as dragged.
    if (!showForecast || !("preset" in view.range) || to < extent[1]) {
      return [from, to];
    }
    if (view.align === "date") {
      return [from, Math.max(to, today + FORECAST_AHEAD)];
    }
    const ends = ready.map((e) => lastDay(e.data.history) - e.data.history.start + FORECAST_AHEAD);
    return [from, Math.max(to, ...ends)];
  }, [showForecast, view.range, from, to, extent, view.align, today, ready]);

  const rows: StatsRow[] = series.map((s) => {
    const offset = view.align === "age" ? s.history.start : 0;
    return {
      key: s.id,
      name: s.label,
      color: s.color,
      stats: statsFor(
        s.history,
        from + offset,
        Math.min(to, view.align === "age" ? to : today) + offset,
      ),
      forecast: s.forecast,
    };
  });

  const caption = describeWindow(
    view.range,
    view.align,
    [from, Math.min(to, view.align === "date" ? today : to)],
    ready.length,
  );
  const rateLimited = entries.find((e) => e.status === "error" && e.error.kind === "rate_limited");
  const badToken = entries.some((e) => e.status === "error" && e.error.kind === "bad_token");
  const loading = entries.some((e) => e.status === "loading");
  const chartHeight = typeof window !== "undefined" && window.innerWidth < 640 ? 300 : 420;

  const onZoom = useCallback(
    (a: number, b: number) => patch({ range: { from: a, to: b } }),
    [patch],
  );
  const onReset = useCallback(() => patch({ range: { preset: "all" } }), [patch]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const exportData: RepoData[] = ready.map((e) => e.data);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        rateLimit={rateLimit}
        hasToken={token !== null}
        onToken={() => setTokenOpen(true)}
        onHome={() => {
          clear();
          setView((v) => ({ ...v, range: { preset: "all" } }));
        }}
      />

      <main className="flex-1">
        {entries.length === 0 ? (
          <Hero
            onAdd={handleAdd}
            token={token}
            onExample={(repos) => repos.forEach((repo) => add(repo))}
          />
        ) : (
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-16 sm:px-6">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                <div className="w-full sm:max-w-sm">
                  <RepoSearch
                    onAdd={handleAdd}
                    token={token}
                    disabled={entries.length >= MAX_REPOS}
                  />
                </div>
                {notice && (
                  <p className="text-[13px] text-ink-3" role="status">
                    {notice}
                  </p>
                )}
              </div>
              <RepoChips entries={entries} onRemove={remove} onRetry={retry} />
            </div>

            {(rateLimited || badToken) && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-xl border border-[color-mix(in_oklab,var(--series-4)_40%,transparent)] bg-[color-mix(in_oklab,var(--series-4)_8%,var(--surface))] px-4 py-3 text-[13px] sm:flex-row sm:items-center"
              >
                <TriangleAlert
                  className="size-4 shrink-0 text-[var(--series-4)]"
                  aria-hidden="true"
                />
                <p className="flex-1 text-ink-2">
                  {badToken
                    ? "GitHub rejected the saved token."
                    : rateLimited?.status === "error" &&
                      `${rateLimited.error.message}${
                        rateLimited.error.resetAt
                          ? ` It resets at ${formatTime(rateLimited.error.resetAt)}.`
                          : ""
                      } A token raises the limit to 5,000 requests an hour.`}
                </p>
                <Button onClick={() => setTokenOpen(true)}>
                  {badToken ? "Replace token" : "Add token"}
                </Button>
              </div>
            )}

            {(ready.length > 0 || loading) && (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Segmented
                    label="Time range"
                    value={"preset" in view.range ? view.range.preset : null}
                    options={PRESET_OPTIONS}
                    onChange={(preset) => patch({ range: { preset } })}
                  />
                  {!("preset" in view.range) && (
                    <span className="flex h-8 items-center gap-1 rounded-lg bg-raised pr-1 pl-2.5 text-[13px] font-medium text-ink">
                      Zoomed
                      <button
                        type="button"
                        aria-label="Reset zoom"
                        title="Reset zoom"
                        onClick={onReset}
                        className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-surface hover:text-ink"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  <Segmented
                    label="Timeline"
                    value={view.align}
                    options={[
                      { value: "date", label: "Calendar", title: "Plot stars against the date" },
                      {
                        value: "age",
                        label: "Since first star",
                        title: "Line every repo up at its first star",
                      },
                    ]}
                    onChange={(align) =>
                      patch({
                        align,
                        range: "preset" in view.range ? view.range : { preset: "all" },
                      })
                    }
                  />
                  <div className="flex flex-1 gap-2 sm:justify-end">
                    <Button
                      aria-pressed={view.forecast}
                      title={`Project the next ${FORECAST_AHEAD} days from the last ${FORECAST_LOOKBACK} days' trend`}
                      onClick={() => patch({ forecast: !view.forecast })}
                      className={cx(view.forecast && "border-line-strong bg-raised text-ink")}
                    >
                      <TrendingUp aria-hidden="true" />
                      Forecast
                    </Button>
                    <Button onClick={copyLink}>
                      {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
                      {copied ? "Copied" : "Copy link"}
                    </Button>
                    <Menu
                      items={[
                        {
                          label: "Chart image",
                          hint: "PNG",
                          onSelect: () =>
                            svgRef.current &&
                            downloadPng(
                              svgRef.current,
                              series.map((s) => ({ label: s.label, color: s.color })),
                              `${fileStem(exportData)}.png`,
                            ),
                        },
                        {
                          label: "Daily stars",
                          hint: "CSV",
                          onSelect: () => downloadCsv(exportData),
                        },
                        {
                          label: "Daily stars",
                          hint: "JSON",
                          onSelect: () => downloadJson(exportData),
                        },
                      ]}
                      trigger={(props) => (
                        <Button {...props} disabled={ready.length === 0}>
                          <Download aria-hidden="true" />
                          Export
                        </Button>
                      )}
                    />
                  </div>
                </div>

                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                        {view.metric === "total" ? "Total stars" : `New stars per ${interval}`}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-ink-3">{caption}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Segmented
                        label="Metric"
                        value={view.metric}
                        options={[
                          { value: "total", label: "Total" },
                          { value: "new", label: "New" },
                        ]}
                        onChange={(metric) => patch({ metric })}
                      />
                      {view.metric === "total" ? (
                        <Segmented
                          label="Scale"
                          value={view.scale}
                          options={[
                            { value: "linear", label: "Linear" },
                            { value: "log", label: "Log" },
                          ]}
                          onChange={(scale) => patch({ scale })}
                        />
                      ) : (
                        <Segmented
                          label="Interval"
                          value={interval}
                          options={[
                            { value: "day", label: "Day" },
                            { value: "week", label: "Week" },
                            { value: "month", label: "Month" },
                          ]}
                          onChange={(next) => patch({ interval: next })}
                        />
                      )}
                    </div>
                  </div>
                  <div
                    className={cx(
                      "px-3 pt-3 pb-1 transition-opacity",
                      loading && ready.length > 0 && "opacity-70",
                    )}
                  >
                    {ready.length > 0 ? (
                      <StarChart
                        series={series}
                        metric={view.metric}
                        scale={view.scale}
                        align={view.align}
                        interval={interval}
                        domain={chartDomain}
                        zoomed={zoomed}
                        height={chartHeight}
                        onZoom={onZoom}
                        onReset={onReset}
                        svgRef={svgRef}
                      />
                    ) : (
                      <div
                        className="flex items-center justify-center text-[13px] text-ink-3"
                        style={{ height: chartHeight }}
                      >
                        Loading star history…
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3 text-xs text-ink-3">
                    <p className="flex items-center gap-1.5">
                      <Info className="size-3.5 shrink-0 -translate-y-[0.5px]" aria-hidden="true" />
                      Counts include current stargazers only. GitHub's history leaves out removed
                      stars.
                    </p>
                    <p className="hidden shrink-0 md:block">Drag to zoom. Double-click to reset.</p>
                  </div>
                </Card>

                {rows.length > 0 && (
                  <Card>
                    <div className="px-5 pt-4 pb-2">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Stats</h2>
                      <p className="mt-0.5 text-[13px] text-ink-3">{caption}</p>
                    </div>
                    <StatsTable
                      rows={rows}
                      showForecast={view.forecast}
                      forecastDays={FORECAST_AHEAD}
                    />
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap justify-between gap-2 px-4 py-6 text-xs text-ink-3 sm:px-6">
        <p>
          Data from GitHub's{" "}
          <a
            className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            href="https://docs.github.com/rest/activity/starring#get-repository-star-history"
          >
            star history API
          </a>
          .
        </p>
        <p>
          Based on{" "}
          <a
            className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            href="https://github.com/seladb/StarTrack-js"
          >
            StarTrack-js
          </a>{" "}
          by seladb.
        </p>
      </footer>

      <TokenDialog
        open={tokenOpen}
        token={token}
        onClose={() => setTokenOpen(false)}
        onSave={(next, nextRateLimit) => {
          setToken(next);
          setTokenState(next);
          setRateLimit(nextRateLimit);
          setTokenOpen(false);
          for (const entry of entries) {
            // A 404 without a token can be a private repo, so retry those too.
            if (entry.status === "error" && entry.error.kind !== "invalid") {
              retry(entry.key);
            }
          }
        }}
      />
    </div>
  );
}
