import { Search, Star } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { parseRepoInput, searchRepos, type SearchResult } from "../lib/github";
import { formatCount } from "../lib/format";
import { cx } from "./ui";

const githubBaseUrl = import.meta.env.VITE_GITHUB_API_BASE_URL as string | undefined;

interface RepoSearchProps {
  onAdd: (name: string) => void;
  token: string | null;
  size?: "lg" | "md";
  autoFocus?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

type Option = { kind: "exact"; name: string } | { kind: "result"; result: SearchResult };

const optionName = (option: Option) =>
  option.kind === "exact" ? option.name : option.result.fullName;

export function RepoSearch({
  onAdd,
  token,
  size = "md",
  autoFocus,
  disabled,
  placeholder = "Add a repo: owner/name or a GitHub URL",
}: RepoSearchProps) {
  const [value, setValue] = useState("");
  const [found, setFound] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const query = value.trim();
  const searchable = query.length >= 2 && !/^https?:|github\.com/i.test(query);
  const results = searchable ? found : [];
  const exact = parseRepoInput(value);
  const options: Option[] = [
    ...(exact ? [{ kind: "exact" as const, name: exact }] : []),
    ...results
      .filter((r) => r.fullName.toLowerCase() !== exact?.toLowerCase())
      .map((result) => ({ kind: "result" as const, result })),
  ];
  const showList = open && options.length > 0;

  // Suggestions from GitHub search, debounced. A failure (search has its own low rate limit) only
  // means no suggestions: typing or pasting a full name still works.
  useEffect(() => {
    if (!searchable) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchRepos(query, { token, signal: controller.signal, baseUrl: githubBaseUrl })
        .then(setFound)
        .catch(() => !controller.signal.aborted && setFound([]));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchable, token]);

  // "/" focuses the search box from anywhere on the page.
  useEffect(() => {
    const handler = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) &&
        !target.isContentEditable
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const choose = (option: Option | undefined) => {
    if (!option) {
      return;
    }
    onAdd(optionName(option));
    setValue("");
    setFound([]);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (options.length ? (i + delta + options.length) % options.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(showList ? options[active] : exact ? { kind: "exact", name: exact } : undefined);
    } else if (event.key === "Escape") {
      if (showList) {
        setOpen(false);
      } else {
        setValue("");
        input.current?.blur();
      }
    }
  };

  const lg = size === "lg";

  return (
    <div className="relative w-full">
      <div
        className={cx(
          "flex items-center rounded-xl border border-line-strong bg-surface transition-shadow focus-within:border-[color-mix(in_oklab,var(--series-1)_55%,transparent)] focus-within:ring-4 focus-within:ring-[color-mix(in_oklab,var(--series-1)_14%,transparent)]",
          lg ? "h-13 shadow-[0_1px_3px_rgb(0_0_0/0.06)]" : "h-9",
        )}
      >
        <Search
          aria-hidden="true"
          className={cx("shrink-0 text-ink-3", lg ? "ml-4 size-[18px]" : "ml-3 size-[15px]")}
        />
        <input
          ref={input}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          aria-label="Add a repository"
          autoFocus={autoFocus}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            setValue(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className={cx(
            "h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none disabled:cursor-not-allowed",
            lg ? "px-3 text-[15px]" : "px-2.5 text-[13px]",
          )}
        />
        <kbd
          aria-hidden="true"
          className={cx(
            "mr-3 hidden rounded-md border border-line px-1.5 font-sans text-[11px] leading-[18px] text-ink-3 sm:block",
            value && "sm:hidden",
          )}
        >
          /
        </kbd>
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-xl shadow-black/10"
        >
          {options.map((option, i) => (
            <li
              key={optionName(option)}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(event) => {
                event.preventDefault();
                choose(option);
              }}
              onPointerMove={() => setActive(i)}
              className={cx(
                "flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2",
                i === active && "bg-raised",
              )}
            >
              {option.kind === "exact" ? (
                <>
                  <span className="flex size-5 items-center justify-center rounded-md bg-raised text-ink-3">
                    <Search className="size-3" aria-hidden="true" />
                  </span>
                  <span className="text-[13px] text-ink">
                    Add <span className="font-medium">{option.name}</span>
                  </span>
                </>
              ) : (
                <>
                  <img
                    src={`${option.result.avatarUrl}${option.result.avatarUrl.includes("?") ? "&" : "?"}s=40`}
                    alt=""
                    className="size-5 shrink-0 rounded-md bg-raised"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-ink">
                      {option.result.fullName}
                    </div>
                    {option.result.description && (
                      <div className="truncate text-xs text-ink-3">{option.result.description}</div>
                    )}
                  </div>
                  <span className="tabular flex shrink-0 items-center gap-1 text-xs text-ink-3">
                    <Star className="size-3" aria-hidden="true" />
                    {formatCount(option.result.stars)}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
