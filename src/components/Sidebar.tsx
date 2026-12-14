import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { formatCompact, formatFull, formatTime } from "../lib/format";
import { parseRepoInput } from "../lib/github";
import { getSession, signIn, signOut, subscribe } from "../lib/session";
import { fetchSuggestions, suggestionQuery, withSuggestion, type Suggestion } from "../lib/suggest";
import { MAX_REPOS } from "../lib/view";
import { seriesColor, type RepoEntry } from "../state/useRepos";
import type { Theme } from "../lib/palette";
import { ChevronIcon, CrossIcon, cx, GitHubMark, StarIcon } from "./ui";

// The sidebar's pieces, top to bottom: the add field, the repos as chips that are the chart's
// legend, and the settings; then the account, which sits in the page's top bar. Rows are 28px on a
// 13px/20px line, the settings' 32px for their tracks. A mark beside a name (the key) sits on its
// lowercase letters, about 1.7px under the row's centre; one beside a count (the star, the ×) on its
// figures, about 0.4px under.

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
          // A phone would open its keyboard over the examples under the field.
          autoFocus={large && matchMedia("(pointer: fine)").matches}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className={cx(
            "block w-full bg-page/90 outline-none placeholder:text-ink-3 disabled:opacity-60 dark:bg-fill",
            large
              ? "h-[52px] rounded-xl px-[18px] text-[17px]"
              : "h-[33px] rounded-md px-2.5 pb-px max-lg:h-10 max-lg:rounded-lg pointer-coarse:text-base",
            error
              ? "shadow-[inset_0_0_0_1px_var(--danger)]"
              : "shadow-[0_1px_2px_rgb(24_24_27/0.05),inset_0_0_0_1px_rgb(24_24_27/0.14)] focus:shadow-[0_1px_2px_rgb(24_24_27/0.05),inset_0_0_0_1px_var(--ink-3)] dark:shadow-none dark:focus:shadow-[inset_0_0_0_1px_var(--ink-4)]",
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
            "absolute inset-x-0 top-full z-10 bg-page shadow-[0_6px_18px_rgb(24_24_27/0.08),0_0_0_0.5px_rgb(24_24_27/0.12)] dark:bg-[linear-gradient(var(--fill),var(--fill))] dark:shadow-none",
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
                    large ? "h-9 rounded-lg px-3" : "h-7 rounded-[4px] px-1.5 max-lg:h-10",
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
            background: `conic-gradient(${color} ${(entry.progress ?? 0) * 360}deg, var(--ink-4) 0)`,
          }
        : { boxShadow: "inset 0 0 0 1.5px var(--ink-4)" };
  return <span className="size-2 shrink-0 translate-y-[1.7px] rounded-full" style={style} />;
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

/**
 * The repos on the chart, as its legend: a chip each, with its key, name, today's total and a remove
 * button. A chip names the repo alone, as the chart's labels do, and its owner too when two share a
 * name.
 */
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
  const names = entries.map((e) => e.name.split("/")[1]?.toLowerCase());
  return (
    <div>
      <ul aria-label="Repos on the chart" className="flex flex-wrap gap-1.5">
        {entries.map((entry, i) => {
          const [owner, name] = entry.name.split("/");
          const shared = names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
          const stars = entry.status === "ready" ? entry.data.meta.stars : null;
          return (
            <li
              key={entry.key}
              title={
                entry.status === "error"
                  ? entry.error.message
                  : stars === null
                    ? entry.name
                    : `${entry.name}, ${formatFull(stars)} stars`
              }
              className={cx(
                "flex h-7 max-w-full min-w-0 items-center rounded-md bg-fill pl-[7px] max-lg:h-8 max-lg:rounded-lg max-lg:pl-2.5",
                entry.status === "error" && "shadow-[inset_0_0_0_1px_var(--danger)]",
              )}
            >
              <Swatch entry={entry} />
              <a
                href={`https://github.com/${entry.name}`}
                target="_blank"
                rel="noreferrer"
                className={cx(
                  "ml-[5px] truncate decoration-ink-4 underline-offset-3 hover:underline",
                  entry.status === "ready" ? "text-ink" : "text-ink-3",
                )}
              >
                {shared && <span className="text-ink-3">{owner}/</span>}
                {name}
              </a>
              {/* As wide as the widest count in every state, so the chips don't move when a repo's
                  stars replace its progress. */}
              <span className="ml-[5px] grid shrink-0 text-ink-3 *:[grid-area:1/1]">
                <span aria-hidden className="invisible flex items-center gap-0.5">
                  <StarIcon className="size-3" />
                  <span className="tabular">88.8k</span>
                </span>
                {stars !== null ? (
                  <span className="flex items-center gap-0.5">
                    <StarIcon className="size-3 translate-y-[0.85px]" />
                    <span className="tabular">{formatCompact(stars)}</span>
                  </span>
                ) : (
                  entry.status === "loading" &&
                  entry.progress !== null && (
                    <span className="tabular">{Math.round(entry.progress * 100)}%</span>
                  )
                )}
              </span>
              <button
                type="button"
                aria-label={`Remove ${entry.name}`}
                title="Remove"
                onClick={() => onRemove(entry.key)}
                className="flex h-7 w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-r-md text-ink-3 hover:text-ink max-lg:h-8 max-lg:w-8"
              >
                <CrossIcon className="translate-y-[0.4px]" />
              </button>
            </li>
          );
        })}
        {entries.length > 1 && (
          <li className="max-lg:ml-auto">
            <button
              type="button"
              onClick={onClear}
              // On a phone, at the row's far end, away from the last chip's remove button.
              className="h-7 cursor-pointer text-ink-3 hover:text-ink max-lg:h-8 max-lg:px-1"
            >
              Clear all
            </button>
          </li>
        )}
      </ul>
      {entries.map(
        (entry) =>
          entry.status === "error" && (
            <p key={entry.key} className="mt-1.5 text-xs leading-4 text-danger">
              {entry.name}: <Problem entry={entry} onRetry={() => onRetry(entry.key)} />
            </p>
          ),
      )}
    </div>
  );
}

