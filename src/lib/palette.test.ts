import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DARK, LIGHT, type Palette } from "./palette";

const css = readFileSync("src/index.css", "utf8");
const block = (selector: string) => {
  const body =
    new RegExp(`${selector.replace(/[[\]]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value!.trim()]),
  );
};
const palette = (vars: Record<string, string>) => ({
  page: vars.page,
  ink: vars.ink,
  ink3: vars["ink-3"],
  series: Object.keys(vars)
    .filter((name) => name.startsWith("series-"))
    .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)))
    .map((name) => vars[name]),
});

test("the light palette matches index.css's :root", () => {
  expect(palette(block(":root"))).toEqual<Palette>(LIGHT);
});

test("the dark palette matches index.css's dark theme over :root", () => {
  expect(palette({ ...block(":root"), ...block(':root[data-theme="dark"]') })).toEqual<Palette>(
    DARK,
  );
});
