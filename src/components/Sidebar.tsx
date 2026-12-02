import { useState, useSyncExternalStore, type ReactNode } from "react";
import { formatFull, formatTime } from "../lib/format";
import { parseRepoInput } from "../lib/github";
import { getSession, signIn, signOut, subscribe } from "../lib/session";
import { MAX_REPOS } from "../lib/view";
import { seriesColor, type RepoEntry } from "../state/useRepos";
import { CrossIcon, cx, GitHubMark, PlusIcon } from "./ui";

// The sidebar's pieces, top to bottom: the add field, the repos as the chart's legend (or examples
// to try), the settings, and the account. Every row is 28px on a 13px/20px line. Marks beside a
// name (the key, ×, +) sit on its lowercase letters, about 1px under the row's centre.

const quiet = "cursor-pointer text-ink-2 hover:text-ink";

export function AddRepo({
  onAdd,
  full,
  autoFocus,
}: {
  /** Adds repos, or says why it couldn't. */
  onAdd: (names: string[]) => string | null;
  full: boolean;
  autoFocus: boolean;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const parts = value.split(/[\s,]+/).filter(Boolean);
    if (parts.length === 0) {
      return;
    }
    const bad = parts.find((part) => !parseRepoInput(part));
    if (bad) {
      setError(`“${bad}” isn't owner/repo or a GitHub link.`);
      return;
    }
    const problem = onAdd(parts.map((part) => parseRepoInput(part) as string));
    setError(problem);
    if (!problem) {
      setValue("");
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {/* 1px of padding under the text: Instrument Sans seats its capitals 0.3px low when centred. */}
      <input
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        disabled={full}
        placeholder={full ? `The chart holds ${MAX_REPOS} repos` : "Add owner/repo or a link"}
        aria-label="Add repos: owner/repo or a GitHub link"
        aria-invalid={error !== null}
        aria-describedby={error ? "add-error" : undefined}
        autoFocus={autoFocus}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        className={cx(
          "block h-[33px] w-full rounded-md bg-fill px-2.5 pb-px outline-none placeholder:text-ink-3 disabled:opacity-60 max-lg:h-[37px] pointer-coarse:text-base",
          error
            ? "shadow-[inset_0_0_0_1px_var(--danger)]"
            : "focus:shadow-[inset_0_0_0_1px_var(--ink-4)]",
        )}
      />
      {error && (
        <p id="add-error" role="alert" className="mt-1.5 text-xs leading-4 text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

/** The 14×3 key beside each repo: its colour, filling as it loads, hollow if it failed. */
function Swatch({ entry }: { entry: RepoEntry }) {
  const color = seriesColor(entry.slot);
  const style =
    entry.status === "ready"
      ? { background: color }
      : entry.status === "loading"
        ? {
            background: `linear-gradient(90deg, ${color} ${(entry.progress ?? 0) * 100}%, var(--ink-4) 0)`,
          }
        : { boxShadow: "inset 0 0 0 1px var(--ink-4)" };
  return <span className="h-[3px] w-3.5 translate-y-[1.1px] rounded-sm" style={style} />;
}

function Problem({
  entry,
  onRetry,
}: {
  entry: Extract<RepoEntry, { status: "error" }>;
  onRetry: () => void;
}) {
  const signedIn = useSyncExternalStore(subscribe, getSession) !== null;
  const { kind, resetAt } = entry.error;
  const action = (label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer text-ink-2 underline decoration-ink-4 underline-offset-3 hover:text-ink"
    >
      {label}
    </button>
  );
  if (kind === "not_found") {
    return <>Not found</>;
  }
  if (kind === "invalid") {
    return <>Not a repo</>;
  }
  if (kind === "rate_limited") {
    return (
      <>
        Rate limited{resetAt ? ` until ${formatTime(resetAt)}` : ""}.{" "}
        {signedIn ? action("Retry", onRetry) : action("Sign in", signIn)}
      </>
    );
  }
  return (
    <>
      {kind === "bad_token" ? "Sign-in expired." : "Didn't load."} {action("Retry", onRetry)}
    </>
  );
}

/** The repos on the chart, as its legend: key, name, today's total, remove. */
export function RepoList({
  entries,
  onRemove,
  onRetry,
  onClear,
}: {
  entries: RepoEntry[];
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
  onClear: () => void;
}) {
  return (
    <div>
      <ul aria-label="Repos on the chart">
        {entries.map((entry) => {
          const [owner, name] = entry.name.split("/");
          return (
            <li
              key={entry.key}
              title={entry.status === "error" ? entry.error.message : undefined}
              className={cx(
                "grid grid-cols-[14px_minmax(0,1fr)_auto_14px] items-center gap-x-2.5",
                entry.status === "error" ? "grid-rows-[28px_auto] pb-1.5" : "h-7",
              )}
            >
              <Swatch entry={entry} />
              <a
                href={`https://github.com/${entry.name}`}
                target="_blank"
                rel="noreferrer"
                className={cx(
                  "truncate decoration-ink-4 underline-offset-3 hover:underline",
                  entry.status === "ready" ? "text-ink" : "text-ink-3",
                )}
              >
                <span className="text-ink-3">{owner}/</span>
                {name}
              </a>
              <span
                className={cx(
                  "tabular text-right",
                  entry.status === "ready" ? "text-ink-2" : "text-ink-3",
                )}
              >
                {entry.status === "ready"
                  ? formatFull(entry.data.meta.stars)
                  : entry.status === "loading" && entry.progress !== null
                    ? `${Math.round(entry.progress * 100)}%`
                    : ""}
              </span>
              <button
                type="button"
                aria-label={`Remove ${entry.name}`}
                title="Remove"
                onClick={() => onRemove(entry.key)}
                className="flex h-5 w-3.5 cursor-pointer items-center justify-center text-ink-4 hover:text-ink"
              >
                <CrossIcon className="translate-y-[1.7px]" />
              </button>
              {entry.status === "error" && (
                <p className="col-span-2 col-start-2 row-start-2 -mt-1 text-xs leading-4 text-danger">
                  <Problem entry={entry} onRetry={() => onRetry(entry.key)} />
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {entries.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="ml-6 block h-7 cursor-pointer text-ink-3 hover:text-ink"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

/** Examples to start from, in place of the legend while the chart is empty. */
export function TryList({
  examples,
  onPick,
}: {
  examples: string[][];
  onPick: (repos: string[]) => void;
}) {
  return (
    <div>
      <p className="h-7 leading-7 text-ink-3">Try</p>
      <ul>
        {examples.map((repos) => (
          <li
            key={repos.join()}
            className="grid h-7 grid-cols-[14px_minmax(0,1fr)] items-center gap-x-2.5"
          >
            <PlusIcon className="translate-y-[1.2px] justify-self-center text-ink-3" />
            <button
              type="button"
              onClick={() => onPick(repos)}
              className="cursor-pointer justify-self-start text-ink-2 decoration-ink-4 underline-offset-3 hover:text-ink hover:underline"
            >
              {repos.join(", ")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One labelled row of settings. */
export function Setting({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("grid h-7 grid-cols-[72px_minmax(0,1fr)] leading-7", className)}>
      <dt className="text-ink-3">{label}</dt>
      <dd className="flex h-7 min-w-0 items-center gap-2.5">{children}</dd>
    </div>
  );
}

/**
 * Two choices; the chosen one sits on a fill. The 23px pill starts 3px down the row rather than
 * centred, which would land it on half a pixel.
 */
export function Options<T extends string>({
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
    <div role="group" aria-label={label} className="-ml-[7px] flex self-start pt-[3px]">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cx(
            "h-[23px] cursor-pointer rounded-[5px] px-[7px] pt-px pb-0.5 leading-5 whitespace-nowrap",
            value === option ? "bg-fill-2 text-ink" : "text-ink-3 hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function TextAction({
  onClick,
  className,
  children,
}: {
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className={cx(quiet, "whitespace-nowrap", className)}>
      {children}
    </button>
  );
}

/** Sign-in, or who is signed in. `compact` is the phone header's version. */
export function Account({ compact = false }: { compact?: boolean }) {
  const session = useSyncExternalStore(subscribe, getSession);
  if (session) {
    return (
      <div className={cx("flex items-center gap-2", !compact && "h-7")}>
        <img
          src={`${session.avatarUrl}&s=40`}
          alt=""
          className="size-[18px] translate-y-[0.3px] self-center rounded-full bg-fill"
        />
        {!compact && <span>{session.login}</span>}
        <TextAction onClick={signOut} className={cx(!compact && "ml-auto")}>
          Sign out
        </TextAction>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={signIn}
      className={cx(quiet, "flex gap-2", compact ? "items-baseline" : "h-7 items-center")}
    >
      <GitHubMark className="size-3.5 shrink-0 translate-y-[0.45px] self-center" />
      {compact ? "Sign in" : "Sign in with GitHub"}
    </button>
  );
}

export function Footnote({ className }: { className?: string }) {
  return (
    <p className={cx("text-xs leading-[17px] text-ink-3", className)}>
      Counts leave out removed stars. Chart lettering in{" "}
      <a
        href="https://github.com/ipython/xkcd-font"
        className="underline decoration-ink-4 underline-offset-2 hover:text-ink"
      >
        xkcd Script
      </a>{" "}
      (CC BY-NC 3.0).
    </p>
  );
}
