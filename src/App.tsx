import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Account,
  AddRepo,
  Footnote,
  Options,
  RepoList,
  Setting,
  TextAction,
} from "./components/Sidebar";
import { StarChart, type ChartSeries } from "./components/StarChart";
import { cx, DownloadIcon, LinkIcon, LogoMark } from "./components/ui";
import { downloadCsv, downloadPng, fileStem } from "./lib/export";
import { formatRange } from "./lib/format";
import { fetchSuggestedRepos, type RepoData } from "./lib/github";
import { lastDay } from "./lib/history";
import { getSession, getToken, signOut, subscribe } from "./lib/session";
import { formatView, MAX_REPOS, parseView, type View } from "./lib/view";
import { seriesColor, useRepos, type RepoEntry } from "./state/useRepos";

const EXAMPLES = ["colinhacks/zod", "vercel/next.js", "oven-sh/bun"];

type Ready = Extract<RepoEntry, { status: "ready" }>;

/** A signed-in visitor's pinned and most-starred repos: null while they load, [] when signed out. */
const useYourRepos = () => {
  const login = useSyncExternalStore(subscribe, getSession)?.login ?? null;
  const [loaded, setLoaded] = useState<{ login: string; repos: string[] } | null>(null);
  useEffect(() => {
    if (!login) {
      return;
    }
    const controller = new AbortController();
    getToken()
      .then((token) => (token ? fetchSuggestedRepos(token, { signal: controller.signal }) : []))
      .then(
        (repos) => setLoaded({ login, repos }),
        () => !controller.signal.aborted && setLoaded({ login, repos: [] }),
      );
    return () => controller.abort();
  }, [login]);
  if (!login) {
    return [];
  }
  return loaded?.login === login ? loaded.repos : null;
};

/** Sign-in, in the page's top right corner: the same place on the landing page and beside the chart. */
function TopBar() {
  return (
    <header className="flex h-16 items-center justify-end">
      <Account />
    </header>
  );
}

/** The page before anything is on the chart: one big field in the middle, like a search page. */
function Landing({ onAdd }: { onAdd: (names: string[]) => string | null }) {
  const yours = useYourRepos();
  const repos = yours === null ? null : yours.length > 0 ? yours : EXAMPLES;
  return (
    <div className="flex min-h-dvh flex-col px-4 text-[13px] leading-5 sm:px-8">
      <TopBar />
      <main className="flex flex-1 flex-col items-center justify-center pb-[12vh]">
        <h1 className="flex flex-col items-center gap-3">
          <span className="flex items-center gap-3 text-[44px] leading-none font-[640] tracking-[-0.03em]">
            <LogoMark className="size-11 shrink-0" />
            Kirby
          </span>
          <span className="text-[15px] text-ink-3">Track and compare GitHub stars over time</span>
        </h1>
        <div className="mt-9 w-full max-w-[560px]">
          <AddRepo onAdd={onAdd} large />
        </div>
        {/* Holds its line while a signed-in visitor's own repos load, so the page doesn't jump. */}
        <p className="mt-5 min-h-5 max-w-[560px] text-center text-ink-3">
          {repos && (
            <>
              {repos === yours ? "Your repos:" : "Try"}{" "}
              {repos.map((repo, i) => (
                <span key={repo}>
                  {i > 0 && (repos === EXAMPLES && i === repos.length - 1 ? " or " : ", ")}
                  <button
                    type="button"
                    onClick={() => onAdd([repo])}
                    className="cursor-pointer text-ink-2 decoration-ink-4 underline-offset-3 hover:text-ink hover:underline"
                  >
                    {repo}
                  </button>
                </span>
              ))}
            </>
          )}
        </p>
      </main>
      <footer className="pb-6">
        <Footnote className="text-center" />
      </footer>
    </div>
  );
}

interface ChartAction {
  icon: ReactNode;
  label: string;
  title: string;
  className?: string;
  onClick: () => void;
}

/**
 * Under the chart: the zoomed range and its reset, or how to zoom (a mouse drag, so not on a phone),
 * and the exports.
 */