/** One labelled row of settings: 32px, or 36px on a phone, where the choices fill the row. */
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
    <div
      className={cx(
        "grid h-8 grid-cols-[72px_minmax(0,1fr)] leading-8 max-lg:h-9 max-lg:leading-9",
        className,
      )}
    >
      <dt className="text-ink-3">{label}</dt>
      <dd className="flex h-8 min-w-0 items-center gap-2.5 max-lg:h-9">{children}</dd>
    </div>
  );
}

/** Choices on a track; the chosen one is a raised tab. 26px tall in a 32px row. */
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
    <div
      role="group"
      aria-label={label}
      className="flex rounded-[7px] bg-fill p-0.5 max-lg:flex-1 max-lg:rounded-[9px] max-lg:p-[3px]"
    >
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cx(
            // 30px on a phone, in a 36px track.
            "h-[22px] cursor-pointer rounded-[5px] px-2 leading-[22px] whitespace-nowrap max-lg:h-[30px] max-lg:flex-1 max-lg:rounded-[7px] max-lg:px-3 max-lg:leading-[30px]",
            value === option
              ? "bg-page text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.1)] dark:bg-fill-2 dark:shadow-none"
              : "text-ink-2 hover:text-ink",
          )}
        >
          {/* Lifted onto the tab's centre, measured with the optical-spacing skill. */}
          <span className="inline-block -translate-y-[0.3px]">{text}</span>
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

/** The themes as the page names them. */
export const THEME_NAMES: Record<Theme, string> = {
  sunny: "Sunny",
  dusk: "Dusk",
  midnight: "Midnight",
};

/** Sign-in, or who is signed in, with sign-out in a menu. `compact` is the phone header's version. */
export function Account({ compact = false }: { compact?: boolean }) {
  const session = useSyncExternalStore(subscribe, getSession);
  if (session) {
    return <AccountMenu login={session.login} avatarUrl={session.avatarUrl} compact={compact} />;
  }
  return (
    <button
      type="button"
      onClick={signIn}
      className={cx(
        quiet,
        "flex gap-2",
        // A phone's taps land on a 36px box around the label; the label doesn't move.
        compact ? "-my-2 items-baseline py-2" : "h-7 items-center",
      )}
    >
      <GitHubMark className="size-3.5 shrink-0 translate-y-[0.45px] self-center" />
      {compact ? "Sign in" : "Sign in with GitHub"}
    </button>
  );
}

