// The page's light or dark theme: the visitor's pick, kept in this browser, else the system's, followed
// as it changes. index.html sets it before the first paint, so the page never flashes the other one.
export type Theme = "light" | "dark";

const KEY = "warpstar:theme";
/** The page colors, for the browser's own chrome. */
const PAGE: Record<Theme, string> = { light: "#ffffff", dark: "#141415" };

const system = () => window.matchMedia("(prefers-color-scheme: dark)");

const picked = (): Theme | null => {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
};

export const getTheme = (): Theme =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";

const listeners = new Set<() => void>();

const apply = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PAGE[theme]);
  listeners.forEach((listener) => listener());
};

export const setTheme = (theme: Theme) => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the pick lasts for this page only.
  }
  apply(theme);
};

export const subscribeTheme = (listener: () => void) => {
  listeners.add(listener);
  const onSystem = (event: MediaQueryListEvent) => {
    if (!picked()) {
      apply(event.matches ? "dark" : "light");
    }
  };
  const media = system();
  media.addEventListener("change", onSystem);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystem);
  };
};