function ChartBar({
  range,
  onReset,
  actions,
}: {
  range: string | null;
  onReset: () => void;
  actions: ChartAction[];
}) {
  return (
    <div className="mt-3 flex h-7 items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
        {range ? (
          <>
            <span>{range}</span>
            <TextAction onClick={onReset}>Reset zoom</TextAction>
          </>
        ) : (
          <span className="text-ink-3 max-lg:hidden">Drag across the chart to zoom in</span>
        )}
      </div>
      <div className="flex gap-4">
        {actions.map((action) => (
          <button
            key={action.title}
            type="button"
            title={action.title}
            onClick={action.onClick}
            className={cx(
              "flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-ink-2 hover:text-ink",
              action.className,
            )}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A short-lived label: `flash()` shows it for two seconds. */
const useFlash = () => {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = useCallback(() => {
    setOn(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 2000);
  }, []);
  return [on, flash] as const;
};

export function App() {
  const initial = useMemo(() => parseView(window.location.search), []);
  const [view, setView] = useState<View>(initial);
  const [copied, flashCopied] = useFlash();
  const [imageFailed, flashImageFailed] = useFlash();
  const svgRef = useRef<SVGSVGElement>(null);

  const { entries, add, remove, retry, clear } = useRepos(initial.repos, { getToken });

  useEffect(() => {
    const search = formatView({ ...view, repos: entries.map((e) => e.name) });
    const url = `${window.location.pathname}${search}`;
    if (url !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, "", url);
    }
  }, [view, entries]);

  // GitHub rejected the sign-in (revoked, or expired past refreshing): drop it and load anonymously.
  useEffect(() => {
    const rejected = entries.filter((e) => e.status === "error" && e.error.kind === "bad_token");
    if (rejected.length > 0) {
      signOut();
      rejected.forEach((e) => retry(e.key));
    }
  }, [entries, retry]);

  const handleAdd = (names: string[]) => {
    const fresh = names.filter(
      (name, i) =>
        !entries.some((e) => e.key === name.toLowerCase()) &&
        names.findIndex((other) => other.toLowerCase() === name.toLowerCase()) === i,
    );
    if (fresh.length === 0) {
      return names.length === 1
        ? `${names[0]} is already on the chart.`
        : "Those repos are already on the chart.";
    }
    if (entries.length + fresh.length > MAX_REPOS) {
      return `The chart holds ${MAX_REPOS} repos. Remove one to add another.`;
    }
    fresh.forEach((name) => add(name));
    return null;
  };

  const ready = useMemo(() => entries.filter((e): e is Ready => e.status === "ready"), [entries]);

  const extent = useMemo((): [number, number] => {
    if (view.align === "age") {
      return [0, Math.max(1, ...ready.map((e) => lastDay(e.data.history) - e.data.history.start))];
    }
    return [
      Math.min(...ready.map((e) => e.data.history.start)),
      Math.max(...ready.map((e) => lastDay(e.data.history))),
    ];
  }, [ready, view.align]);

  const domain = useMemo((): [number, number] => {
    if (!view.range) {
      return extent;
    }
    const from = Math.max(view.range.from, extent[0]);
    const to = Math.min(view.range.to, extent[1]);
    return to > from ? [from, to] : extent;
  }, [view.range, extent]);

  const series: ChartSeries[] = useMemo(
    () =>
      ready.map((e) => ({
        id: e.key,
        label: e.name,
        color: seriesColor(e.slot),
        history: e.data.history,
      })),
    [ready],
  );

  const onZoom = useCallback(
    (from: number, to: number) => setView((v) => ({ ...v, range: { from, to } })),
    [],
  );
  const onReset = useCallback(() => setView((v) => ({ ...v, range: null })), []);

  const loading = entries.some((e) => e.status === "loading");
  const data: RepoData[] = ready.map((e) => e.data);
  const zoomed = view.range !== null;

  const copyLink = () =>
    navigator.clipboard.writeText(window.location.href).then(flashCopied, () => {});

  const saveImage = () => {
    if (svgRef.current) {
      downloadPng(svgRef.current, `${fileStem(data)}.png`).catch(flashImageFailed);
    }
  };

  const settings = ready.length > 0 && (
    <dl className="mt-5 border-t border-fill-2 pt-4 lg:mt-7 lg:pt-5">
      <Setting label="Scale">
        <Options
          label="Scale"
          value={view.scale}
          options={[
            ["linear", "Linear"],
            ["log", "Log"],
          ]}
          onChange={(scale) => setView((v) => ({ ...v, scale }))}
        />
      </Setting>
      <Setting label="Timeline">
        <Options
          label="Timeline"
          value={view.align}
          options={[
            ["date", "By date"],
            ["age", "Since first star"],
          ]}
          onChange={(align) =>
            setView((v) => (v.align === align ? v : { ...v, align, range: null }))
          }
        />
      </Setting>
    </dl>
  );

  if (entries.length === 0) {
    return <Landing onAdd={handleAdd} />;
  }

  return (
    <>
      {/* A phone has its own sign-in in the sidebar's header. */}
      <div className="px-8 text-[13px] leading-5 max-lg:hidden">
        <TopBar />
      </div>
      <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-7 text-[13px] leading-5 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-x-16 lg:pt-0 lg:pr-10 lg:pb-11 lg:pl-12">
        {/* The column stretches to the chart's height, so its foot sits on the row under the chart. */}
        <aside className="flex flex-col lg:pb-1.5">
          <header className="flex h-7 items-center justify-between lg:mt-1.5 lg:h-5">
            <h1 className="flex items-center">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 text-base leading-5 font-[640] tracking-[-0.015em]"
              >
                <LogoMark className="size-5 shrink-0" />
                Kirby
              </a>
            </h1>
            <div className="lg:hidden">
              <Account compact />
            </div>
          </header>

          <div className="mt-4 lg:mt-6">
            <AddRepo onAdd={handleAdd} full={entries.length >= MAX_REPOS} />
          </div>

          <div className="mt-3 lg:mt-4">
            <RepoList entries={entries} onRemove={remove} onRetry={retry} onClear={clear} />
          </div>

          {settings}

          <div className="mt-auto hidden pt-6 lg:block">
            <Footnote />
          </div>
        </aside>

        <main className="mt-5 lg:mt-0">
          {ready.length > 0 ? (
            <div className={cx("transition-opacity", loading && "opacity-70")}>
              <StarChart
                series={series}
                scale={view.scale}
                align={view.align}
                domain={domain}
                zoomed={zoomed}
                onZoom={onZoom}
                onReset={onReset}
                svgRef={svgRef}
              />
              <ChartBar
                range={zoomed ? formatRange({ from: domain[0], to: domain[1] }, view.align) : null}
                onReset={onReset}
                actions={[
                  {
                    icon: <DownloadIcon className="size-3.5 translate-y-[0.7px]" />,
                    label: imageFailed ? "Couldn't save" : "PNG",
                    title: "Download the chart as an image",
                    className: cx(imageFailed && "text-danger"),
                    onClick: saveImage,
                  },
                  {
                    icon: <DownloadIcon className="size-3.5 translate-y-[0.7px]" />,
                    label: "CSV",
                    title: "Download each repo's daily star counts",
                    onClick: () => downloadCsv(data),
                  },
                  {
                    icon: <LinkIcon className="size-3.5 translate-y-[0.3px]" />,
                    label: copied ? "Copied" : "Copy link",
                    title: "Copy a link to this chart",
                    className: cx(copied && "text-ink"),
                    onClick: copyLink,
                  },
                ]}
              />
            </div>
          ) : (
            <p className="flex h-[300px] items-center justify-center text-ink-3 lg:h-[500px]">
              {loading ? "Loading star history…" : "None of these repos loaded."}
            </p>
          )}
          <Footnote className="mt-4 lg:hidden" />
        </main>
      </div>
    </>
  );
}
