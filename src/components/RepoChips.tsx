import { RotateCw, X } from "lucide-react";
import { formatCount } from "../lib/format";
import { seriesColor, type RepoEntry } from "../state/useRepos";
import { cx } from "./ui";

interface RepoChipsProps {
  entries: RepoEntry[];
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
}

const errorLabel = (entry: Extract<RepoEntry, { status: "error" }>) =>
  ({
    not_found: "Not found",
    rate_limited: "Rate limited",
    bad_token: "Token rejected",
    invalid: "Invalid name",
    failed: "Failed",
  })[entry.error.kind];

function Progress({ value }: { value: number | null }) {
  const r = 5.5;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 14 14" className="size-3.5 shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        strokeWidth="2"
        style={{ stroke: "var(--line-strong)" }}
      />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        style={{ stroke: "var(--ink-3)" }}
        strokeDasharray={`${c * (value ?? 0.25)} ${c}`}
        className={value === null ? "origin-center animate-spin" : "transition-[stroke-dasharray]"}
      />
    </svg>
  );
}

// The trailing buttons are 24px boxes around 14px glyphs, so each carries -ml-1.5: without it the
// eye reads 15.8px between the star count and the X against 10px between the other marks.

/** The chart's legend: one chip per repo, in its series color, with its load state. */
export function RepoChips({ entries, onRemove, onRetry }: RepoChipsProps) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Repositories on the chart">
      {entries.map((entry) => {
        const [owner, name] = entry.name.split("/");
        return (
          <li
            key={entry.key}
            title={
              entry.status === "ready"
                ? (entry.data.meta.description ?? undefined)
                : entry.status === "error"
                  ? entry.error.message
                  : undefined
            }
            className={cx(
              "group flex h-8 items-center gap-2 rounded-lg border bg-surface pr-1 pl-2.5 text-[13px] shadow-[0_1px_1px_rgb(0_0_0/0.03)]",
              entry.status === "error"
                ? "border-[color-mix(in_oklab,var(--series-8)_35%,transparent)]"
                : "border-line",
            )}
          >
            {entry.status === "loading" ? (
              <Progress value={entry.progress} />
            ) : (
              <span
                aria-hidden="true"
                className="h-[3px] w-3 shrink-0 rounded-full"
                style={{
                  background: entry.status === "error" ? "var(--ink-3)" : seriesColor(entry.slot),
                }}
              />
            )}
            {entry.status === "ready" && (
              <img
                src={`${entry.data.meta.avatarUrl}${entry.data.meta.avatarUrl.includes("?") ? "&" : "?"}s=40`}
                alt=""
                className="size-4 shrink-0 rounded-[4px] bg-raised"
              />
            )}
            {entry.status === "ready" ? (
              <a
                href={entry.data.meta.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="whitespace-nowrap hover:underline"
              >
                <span className="text-ink-3">{owner}/</span>
                <span className="font-medium text-ink">{name}</span>
              </a>
            ) : (
              <span className="whitespace-nowrap">
                <span className="text-ink-3">{owner}/</span>
                <span className="font-medium text-ink">{name}</span>
              </span>
            )}
            {entry.status === "ready" && (
              <span className="tabular text-ink-3">{formatCount(entry.data.meta.stars)}</span>
            )}
            {entry.status === "error" && (
              <>
                <span className="text-[color-mix(in_oklab,var(--series-8)_80%,var(--ink))]">
                  {errorLabel(entry)}
                </span>
                {entry.error.kind !== "not_found" && entry.error.kind !== "invalid" && (
                  <button
                    type="button"
                    aria-label={`Retry ${entry.name}`}
                    title="Retry"
                    onClick={() => onRetry(entry.key)}
                    className="-ml-1.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-raised hover:text-ink"
                  >
                    <RotateCw className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              aria-label={`Remove ${entry.name}`}
              title="Remove"
              onClick={() => onRemove(entry.key)}
              className="-ml-1.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-raised hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
