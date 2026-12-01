import { useState } from "react";
import { parseRepoInput } from "../lib/github";
import { MAX_REPOS } from "../lib/view";
import { seriesColor, type RepoEntry } from "../state/useRepos";
import { cx } from "./ui";

interface RepoLineProps {
  entries: RepoEntry[];
  /** Adds repos, or says why it couldn't. */
  onAdd: (names: string[]) => string | null;
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
  onClear: () => void;
}

const errorLabel: Record<Extract<RepoEntry, { status: "error" }>["error"]["kind"], string> = {
  not_found: "not found",
  rate_limited: "rate limited",
  bad_token: "sign-in expired",
  invalid: "not a repo",
  failed: "didn't load",
};

/**
 * The repos on the chart, written out in their series colours, with a field at the end to add
 * more. It is the chart's legend, its list of repos and its input in one line.
 */
export function RepoLine({ entries, onAdd, onRemove, onRetry, onClear }: RepoLineProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const full = entries.length >= MAX_REPOS;
  const empty = entries.length === 0;

  const submit = () => {
    const parts = value.split(/[\s,]+/).filter(Boolean);
    if (parts.length === 0) {
      return;
    }
    const bad = parts.find((part) => !parseRepoInput(part));
    if (bad) {
      setError(`“${bad}” isn't a repo. Enter owner/repo or a GitHub link.`);
      return;
    }
    const problem = onAdd(parts.map((part) => parseRepoInput(part) as string));
    setError(problem);
    if (!problem) {
      setValue("");
    }
  };

  return (
    <div>
      <div className="flex items-baseline gap-4">
        <ul
          aria-label="Repositories on the chart"
          className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1 text-lg leading-8 sm:gap-x-6 sm:gap-y-2 sm:text-[26px] sm:leading-9"
        >
          {entries.map((entry) => {
            const [owner, name] = entry.name.split("/");
            return (
              <li
                key={entry.key}
                className="flex items-baseline gap-1.5"
                title={entry.status === "error" ? entry.error.message : undefined}
              >
                <a
                  href={`https://github.com/${entry.name}`}
                  target="_blank"
                  rel="noreferrer"
                  className="whitespace-nowrap hover:underline hover:decoration-2 hover:underline-offset-4"
                >
                  <span className="text-ink-3">{owner}/</span>
                  <span
                    className={cx("font-semibold", entry.status !== "ready" && "text-ink-3")}
                    style={
                      entry.status === "ready" ? { color: seriesColor(entry.slot) } : undefined
                    }
                  >
                    {name}
                  </span>
                </a>
                {entry.status === "loading" && (
                  <span className="tabular text-sm text-ink-3">
                    {entry.progress === null ? "loading" : `${Math.round(entry.progress * 100)}%`}
                  </span>
                )}
                {entry.status === "error" && (
                  <span className="text-sm whitespace-nowrap text-[var(--danger)]">
                    {errorLabel[entry.error.kind]}
                    {entry.error.kind !== "not_found" && entry.error.kind !== "invalid" && (
                      <button
                        type="button"
                        onClick={() => onRetry(entry.key)}
                        className="ml-2 cursor-pointer text-ink-2 underline underline-offset-2 hover:text-ink"
                      >
                        retry
                      </button>
                    )}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${entry.name}`}
                  title="Remove"
                  onClick={() => onRemove(entry.key)}
                  className="cursor-pointer self-center px-0.5 text-lg leading-none text-ink-3 hover:text-ink sm:translate-y-[2.4px]"
                >
                  ×
                </button>
              </li>
            );
          })}
          <li className={cx("min-w-[12ch]", empty ? "flex-1" : "flex-1 sm:flex-none")}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <input
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
                disabled={full}
                placeholder={
                  full
                    ? `${MAX_REPOS} is the limit`
                    : empty
                      ? "owner/repo or a GitHub link"
                      : "+ add a repo"
                }
                aria-label="Add a repo: owner/repo or a GitHub link"
                aria-invalid={error !== null}
                autoFocus={empty}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                className="w-full border-b-2 border-dashed border-line-strong bg-transparent outline-none placeholder:text-ink-3 focus:border-ink disabled:border-transparent"
              />
            </form>
          </li>
        </ul>
        {entries.length > 1 && (
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 cursor-pointer text-sm text-ink-3 hover:text-ink"
          >
            Clear all
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
