import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Account,
  AddRepo,
  Options,
  RepoList,
  Setting,
  TextAction,
  ThemeToggle,
  VariadicCredit,
} from "./components/Sidebar";
import { ChartLegend } from "./components/ChartLegend";
import { ChartLoader } from "./components/ChartLoader";
import { IMAGE_SIZES, type LegendPlace } from "./components/ShareCard";
import { StarChart, type ChartSeries } from "./components/StarChart";
import { cx, DownloadIcon, LinkIcon, LogoMark, StarIcon } from "./components/ui";
import { downloadCsv, downloadImage, fileStem } from "./lib/export";
import { formatCompact, formatFull, formatRange } from "./lib/format";
import { fetchSuggestedRepos, type RepoData, type SuggestedRepo } from "./lib/github";
import { viewDomain, type ChartOptions } from "./lib/chart";
import { chartInk, PALETTES, seriesColor as colorIn } from "./lib/palette";
import { getTheme, setTheme, subscribeTheme } from "./lib/theme";
import { getSession, getToken, signOut, subscribe } from "./lib/session";
import { ASPECTS, formatView, MAX_REPOS, parseView, type Look, type View } from "./lib/view";
import { useRepos, type RepoEntry } from "./state/useRepos";

const EXAMPLES: Array<{ fullName: string; stars: number | null }> = [
  { fullName: "facebook/react", stars: null },
  { fullName: "vercel/next.js", stars: null },
  { fullName: "colinhacks/zod", stars: null },
];

type Ready = Extract<RepoEntry, { status: "ready" }>;

/** Where the repos' names go, as the settings offer it. */
const LEGENDS: Array<[LegendPlace, string]> = [
  ["bottom", "Below"],
  ["right", "Beside"],
  ["ends", "On lines"],
];

