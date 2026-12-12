import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PALETTES, THEMES, type Palette } from "./palette";

const css = readFileSync("src/index.css", "utf8");
const body = (selector: string) =>
  new RegExp(`${selector.replace(/[[\]]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
const block = (selector: string) =>
  Object.fromEntries(
    [...body(selector).matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name,
      value!.trim(),
    ]),
  );
const palette = (vars: Record<string, string>): Omit<Palette, "dark"> => ({
  page: vars.page!,
  ink: vars.ink!,
  ink2: vars["ink-2"]!,
  ink3: vars["ink-3"]!,
  ink4: vars["ink-4"]!,
  series: Object.keys(vars)
    .filter((name) => name.startsWith("series-"))
    .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)))
    .map((name) => vars[name]!),
  // A plain page's sky is the page's color all the way down.
  sky: [vars["sky-top"], vars["sky-mid"], vars["sky-bottom"]].every((c) => c === vars.page)
    ? null
    : { top: vars["sky-top"]!, mid: vars["sky-mid"]!, bottom: vars["sky-bottom"]! },
});

test.each(THEMES)("the %s palette matches index.css", (theme) => {
  const selector = theme === "sunny" ? ":root" : `:root[data-theme="${theme}"]`;
  const vars = { ...block(":root"), ...block(selector) };
  const { dark, ...rest } = PALETTES[theme];
  expect(dark).toBe(body(selector).includes("color-scheme: dark"));
  expect(palette(vars)).toEqual(rest);
});

test("index.html colors the browser's chrome as the theme module does", () => {
  const html = readFileSync("index.html", "utf8");
  const chrome = /var chrome = (\{[^}]*\});/.exec(html)?.[1] ?? "";
  expect(JSON.parse(chrome.replace(/(\w+):/g, '"$1":'))).toEqual(
    Object.fromEntries(THEMES.map((t) => [t, PALETTES[t].sky?.top ?? PALETTES[t].page])),
  );
});
