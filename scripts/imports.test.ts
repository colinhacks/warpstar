// Scripts run under plain Node, which can't follow the `.js` specifiers the functions use for their
// `.ts` siblings (only Vercel's bundler maps them). Every relative module a script imports must load
// there, so this imports each one in a plain Node process.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";

const scripts = readdirSync("scripts").filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
const imports = scripts.flatMap((script) =>
  [
    ...readFileSync(join("scripts", script), "utf8").matchAll(
      /^import (?!type )[^;]*? from "(\.{1,2}\/[^"]+)";/gm,
    ),
  ].map(
    ([, specifier]) => [script, resolve(dirname(join("scripts", script)), specifier!)] as const,
  ),
);

test.each(imports)("%s's import of %s loads under plain Node", (_, path) => {
  expect(() =>
    execFileSync(
      process.execPath,
      ["--input-type=module", "-e", `await import(${JSON.stringify(path)})`],
      {
        env: { ...process.env, NODE_COMPAT: undefined },
        stdio: "pipe",
      },
    ),
  ).not.toThrow();
});
