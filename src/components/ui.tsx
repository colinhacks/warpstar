import { useId } from "react";

export const cx = (...classes: Array<string | false | null | undefined>) =>
  classes.filter(Boolean).join(" ");

/** Yellow star on a pink tile (matches `public/favicon.svg`). */
export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  const tileId = `${id}-tile`;
  const starId = `${id}-star`;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={tileId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff68aa" />
          <stop offset="1" stopColor="#dc5290" />
        </linearGradient>
        <linearGradient id={starId} x1="20" y1="10" x2="44" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffe761" />
          <stop offset="1" stopColor="#f2c418" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="16" fill={`url(#${tileId})`} />
      <path
        d="M32.55,15.7 Q34.35,12.82 35.52,16.02 L38.77,24.9 Q39.49,26.88 41.53,27.39 L50.71,29.69 Q54.01,30.52 51.33,32.62 L43.88,38.46 Q42.23,39.76 42.37,41.85 L43.02,51.29 Q43.25,54.69 40.43,52.79 L32.57,47.51 Q30.83,46.34 28.88,47.12 L20.1,50.65 Q16.94,51.92 17.88,48.65 L20.47,39.55 Q21.04,37.53 19.7,35.92 L13.63,28.66 Q11.45,26.05 14.84,25.92 L24.3,25.58 Q26.4,25.5 27.52,23.72 Z"
        fill="#b5336f"
        opacity="0.34"
      />
      <path
        d="M32.55,13 Q34.35,10.12 35.52,13.32 L38.77,22.2 Q39.49,24.18 41.53,24.69 L50.71,26.99 Q54.01,27.82 51.33,29.92 L43.88,35.76 Q42.23,37.06 42.37,39.15 L43.02,48.59 Q43.25,51.99 40.43,50.09 L32.57,44.81 Q30.83,43.64 28.88,44.42 L20.1,47.95 Q16.94,49.22 17.88,45.95 L20.47,36.85 Q21.04,34.83 19.7,33.22 L13.63,25.96 Q11.45,23.35 14.84,23.22 L24.3,22.88 Q26.4,22.8 27.52,21.02 Z"
        fill={`url(#${starId})`}
      />
    </svg>
  );
}

export function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function CrossIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 8 8" width="8" height="8" className={className} aria-hidden="true">
      <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** GitHub's star outline (Octicons `star-16`). */
export function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" fill="currentColor">
      <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z" />
    </svg>
  );
}
