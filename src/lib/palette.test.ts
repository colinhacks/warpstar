import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DARK, LIGHT, NIGHT_SERIES, type Palette } from "./palette";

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
  ink2: vars["ink-2"],
  ink3: vars["ink-3"],
  ink4: vars["ink-4"],
  series: Object.keys(vars)
    .filter((name) => name.startsWith("series-"))
    .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)))
    .map((name) => vars[name]),
});

test("the light palette matches index.css's :root", () => {
  const { dark, ...light } = LIGHT;
  expect(dark).toBe(false);
  expect(palette(block(":root"))).toEqual<Omit<Palette, "dark">>(light);
});

test("the dark palette matches index.css's dark theme over :root", () => {
  const { dark, ...rest } = DARK;
  expect(dark).toBe(true);
  expect(palette({ ...block(":root"), ...block(':root[data-theme="dark"]') })).toEqual<
    Omit<Palette, "dark">
  >(rest);
});

test("the night sky's colors match index.css's night sky", () => {
  expect(palette(block('[data-sky="night"]')).series).toEqual(NIGHT_SERIES);
});
