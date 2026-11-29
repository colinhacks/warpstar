import { ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient, type RateLimit } from "../lib/github";
import { formatFull } from "../lib/format";
import { Button, IconButton } from "./ui";

const githubBaseUrl = import.meta.env.VITE_GITHUB_API_BASE_URL as string | undefined;
const NEW_TOKEN_URL =
  "https://github.com/settings/personal-access-tokens/new?name=Kirby&description=Star%20history%20for%20Kirby";

interface TokenDialogProps {
  open: boolean;
  token: string | null;
  onClose: () => void;
  onSave: (token: string | null, rateLimit: RateLimit | null) => void;
}

export function TokenDialog({ open, token, onClose, onSave }: TokenDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (open && !node?.open) {
      setValue("");
      setError(null);
      node?.showModal();
    } else if (!open && node?.open) {
      node.close();
    }
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const candidate = value.trim();
    if (!candidate) {
      return;
    }
    setChecking(true);
    setError(null);
    try {
      // /rate_limit doesn't count against the limit, and it fails with 401 on a bad token.
      const client = createClient({ token: candidate, baseUrl: githubBaseUrl });
      const { data } = await client.request<{ resources: { core: RateLimit & { reset: number } } }>(
        "/rate_limit",
      );
      const core = data.resources.core;
      onSave(candidate, {
        limit: core.limit,
        remaining: core.remaining,
        resetAt: core.reset * 1000,
      });
    } catch {
      setError("GitHub didn't accept that token.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-[15px] font-semibold">GitHub token</h2>
          <IconButton label="Close" onClick={onClose} className="-mt-1.5 -mr-1.5">
            <X aria-hidden="true" />
          </IconButton>
        </div>
        <p className="text-[13px] leading-relaxed text-ink-2">
          Kirby serves most repos from its cache. Anything else is fetched by your browser, which
          GitHub allows 60 requests an hour, or 5,000 with a token. A token also reaches private
          repos it can read.
        </p>
        {token ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-raised px-3 py-2.5 text-[13px]">
            <span className="text-ink-2">
              Token saved, ending in <span className="font-mono text-ink">{token.slice(-4)}</span>
            </span>
            <Button variant="ghost" className="-my-1 -mr-2" onClick={() => onSave(null, null)}>
              Remove
            </Button>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-2">Personal access token</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="github_pat_…"
                className="h-9 rounded-lg border border-line-strong bg-surface px-3 font-mono text-[13px] outline-none placeholder:text-ink-3 focus:border-[color-mix(in_oklab,var(--series-1)_55%,transparent)] focus:ring-4 focus:ring-[color-mix(in_oklab,var(--series-1)_14%,transparent)]"
              />
              {error && <span className="text-xs text-[var(--series-8)]">{error}</span>}
            </label>
            <a
              href={NEW_TOKEN_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-ink-2 hover:text-ink"
            >
              Create a fine-grained token
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <p className="text-xs leading-relaxed text-ink-3">
              Public repos need no permissions. The token stays in this browser and is sent only to
              api.github.com.
            </p>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{token ? "Done" : "Cancel"}</Button>
          {!token && (
            <Button variant="primary" type="submit" disabled={!value.trim() || checking}>
              {checking ? "Checking…" : "Save token"}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}

export const describeRateLimit = (rateLimit: RateLimit) =>
  `${formatFull(rateLimit.remaining)} of ${formatFull(rateLimit.limit)} GitHub requests left`;
