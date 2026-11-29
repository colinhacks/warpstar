import { useEffect, useState } from "react";
import { getTheme, setTheme, type Theme } from "../lib/storage";

const apply = (theme: Theme) => document.documentElement.classList.toggle("dark", theme === "dark");

/** The color theme: the visitor's pick if they made one, the system's otherwise. */
export const useTheme = (): [Theme, () => void] => {
  const [theme, set] = useState<Theme>(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = (event: MediaQueryListEvent) => {
      if (!getTheme()) {
        const next = event.matches ? "dark" : "light";
        apply(next);
        set(next);
      }
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    apply(next);
    setTheme(next);
    set(next);
  };

  return [theme, toggle];
};
