/**
 * The themes' colors from `src/index.css`, for drawing where no stylesheet reaches: the link-preview
 * image (always light) and the PNG download (in the page's theme). `palette.test.ts` checks them
 * against the stylesheet, which stays the source of truth.
 */
export const LIGHT = {
  page: "#ffffff",
  ink: "#18181b",
  ink3: "#8a8a93",
  series: ["#dd4528", "#28a3dd", "#e0b30b", "#ed84b5", "#4ab74e", "#9179c0", "#8e6d5a", "#f19839"],
};

/** The dark theme, which keeps the light theme's last four series colors. */
export const DARK: Palette = {
  page: "#141415",
  ink: "#e6e6e8",
  ink3: "#75757e",
  series: ["#f0603f", "#3fb2ee", "#eec12a", "#f293c1", "#4ab74e", "#9179c0", "#8e6d5a", "#f19839"],
};

export type Palette = typeof LIGHT;
export const PALETTES: Record<"light" | "dark", Palette> = { light: LIGHT, dark: DARK };
