import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { LIGHT } from "./palette";

test("the light palette matches index.css's :root", () => {
  const css = readFileSync("src/index.css", "utf8");
  const root = /:root \{([^}]*)\}/.exec(css)?.[1] ?? "";
  const vars = Object.fromEntries(
    [...root.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value!.trim()]),
  );
  expect({ page: vars.page, ink: vars.ink, ink3: vars["ink-3"] }).toEqual({
    page: LIGHT.page,
    ink: LIGHT.ink,
    ink3: LIGHT.ink3,
  });
  const series = Object.keys(vars)
    .filter((name) => name.startsWith("series-"))
    .map((name) => vars[name]);
  expect(series).toEqual(LIGHT.series);
});
