// Vercel compiles a function file by file and runs it as plain ESM. Its tracer follows `./x.js` to a
// `.ts` sibling and nothing else: an extensionless `./x` loads in Vite and crashes on Vercel, and a
// `.tsx` component is left out of the function (so a component the functions render is a `.ts` file
// written with `createElement`). This walks every module a function reaches, `src/` included, and
// checks each relative import names a `.ts` file as `.js`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { expect, test } from "vitest";

const functions = readdirSync("api", { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && !/(^|\/)_/.test(f))
  .map((f) => resolve("api", f));

const IMPORT = /^(?:import|export) (?!type )[^;]*? from "(\.{1,2}\/[^"]+)";/gm;

const target = (from: string, specifier: string) => {
  const path = resolve(dirname(from), specifier);
  if (specifier.endsWith(".js")) {
    const ts = path.replace(/\.js$/, ".ts");
    return existsSync(ts) ? ts : existsSync(path) ? path : null;
  }
  return null;
};

const reached = new Map<string, Array<[string, string | null]>>();
const visit = (file: string) => {
  if (reached.has(file)) {
    return;
  }
  const imports = [...readFileSync(file, "utf8").matchAll(IMPORT)].map(
    ([, specifier]) => [specifier!, target(file, specifier!)] as [string, string | null],
  );
  reached.set(file, imports);
  for (const [, path] of imports) {
    if (path?.endsWith(".ts")) {
      visit(path);
    }
  }
};
functions.forEach(visit);

const cases = [...reached].flatMap(([file, imports]) =>
  imports.map(([specifier, path]) => [relative(".", file), specifier, path] as const),
);

test("the functions reach src/", () => {
  expect(cases.some(([file]) => file.startsWith(join("src", "")))).toBe(true);
});

test.each(cases)("%s imports %s by a name Vercel's runtime loads", (_, __, path) => {
  expect(path).not.toBeNull();
});