function AccountMenu({
  login,
  avatarUrl,
  compact,
}: {
  login: string;
  avatarUrl: string;
  compact: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Signed in as ${login}`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-7 cursor-pointer items-center gap-2 text-ink-2 hover:text-ink"
      >
        <img
          src={`${avatarUrl}&s=40`}
          alt=""
          className="size-[18px] translate-y-[0.3px] rounded-full bg-fill"
        />
        {!compact && <span>{login}</span>}
        <ChevronIcon className="translate-y-[1.45px]" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 min-w-36 rounded-lg bg-page bg-[linear-gradient(var(--fill),var(--fill))] p-1 shadow-[0_6px_20px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.12)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            className="block h-7 w-full cursor-pointer rounded-[5px] px-2 text-left whitespace-nowrap hover:bg-fill"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Variadic's mark as [column, row, light fill, dark fill] cells of a 7x7 grid. */
const VARIADIC_MARK: Array<[number, number, string, string]> = [
  [0, 0, "#257ae6", "#65adff"],
  [1, 0, "#9b4dd6", "#c88ef1"],
  [5, 0, "#009975", "#00c89c"],
  [6, 0, "#008fc4", "#00bdf1"],
  [0, 1, "#257ae6", "#65adff"],
  [1, 1, "#9b4dd6", "#c88ef1"],
  [5, 1, "#009975", "#00c89c"],
  [6, 1, "#008fc4", "#00bdf1"],
  [0, 2, "#257ae6", "#65adff"],
  [1, 2, "#9b4dd6", "#c88ef1"],
  [5, 2, "#009975", "#00c89c"],
  [6, 2, "#008fc4", "#00bdf1"],
  [0, 3, "#257ae6", "#65adff"],
  [1, 3, "#9b4dd6", "#c88ef1"],
  [4, 3, "#7d8a14", "#a8b532"],
  [5, 3, "#009975", "#00c89c"],
  [0, 4, "#257ae6", "#65adff"],
  [1, 4, "#9b4dd6", "#c88ef1"],
  [3, 4, "#d46b0e", "#ee9138"],
  [4, 4, "#7d8a14", "#a8b532"],
  [0, 5, "#257ae6", "#65adff"],
  [1, 5, "#9b4dd6", "#c88ef1"],
  [2, 5, "#dc3d6c", "#f77f9e"],
  [3, 5, "#d46b0e", "#ee9138"],
  [0, 6, "#257ae6", "#65adff"],
  [1, 6, "#9b4dd6", "#c88ef1"],
  [2, 6, "#dc3d6c", "#f77f9e"],
];

/** "A Variadic project", linking to variadic.sh, as Pullfrog's footer says it. */
export function VariadicCredit({ className }: { className?: string }) {
  return (
    <a
      href="https://variadic.sh"
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "inline-flex items-center gap-1.5 text-xs leading-[17px] text-ink-2 hover:text-ink dark:text-ink-3",
        className,
      )}
    >
      {/* Lifted onto the label's capitals, measured with the optical-spacing skill. */}
      <svg
        viewBox="90 90 332 332"
        aria-hidden="true"
        className="size-3.5 shrink-0 -translate-y-[0.75px]"
      >
        {VARIADIC_MARK.map(([column, row, light, dark]) => (
          <rect
            key={`${column}-${row}`}
            x={93.95 + column * 47.14}
            y={93.95 + row * 47.14}
            width="41.25"
            height="41.25"
            rx="8.66"
            className="fill-(--v-light) dark:fill-(--v-dark)"
            style={{ "--v-light": light, "--v-dark": dark } as CSSProperties}
          />
        ))}
      </svg>
      A Variadic project
    </a>
  );
}

/** Link to the Warpstar repository on GitHub, paired with Variadic's credit in the page footer. */
export function GitHubCredit({ className }: { className?: string }) {
  return (
    <a
      href="https://github.com/colinhacks/warpstar"
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "inline-flex items-center gap-1.5 text-xs leading-[17px] text-ink-2 hover:text-ink dark:text-ink-3",
        className,
      )}
    >
      {/* Seated on the lowercase band, measured with the optical-spacing skill. */}
      <GitHubMark className="size-3.5 shrink-0 translate-y-[1.1px]" />
      colinhacks/warpstar
    </a>
  );
}
