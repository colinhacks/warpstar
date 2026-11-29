import { useCallback, useEffect, useRef, useState } from "react";
import { GitHubError, type RateLimit, type RepoData } from "../lib/github";
import { loadRepo } from "../lib/loader";
import { MAX_REPOS } from "../lib/view";

export const SERIES_SLOTS = 8;

export type RepoEntry =
  | { key: string; name: string; slot: number; status: "loading"; progress: number | null }
  | { key: string; name: string; slot: number; status: "ready"; data: RepoData }
  | { key: string; name: string; slot: number; status: "error"; error: GitHubError };

export const seriesColor = (slot: number) => `var(--series-${slot + 1})`;

const toGitHubError = (error: unknown) =>
  error instanceof GitHubError
    ? error
    : new GitHubError("failed", error instanceof Error ? error.message : String(error));

const freeSlot = (entries: RepoEntry[]) => {
  const used = new Set(entries.map((e) => e.slot));
  for (let slot = 0; slot < SERIES_SLOTS; slot++) {
    if (!used.has(slot)) {
      return slot;
    }
  }
  return entries.length % SERIES_SLOTS;
};

interface Options {
  token: string | null;
  onRateLimit: (rateLimit: RateLimit) => void;
}

/** The repos on the chart, each loading, loaded or failed. Colors follow the repo, not its index. */
export const useRepos = (initial: string[], { token, onRateLimit }: Options) => {
  const [entries, setEntries] = useState<RepoEntry[]>(() =>
    initial.map((name, slot) => ({
      key: name.toLowerCase(),
      name,
      slot,
      status: "loading",
      progress: null,
    })),
  );
  const inflight = useRef(new Map<string, AbortController>());
  const options = useRef({ token, onRateLimit });
  useEffect(() => {
    options.current = { token, onRateLimit };
  });

  const update = useCallback((key: string, next: (entry: RepoEntry) => RepoEntry) => {
    setEntries((current) => current.map((e) => (e.key === key ? next(e) : e)));
  }, []);

  const start = useCallback(
    (key: string, name: string) => {
      const controller = new AbortController();
      inflight.current.set(key, controller);
      loadRepo(name, {
        token: options.current.token,
        signal: controller.signal,
        onRateLimit: (rateLimit) => options.current.onRateLimit(rateLimit),
        onProgress: (done, total) => {
          if (inflight.current.get(key) === controller && total > 1) {
            update(key, (e) => (e.status === "loading" ? { ...e, progress: done / total } : e));
          }
        },
      })
        .then((data) => {
          // Rekey by the canonical name, so a renamed repo (facebook/react is now react/react)
          // can't be added twice. If it's already on the chart under that name, drop this copy.
          const canonical = data.meta.fullName.toLowerCase();
          setEntries((current) =>
            current.some((e) => e.key === canonical && e.key !== key)
              ? current.filter((e) => e.key !== key)
              : current.map((e) =>
                  e.key === key
                    ? {
                        key: canonical,
                        slot: e.slot,
                        name: data.meta.fullName,
                        status: "ready",
                        data,
                      }
                    : e,
                ),
          );
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          update(key, (e) => ({
            key: e.key,
            slot: e.slot,
            name: e.name,
            status: "error",
            error: toGitHubError(error),
          }));
        })
        .finally(() => {
          if (inflight.current.get(key) === controller) {
            inflight.current.delete(key);
          }
        });
    },
    [update],
  );

  // Start whatever is loading and not yet requested: the initial repos, and anything retried.
  useEffect(() => {
    for (const entry of entries) {
      if (entry.status === "loading" && !inflight.current.has(entry.key)) {
        start(entry.key, entry.name);
      }
    }
  }, [entries, start]);

  useEffect(() => {
    const controllers = inflight.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  /** Adds a repo, unless it is already on the chart or the chart is full. */
  const add = useCallback((name: string) => {
    const key = name.toLowerCase();
    setEntries((current) =>
      current.length >= MAX_REPOS || current.some((e) => e.key === key)
        ? current
        : [...current, { key, name, slot: freeSlot(current), status: "loading", progress: null }],
    );
  }, []);

  const remove = useCallback((key: string) => {
    inflight.current.get(key)?.abort();
    inflight.current.delete(key);
    setEntries((current) => current.filter((e) => e.key !== key));
  }, []);

  const retry = useCallback(
    (key: string) => update(key, (e) => ({ ...e, status: "loading", progress: null }) as RepoEntry),
    [update],
  );

  const clear = useCallback(() => {
    for (const controller of inflight.current.values()) {
      controller.abort();
    }
    inflight.current.clear();
    setEntries([]);
  }, []);

  return { entries, add, remove, retry, clear };
};
