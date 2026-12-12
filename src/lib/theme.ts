import { PALETTES, THEMES, type Theme } from "./palette.js";

// The page's theme: the one its link names, else the visitor's pick, kept in this browser, else the
// system's light or dark as Sunny or Midnight, followed as it changes. A pick, the visitor's own or the
// link's, travels in the page's link (src/lib/view.ts); the system's doesn't. index.html sets the
// theme the same way before the first paint, so the page never flashes another one.

const KEY = "warpstar:theme";
/** What the browser's own chrome takes: the top of the theme's sky. */
const chrome = (theme: Theme) => PALETTES[theme].sky?.top ?? PALETTES[theme].page;

const system = () => window.matchMedia("(prefers-color-scheme: dark)");

/** The visitor's pick, with one from before the themes, "light" or "dark", as Sunny or Midnight. */
export const storedTheme = (): Theme | null => {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light"
      ? "sunny"
      : value === "dark"
        ? "midnight"
        : (THEMES.find((t) => t === value) ?? null);
  } catch {
    return null;
  }
};

export const storeTheme = (theme: Theme) => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the pick lasts for this page, in its link.
  }
};

export const systemTheme = (): Theme => (system().matches ? "midnight" : "sunny");

export const subscribeSystemTheme = (listener: () => void) => {
  const media = system();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
};

/** Puts the page in `theme`. */
export const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", chrome(theme));
};
