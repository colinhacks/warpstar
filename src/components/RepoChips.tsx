import { seriesColor, type RepoEntry } from "../state/useRepos";
import { cx } from "./ui";

interface RepoChipsProps {
  entries: RepoEntry[];
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
  onClear: () => void;
}

const errorLabel: Record<Extract<RepoEntry, { status: "error" }>["error"]["kind"], string> = {
  not_found: "not found",
  rate_limited: "rate limited",
  bad_token: "sign-in expired",
  invalid: "not a repo",
  failed: "failed to load",
};

/** One chip per repo on the chart: remove it, open it on GitHub, or retry it. */
export function RepoChips({ entries, onRemove, onRetry, onClear }: RepoChipsProps) {
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Repositories on the chart">
      {entries.map((entry) => (
        <li
          key={entry.key}
          title={entry.status === "error" ? entry.error.message : undefined}
          className={cx(
            "flex h-9 items-center gap-2 rounded-md border px-3 text-sm",
            entry.status === "error" ? "border-[var(--danger)]" : "border-line-strong",
          )}
        >
          {/* The × paints 9 of its 24px box: the margins take back its dead space (8px left, 7.5px
              right, measured with ink-gaps), so it sits 12px from the border and 9.5px from the swatch. */}
          <button
            type="button"
            aria-label={`Remove ${entry.name}`}
            title="Remove"
            onClick={() => onRemove(entry.key)}
            className="-mr-1.5 -ml-2 inline-flex size-6 cursor-pointer items-center justify-center rounded text-lg leading-none text-ink-2 hover:bg-raised hover:text-ink"
          >
            ×
          </button>
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-sm"
            style={{
              background: entry.status === "ready" ? seriesColor(entry.slot) : "var(--line-strong)",
            }}
          />
          {entry.status === "ready" ? (
            <a
              href={entry.data.meta.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="whitespace-nowrap hover:underline"
            >
              {entry.name}
              <span className="ml-1 text-ink-3" aria-hidden="true">
                ↗
              </span>
            </a>
          ) : (
            <span className="whitespace-nowrap">{entry.name}</span>
          )}
          {entry.status === "loading" && (
            <span className="tabular text-ink-3">
              {entry.progress === null ? "loading" : `${Math.round(entry.progress * 100)}%`}
            </span>
          )}
          {entry.status === "error" && (
            <>
              <span className="text-[var(--danger)]">{errorLabel[entry.error.kind]}</span>
              {entry.error.kind !== "not_found" && entry.error.kind !== "invalid" && (
                <button
                  type="button"
                  onClick={() => onRetry(entry.key)}
                  className="cursor-pointer text-ink-2 underline underline-offset-2 hover:text-ink"
                >
                  retry
                </button>
              )}
            </>
          )}
        </li>
      ))}
      {entries.length > 1 && (
        <li>
          <button
            type="button"
            onClick={onClear}
            className="h-9 cursor-pointer px-2 text-sm text-ink-2 hover:text-ink"
          >
            Clear all
          </button>
        </li>
      )}
    </ul>
  );
}
