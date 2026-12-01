import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { RepoLine } from "./components/RepoLine";
import { StarChart, type ChartSeries } from "./components/StarChart";
import { Button, cx, GitHubMark, Logo } from "./components/ui";
import { downloadCsv, downloadPng, fileStem } from "./lib/export";
import { formatTime } from "./lib/format";
import { type RepoData } from "./lib/github";
import { lastDay } from "./lib/history";
import { getSession, getToken, signIn, signOut, subscribe } from "./lib/session";
import { formatView, MAX_REPOS, parseView, type View } from "./lib/view";
import { seriesColor, useRepos, type RepoEntry } from "./state/useRepos";

const EXAMPLES = [["colinhacks/zod"], ["vercel/next.js"], ["denoland/deno", "oven-sh/bun"]];

type Ready = Extract<RepoEntry, { status: "ready" }>;

function Header() {
  const session = useSyncExternalStore(subscribe, getSession);
  return (
    <header className="flex h-16 items-center justify-between">
      <a href="/" className="flex items-center gap-2.5 text-[17px] font-semibold">
        <Logo className="size-7 -translate-y-px" />
        Kirby
      </a>
      {session ? (
        <div className="flex items-center gap-3 text-sm">
          <img src={`${session.avatarUrl}&s=48`} alt="" className="size-6 rounded-full bg-raised" />
          <span>{session.login}</span>
          <button
            type="button"
            onClick={signOut}
            className="cursor-pointer text-ink-2 hover:text-ink"
          >
            Sign out
          </button>
        </div>
      ) : (
        <Button onClick={signIn}>
          <GitHubMark className="size-4" />
          Sign in with GitHub
        </Button>
      )}
    </header>
  );
}

/** Two or three choices as words: the chosen one in ink and underlined, the others quiet. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-baseline gap-2">
      {options.map(([option, text], i) => (
        <span key={option} className="flex items-baseline gap-2">
          {i > 0 && <span className="text-ink-3">/</span>}
          <button
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cx(
              "cursor-pointer decoration-2 underline-offset-4",
              value === option ? "text-ink underline" : "text-ink-3 hover:text-ink",
            )}
          >
            {text}
          </button>
        </span>
      ))}
    </div>
  );
}

const action = "cursor-pointer text-ink-2 underline-offset-4 hover:text-ink hover:underline";

function RateLimitNotice({
  entry,
  signedIn,
}: {
  entry: Extract<RepoEntry, { status: "error" }>;
  signedIn: boolean;
}) {
  const reset = entry.error.resetAt ? ` until ${formatTime(entry.error.resetAt)}` : "";
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-line-strong px-4 py-3 text-sm"
    >
      <p className="flex-1">
        {signedIn
          ? `Your GitHub rate limit is used up${reset}.`
          : `GitHub's limit for visitors who aren't signed in is used up${reset}.`}
      </p>
      {!signedIn && (
        <Button onClick={signIn}>
          <GitHubMark className="size-4" />
          Sign in with GitHub
        </Button>
      )}
    </div>
  );
}

export function App() {
  const initial = useMemo(() => parseView(window.location.search), []);
  const [view, setView] = useState<View>(initial);
  const [copied, setCopied] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const session = useSyncExternalStore(subscribe, getSession);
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

  const rateLimited = entries.find(
    (e): e is Extract<RepoEntry, { status: "error" }> =>
      e.status === "error" && e.error.kind === "rate_limited",
  );
  const loading = entries.some((e) => e.status === "loading");
  const data: RepoData[] = ready.map((e) => e.data);

  const copyLink = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );

  const saveImage = () => {
    if (svgRef.current) {
      downloadPng(svgRef.current, `${fileStem(data)}.png`).catch(() => {
        setImageFailed(true);
        setTimeout(() => setImageFailed(false), 2000);
      });
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[880px] flex-col px-4 sm:px-6">
      <Header />
      <main className="flex flex-1 flex-col gap-6 pt-8 pb-16 sm:pt-12">
        <h1 className="sr-only">Kirby: daily GitHub star history</h1>
        <RepoLine
          entries={entries}
          onAdd={handleAdd}
          onRemove={remove}
          onRetry={retry}
          onClear={clear}
        />

        {entries.length === 0 ? (
          <p className="-mt-2 text-sm text-ink-2">
            Daily star counts for any public repo. Try{" "}
            {EXAMPLES.map((repos, i) => (
              <span key={repos.join()}>
                {i > 0 && (i === EXAMPLES.length - 1 ? " or " : ", ")}
                <button
                  type="button"
                  onClick={() => handleAdd(repos)}
                  className="cursor-pointer text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink"
                >
                  {repos.join(" vs. ")}
                </button>
              </span>
            ))}
            .
          </p>
        ) : (
          <>
            {rateLimited && <RateLimitNotice entry={rateLimited} signedIn={session !== null} />}

            {ready.length > 0 ? (
              <div className={cx("transition-opacity", loading && "opacity-70")}>
                <StarChart
                  series={series}
                  scale={view.scale}
                  align={view.align}
                  domain={domain}
                  zoomed={view.range !== null}
                  onZoom={onZoom}
                  onReset={onReset}
                  svgRef={svgRef}
                />
              </div>
            ) : (
              loading && (
                <div className="flex h-[420px] items-center justify-center text-sm text-ink-3">
                  Loading star history…
                </div>
              )
            )}

            {ready.length > 0 && (
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3 text-sm">
                <Choice
                  label="Scale"
                  value={view.scale}
                  options={[
                    ["linear", "Linear"],
                    ["log", "Log"],
                  ]}
                  onChange={(scale) => setView((v) => ({ ...v, scale }))}
                />
                <Choice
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
                {view.range ? (
                  <button type="button" onClick={onReset} className={action}>
                    Reset zoom
                  </button>
                ) : (
                  <p className="hidden text-ink-3 md:block">Drag across the chart to zoom</p>
                )}
                <div className="flex items-baseline gap-5 sm:ml-auto">
                  <button type="button" onClick={saveImage} className={action}>
                    {imageFailed ? "Couldn't save" : "Save image"}
                  </button>
                  <button type="button" onClick={() => downloadCsv(data)} className={action}>
                    CSV
                  </button>
                  <button type="button" onClick={copyLink} className={action}>
                    {copied ? "Copied" : "Copy link"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <footer className="border-t border-line py-6 text-[13px] leading-5 text-ink-3">
        <p>
          Daily counts from GitHub's star history API, which leaves out removed stars. Chart
          lettering in{" "}
          <a
            href="https://github.com/ipython/xkcd-font"
            className="underline underline-offset-2 hover:text-ink"
          >
            xkcd Script
          </a>{" "}
          (CC BY-NC 3.0).
        </p>
      </footer>
    </div>
  );
}
