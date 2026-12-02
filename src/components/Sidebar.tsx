import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { formatCompact, formatFull, formatTime } from "../lib/format";
import { parseRepoInput } from "../lib/github";
import { getSession, signIn, signOut, subscribe } from "../lib/session";
import { fetchSuggestions, suggestionQuery, withSuggestion, type Suggestion } from "../lib/suggest";
import { MAX_REPOS } from "../lib/view";
import { seriesColor, type RepoEntry } from "../state/useRepos";
import { CrossIcon, cx, GitHubMark, StarIcon } from "./ui";

// The sidebar's pieces, top to bottom: the add field, the repos as the chart's legend, the
// settings, and the account. Every row is 28px on a 13px/20px line. Marks beside a name (the key,
// the ×) sit on its lowercase letters, about 1px under the row's centre.

const quiet = "cursor-pointer text-ink-2 hover:text-ink";

/** Suggestions for a search, after a 120ms pause in typing; [] while there are none. */
const useSuggestions = (query: string | null) => {
  const [found, setFound] = useState<{ query: string; repos: Suggestion[] } | null>(null);
  useEffect(() => {
    if (!query) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSuggestions(query, controller.signal).then(
        (repos) => setFound({ query, repos }),
        () => {},
      );
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  if (!query || !found) {
    return [];
  }
  // Until the new search answers, the last one's repos that still match, so the list doesn't flicker.
  const lower = query.toLowerCase();
  return found.query === query
    ? found.repos
    : found.repos.filter((repo) => repo.fullName.toLowerCase().includes(lower));
};

/** The field that adds repos: the sidebar's, or the big one on the empty page (`large`). */
export function AddRepo({
  onAdd,
  full = false,
  large = false,
}: {
  /** Adds repos, or says why it couldn't. */
  onAdd: (names: string[]) => string | null;
  full?: boolean;
  large?: boolean;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const listId = useId();

  const suggestions = useSuggestions(full ? null : suggestionQuery(value));
  const open = focused && !dismissed && suggestions.length > 0;
  const active = open && highlight < suggestions.length ? highlight : -1;

  const submit = (text: string) => {
    const parts = text.split(/[\s,]+/).filter(Boolean);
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

  /** Puts a suggestion in place of the token being typed, and adds what the field then holds. */
  const pick = (repo: Suggestion) => {
    const text = withSuggestion(value, repo.fullName);
    setValue(text);
    setDismissed(true);
    setHighlight(-1);
    submit(text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const chosen = active >= 0 ? suggestions[active] : undefined;
    const count = suggestions.length;
    if (event.nativeEvent.isComposing || count === 0) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const from = open ? active : -1;
      setDismissed(false);
      setHighlight(
        event.key === "ArrowDown" ? (from + 1) % count : from <= 0 ? count - 1 : from - 1,
      );
    } else if (event.key === "Enter" && chosen) {
      event.preventDefault();
      pick(chosen);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setDismissed(true);
      setHighlight(-1);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(value);
      }}
    >
      <div className="relative">
        {/* 1px of padding under the text: Instrument Sans seats its capitals 0.3px low when centred. */}
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
            setDismissed(false);
            setHighlight(-1);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={full}
          placeholder={
            full
              ? `The chart holds ${MAX_REPOS} repos`
              : large
                ? "owner/repo or a GitHub link"
                : "Add owner/repo or a link"
          }
          role="combobox"
          aria-label="Add repos: owner/repo or a GitHub link"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={error !== null}
          aria-describedby={error ? "add-error" : undefined}
          autoFocus={large}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className={cx(
            "block w-full bg-fill outline-none placeholder:text-ink-3 disabled:opacity-60",
            large
              ? "h-[52px] rounded-xl px-[18px] text-[17px]"
              : "h-[33px] rounded-md px-2.5 pb-px max-lg:h-[37px] pointer-coarse:text-base",
            error
              ? "shadow-[inset_0_0_0_1px_var(--danger)]"
              : "focus:shadow-[inset_0_0_0_1px_var(--ink-4)]",
          )}
        />
        {/* The panel is the field's fill made opaque, and each row's avatar starts where the field's
            text does (panel padding + row padding = the field's). Names sit 0.3px low in a 28px row,
            the whole-pixel floor; the count shares their baseline. The avatar and the star, taller
            than a lowercase letter, centre on the cap band instead: centred in a 28px row they read
            0.9px high, and within 0.2px in the big field's 36px row. The count ends in "k" for most
            repos, which leaves it as far from the panel's edge as the avatar is from the other. */}
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggested repos"
          hidden={!open}
          onMouseDown={(event) => event.preventDefault()}
          onMouseLeave={() => setHighlight(-1)}
          className={cx(
            "absolute inset-x-0 top-full z-10 bg-page bg-[linear-gradient(var(--fill),var(--fill))]",
            large ? "mt-2 rounded-xl p-1.5 text-[15px]" : "mt-1 rounded-md p-1",
          )}
        >
          {open &&
            suggestions.map((repo, i) => {
              const slash = repo.fullName.indexOf("/");
              const stars = `${formatFull(repo.stars)} stars`;
              return (
                <li
                  key={repo.fullName}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  aria-label={`${repo.fullName}, ${stars}`}
                  onMouseMove={() => i !== active && setHighlight(i)}
                  onClick={() => pick(repo)}
                  className={cx(
                    "flex cursor-pointer items-center",
                    large ? "h-9 rounded-lg px-3" : "h-7 rounded-[4px] px-1.5",
                    i === active && "bg-fill",
                  )}
                >
                  {/* github.com/<login>.png redirects to the avatar of an org or a user alike
                      (avatars.githubusercontent.com/<login> gives orgs the default). The two can't
                      be told apart by login, so one shape for both. The hairline keeps a white
                      avatar's edge on the panel. */}
                  <img
                    src={`https://github.com/${repo.fullName.slice(0, slash)}.png?size=${large ? 40 : 32}`}
                    alt=""
                    className={cx(
                      "shrink-0 bg-fill outline-1 -outline-offset-1 outline-fill-2",
                      large
                        ? "mr-2.5 size-5 rounded-[5px]"
                        : "mr-2 size-4 translate-y-[0.9px] rounded-[4px]",
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-ink-3">{repo.fullName.slice(0, slash + 1)}</span>
                    {repo.fullName.slice(slash + 1)}
                  </span>
                  <span
                    title={stars}
                    className={cx(
                      "ml-3 flex items-center text-ink-3",
                      large ? "gap-1" : "gap-[3px]",
                    )}
                  >
                    <StarIcon className={large ? "size-3.5" : "size-3 translate-y-[0.85px]"} />
                    <span className="tabular">{formatCompact(repo.stars)}</span>
                  </span>
                </li>
              );
            })}
        </ul>
      </div>
      {error && (
        <p
          id="add-error"
          role="alert"
          className={cx("text-xs leading-4 text-danger", large ? "mt-2.5 text-center" : "mt-1.5")}
        >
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