/** A signed-in visitor's pinned and most-starred repos: null while they load, [] when signed out. */
const useYourRepos = () => {
  const login = useSyncExternalStore(subscribe, getSession)?.login ?? null;
  const [loaded, setLoaded] = useState<{ login: string; repos: SuggestedRepo[] } | null>(null);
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

/** The theme switch and sign-in, in the page's top right corner, on the landing page and beside the chart. */
function TopBar({ className }: { className?: string }) {
  return (
    <header
      className={cx("absolute top-0 right-4 flex h-16 items-center gap-2 sm:right-8", className)}
    >
      <ThemeToggle />
      <Account />
    </header>
  );
}

/**
 * Variadic's credit, centered at the foot of the page. `className` moves it into the page's bottom
 * corner where the window is wide enough.
 */
function Credit({ className }: { className?: string }) {
  return (
    <footer className={cx("flex flex-col items-center gap-1.5 text-center", className)}>
      <VariadicCredit />
    </footer>
  );
}

/**
 * Repos to chart in one click, as chips: the owner's avatar, the name, and the stars when known.
 * github.com/<owner>.png is an org's or a user's avatar alike.
 */
function RepoChips({
  repos,
  onAdd,
}: {
  repos: Array<{ fullName: string; stars: number | null }>;
  onAdd: (names: string[]) => void;
}) {
  return (
    <>
      {repos.map((repo) => {
        const slash = repo.fullName.indexOf("/");
        return (
          <li key={repo.fullName}>
            <button
              type="button"
              onClick={() => onAdd([repo.fullName])}
              title={
                repo.stars === null
                  ? repo.fullName
                  : `${repo.fullName}, ${formatFull(repo.stars)} stars`
              }
              className="flex h-8 cursor-pointer items-center rounded-lg bg-fill px-2.5 hover:bg-fill-2 max-sm:h-10 max-sm:px-3"
            >
              <img
                src={`https://github.com/${repo.fullName.slice(0, slash)}.png?size=32`}
                alt=""
                className="mr-2 size-4 shrink-0 translate-y-[0.3px] rounded-[4px] bg-fill outline-1 -outline-offset-1 outline-fill-2"
              />
              <span className="text-ink-3">{repo.fullName.slice(0, slash + 1)}</span>
              {repo.fullName.slice(slash + 1)}
              {repo.stars !== null && (
                <span className="ml-2 flex items-center gap-0.5 text-ink-3">
                  <StarIcon className="size-3 translate-y-[0.8px]" />
                  <span className="tabular">{formatCompact(repo.stars)}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </>
  );
}

/**
 * A signed-in visitor's chips on the landing page: wrapped and centered, or on a phone one row across
 * the screen that scrolls sideways, so however many of their repos arrive, the row is as tall as the
 * loader before it. The outer chips' auto margins
 * centre a row that fits and leave one that doesn't scrolled to its start.
 */
const CHIP_ROW =
  "flex flex-wrap justify-center gap-2 max-sm:-mx-4 max-sm:-my-1 max-sm:flex-nowrap max-sm:justify-start max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] max-sm:*:shrink-0 max-sm:[&>:first-child]:ml-auto max-sm:[&>:last-child]:mr-auto";

/** The page before anything is on the chart: one big field in the middle, like a search page. */
function Landing({ onAdd }: { onAdd: (names: string[]) => string | null }) {
  const yours = useYourRepos();
  const repos = yours === null ? null : yours.length > 0 ? yours : EXAMPLES;
  const add = (names: string[]) => void onAdd(names);
  return (
    <div className="relative flex min-h-dvh flex-col px-4 pt-16 pb-6 text-[13px] leading-5 sm:px-8 sm:pb-14">
      <TopBar />
      <main className="flex flex-1 flex-col items-center pb-[8vh]">
        {/* Takes as much room as the list's box under the field, past that box's first row: the title
            sits where it would over a list of one row, and a longer list fills its box downward
            instead of pushing the title up when it arrives. */}
        <div className="flex-[1_1_0px]" />
        {/* The mark above the name, so the name sits on the page's centre line, 14px over its capitals
            (the name's line box starts 6.4px above them). The name's tracking trims after its last
            letter too, which leaves its ink 0.6px right of centre. */}
        <h1 className="flex flex-col items-center">
          <LogoMark className="size-12 shrink-0" />
          <span className="mt-[7.6px] -translate-x-[0.6px] font-wordmark text-[44px] leading-none font-semibold tracking-[-0.03em]">
            Warpstar
          </span>
          <span className="mt-3 text-[15px] text-ink-3">
            Track and compare GitHub stars over time
          </span>
        </h1>
        <div className="mt-9 w-full max-w-[560px]">
          <AddRepo onAdd={onAdd} large />
        </div>
        <div className="mt-5 w-full max-w-[560px] flex-[1_1_72px]">
          {repos === null ? (
            <>
              <p className="mb-2.5 text-center text-ink-3">Your repos</p>
              <ul aria-label="Loading your repos" aria-busy className={CHIP_ROW}>
                {[136, 112, 152].map((width) => (
                  <li
                    key={width}
                    style={{ width }}
                    className="h-8 rounded-lg bg-fill motion-safe:animate-pulse max-sm:h-10"
                  />
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="mb-2.5 text-center text-ink-3">
                {repos === yours ? "Your repos" : "Try one"}
              </p>
              <ul className={repos === yours ? CHIP_ROW : "flex flex-wrap justify-center gap-2"}>
                <RepoChips repos={repos} onAdd={add} />
                {repos === yours && repos.length > 1 && (
                  <li>
                    <button
                      type="button"
                      onClick={() => add(repos.slice(0, MAX_REPOS).map((r) => r.fullName))}
                      className="h-8 cursor-pointer px-1.5 whitespace-nowrap text-ink-2 hover:text-ink max-sm:h-10"
                    >
                      Compare them all
                    </button>
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
      </main>
      <Credit className="sm:absolute sm:right-8 sm:bottom-5 sm:left-8 sm:flex-row sm:justify-between sm:gap-1 sm:text-left" />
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

/** Under the chart's middle: the zoomed range and its reset, or how to zoom (a mouse drag, so not on a phone). */
function ZoomHint({ range, onReset }: { range: string | null; onReset: () => void }) {
  return (
    <div
      className={cx(
        "mt-3 flex h-7 items-center justify-center gap-2.5 whitespace-nowrap",
        !range && "max-lg:hidden",
      )}
    >
      {range ? (
        <>
          <span>{range}</span>
          <TextAction
            onClick={onReset}
            className="max-lg:flex max-lg:h-8 max-lg:items-center max-lg:rounded-lg max-lg:bg-fill max-lg:px-3 max-lg:text-ink"
          >
            Reset zoom
          </TextAction>
        </>
      ) : (
        <span className="text-ink-3">Drag across the chart to zoom in</span>
      )}
    </div>
  );
}

/** A phone's exports: three buttons as wide as each other, across the page under the chart. */
function PhoneExports({ actions, className }: { actions: ChartAction[]; className?: string }) {
  return (
    <div className={cx("grid grid-cols-3 gap-2", className)}>
      {actions.map((action) => (
        <button
          key={action.title}
          type="button"
          title={action.title}
          onClick={action.onClick}
          className={cx(
            "flex h-10 cursor-pointer items-center justify-center rounded-lg bg-fill whitespace-nowrap text-ink active:bg-fill-2",
            action.className,
          )}
        >
          {/* Lifted onto the button's centre, measured with the optical-spacing skill. */}
          <span className="flex -translate-y-[0.3px] items-center gap-1.5">
            {action.icon}
            {action.label}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The chart's exports, side by side at the foot of the sidebar. */
function Exports({ actions, className }: { actions: ChartAction[]; className?: string }) {
  return (
    <div className={cx("flex items-center gap-4", className)}>
      {actions.map((action) => (
        <button
          key={action.title}
          type="button"
          title={action.title}
          onClick={action.onClick}
          className={cx(
            "flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap text-ink-2 hover:text-ink",
            action.className,
          )}
        >
          {action.icon}
          {action.label}
        </button>
      ))}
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
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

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

  // The same domain the shared link's preview image draws (api/og.ts).
  const domain = useMemo(
    () =>
      viewDomain(
        ready.map((e) => e.data.history),
        view.align,
        view.range,
      ),
    [ready, view.align, view.range],
  );

  // The chart is drawn in the page's theme, each repo in its slot's color there, or in the night sky's.
  const palette = PALETTES[theme];
  const { stardust, sky, milestones } = view;
  const look: Look = useMemo(() => ({ stardust, sky, milestones }), [stardust, sky, milestones]);
  const series: ChartSeries[] = useMemo(
    () =>
      ready.map((e) => ({
        id: e.key,
        label: e.name,
        color: colorIn(palette, sky, e.slot),
        history: e.data.history,
      })),
    [ready, palette, sky],
  );

  const onZoom = useCallback(
    (from: number, to: number) => setView((v) => ({ ...v, range: { from, to } })),
    [],
  );
  const onReset = useCallback(() => setView((v) => ({ ...v, range: null })), []);

  const loading = entries.some((e) => e.status === "loading");
  const charted = ready.length > 0;
  const data: RepoData[] = ready.map((e) => e.data);
  const zoomed = view.range !== null;

  const copyLink = () =>
    navigator.clipboard.writeText(window.location.href).then(flashCopied, () => {});

  // The image is drawn as the page draws its chart.
  const imageChart: ChartOptions = {
    series: ready.map((e) => ({
      id: e.key,
      label: e.data.meta.fullName,
      color: colorIn(palette, sky, e.slot),
      history: e.data.history,
    })),
    align: view.align,
    domain,
    zoomed,
  };
  const saveImage = () =>
    downloadImage(
      imageChart,
      `${fileStem(data)}.png`,
      IMAGE_SIZES[view.aspect],
      view.legend,
      look,
      palette,
    ).catch(flashImageFailed);

  const timelineOptions = (
    <Options
      label="Timeline"
      value={view.align}
      options={[
        ["date", "By date"],
        ["age", "Since first star"],
      ]}
      onChange={(align) => setView((v) => (v.align === align ? v : { ...v, align, range: null }))}
    />
  );
  const legendOptions = (
    <Options
      label="Names"
      value={view.legend}
      options={LEGENDS}
      onChange={(legend) => setView((v) => ({ ...v, legend }))}
    />
  );
  const aspectOptions = (
    <Options
      label="Aspect"
      value={view.aspect}
      options={ASPECTS.map((aspect) => [aspect, aspect])}
      onChange={(aspect) => setView((v) => ({ ...v, aspect }))}
    />
  );
  // On a phone, where no label stands beside them, the choices name what they choose.
  // A phone switches the theme from its header instead.
  const themeOptions = (
    <Options
      label="Theme"
      value={theme}
      options={[
        ["light", "Light"],
        ["dark", "Dark"],
      ]}
      onChange={setTheme}
    />
  );
  const stardustOptions = (phone: boolean) => (
    <Options
      label="Stardust"
      value={view.stardust ? "on" : "off"}
      options={[
        ["off", phone ? "No stardust" : "Off"],
        ["on", phone ? "Stardust" : "On"],
      ]}
      onChange={(value) => setView((v) => ({ ...v, stardust: value === "on" }))}
    />
  );
  const skyOptions = (phone: boolean) => (
    <Options
      label="Sky"
      value={view.sky}
      options={[
        ["page", phone ? "No sky" : "Plain"],
        ["night", phone ? "Night sky" : "Night"],
      ]}
      onChange={(sky) => setView((v) => ({ ...v, sky }))}
    />
  );
  const milestoneOptions = (phone: boolean) => (
    <Options
      label="Milestones"
      value={view.milestones ? "on" : "off"}
      options={[
        ["off", phone ? "No milestones" : "Off"],
        ["on", phone ? "Milestones" : "On"],
      ]}
      onChange={(value) => setView((v) => ({ ...v, milestones: value === "on" }))}
    />
  );
  const settings = charted && (
    <dl className="mt-7 border-t border-fill-2 pt-5 max-lg:hidden">
      <Setting label="Timeline">{timelineOptions}</Setting>
      <Setting label="Names">{legendOptions}</Setting>
      <Setting label="Aspect">{aspectOptions}</Setting>
      <Setting label="Theme">{themeOptions}</Setting>
      <Setting label="Stardust">{stardustOptions(false)}</Setting>
      <Setting label="Sky">{skyOptions(false)}</Setting>
      <Setting label="Milestones">{milestoneOptions(false)}</Setting>
    </dl>
  );

  if (entries.length === 0) {
    return <Landing onAdd={handleAdd} />;
  }

  const legendItems = entries
    .filter((e) => e.status !== "error")
    .map((e) => ({ key: e.key, name: e.name, color: colorIn(palette, sky, e.slot) }));
  const skyInk = chartInk(palette, sky);

  const actions: ChartAction[] = [
    {
      icon: <DownloadIcon className="size-3.5 translate-y-[0.7px]" />,
      label: imageFailed ? "Couldn't save" : "PNG",
      title: `Download the chart as a ${IMAGE_SIZES[view.aspect].width} × ${IMAGE_SIZES[view.aspect].height} image`,
      className: cx(imageFailed && "text-danger"),
      onClick: () => void saveImage(),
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
  ];

  // Three columns, the sidebar and a third as wide, so the chart sits in the page's middle. The whole
  // block sits in the middle of the window too. A phone stacks them.
  return (
    // The repos' colors in the sidebar follow the chart's into the night sky (`data-sky` in index.css).
    <div
      data-sky={view.sky}
      className="relative flex min-h-dvh flex-col text-[13px] leading-5 lg:pt-16 lg:pb-14"
    >
      {/* A phone has its own sign-in in the sidebar's header. */}
      <TopBar className="max-lg:hidden" />
      <div className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-3 pb-6 max-lg:max-w-[680px] lg:grid lg:grid-cols-[248px_minmax(0,1fr)_248px] lg:content-center lg:gap-x-12 lg:px-8 lg:py-0">
        <aside>
          <header className="flex h-10 items-center justify-between lg:h-5">
            <h1 className="flex items-center">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 font-wordmark text-base leading-5 font-semibold tracking-[-0.015em]"
              >
                <LogoMark className="size-5 shrink-0 -translate-y-[0.7px]" />
                Warpstar
              </a>
            </h1>
            <div className="flex items-center gap-1 lg:hidden">
              <ThemeToggle />
              <Account compact />
            </div>
          </header>

          <div className="mt-3 lg:mt-6">
            <AddRepo onAdd={handleAdd} full={entries.length >= MAX_REPOS} />
          </div>

          <div className="mt-3 lg:mt-4">
            <RepoList entries={entries} onRemove={remove} onRetry={retry} onClear={clear} />
          </div>

          {settings}
          {charted && (
            <Exports actions={actions} className="mt-5 border-t border-fill-2 pt-4 max-lg:hidden" />
          )}
        </aside>

        {/* The loader, the chart and the controls under it keep one size from the first paint, so
            nothing moves when the repos arrive: the box is the chart's, and the controls are laid out
            but hidden until there's a chart to work. Where the page has room, the box is the
            downloaded image's frame, with the repos' names inside it; a phone's is about square, with
            the names under it. */}
        <main
          className={cx(
            "chart-area mt-4 transition-opacity lg:mt-0",
            charted && loading && "opacity-70",
          )}
        >
          <div
            className="chart-frame"
            style={
              {
                "--aspect": IMAGE_SIZES[view.aspect].width / IMAGE_SIZES[view.aspect].height,
              } as CSSProperties
            }
          >
            <div>
              {charted ? (
                <StarChart
                  series={series}
                  align={view.align}
                  domain={domain}
                  zoomed={zoomed}
                  legend={view.legend}
                  aspect={view.aspect}
                  look={look}
                  palette={palette}
                  onZoom={onZoom}
                  onReset={onReset}
                />
              ) : loading ? (
                <ChartLoader />
              ) : (
                <p className="flex h-full items-center justify-center text-ink-3">
                  None of these repos loaded.
                </p>
              )}
            </div>
          </div>
          <div className={cx(!charted && "invisible")} inert={!charted}>
            {view.legend !== "ends" && (
              <ChartLegend
                items={legendItems}
                ground={skyInk.ground}
                night={skyInk.night?.mid ?? null}
                className="chart-phone-only mt-2"
              />
            )}
            <ZoomHint
              range={zoomed ? formatRange({ from: domain[0], to: domain[1] }, view.align) : null}
              onReset={onReset}
            />
            <div className="mt-3 grid grid-cols-[auto_1fr] gap-2 lg:hidden">
              <div className="col-span-2 grid">{timelineOptions}</div>
              <div className="col-span-2 grid">{legendOptions}</div>
              <div className="col-span-2 grid">{aspectOptions}</div>
              {stardustOptions(true)}
              {skyOptions(true)}
              <div className="col-span-2 grid">{milestoneOptions(true)}</div>
            </div>
            <PhoneExports actions={actions} className="mt-4 lg:hidden" />
          </div>
        </main>
      </div>
      <Credit className="px-4 pb-6 lg:absolute lg:right-8 lg:bottom-5 lg:left-8 lg:flex-row lg:justify-between lg:gap-1 lg:p-0 lg:text-left" />
    </div>
  );
}
