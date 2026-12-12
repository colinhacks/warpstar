import { existsSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { configDefaults } from "vitest/config";

// `API_PROXY=https://warpstar.dev pnpm dev` sends `/api` to that deployment instead, for a checkout
// with no credentials of its own, whose GitHub calls would soon be rate limited. Sign-in doesn't work
// through it: GitHub sends the visitor back to that deployment.
const API_PROXY = process.env.API_PROXY;

/** Serves the Vercel functions in `api/` during `vite dev`, one file per path, as Vercel does. */
const api: Plugin = {
  name: "kirby-api",
  configureServer(server) {
    // Vercel hands its functions every variable in process.env, and `vercel env pull .env.local`
    // writes them for development, but Vite loads `.env*` files only into import.meta.env. The
    // shell's own variables win.
    const { mode, envDir, root } = server.config;
    for (const [key, value] of Object.entries(loadEnv(mode, envDir || root, ""))) {
      process.env[key] ??= value;
    }
    if (API_PROXY) {
      return;
    }
    server.middlewares.use("/api", async (req, res, next) => {
      const url = new URL(req.originalUrl ?? "/", `http://${req.headers.host}`);
      // Like Vercel: one function per file, and none for helpers starting with "_".
      const file = `${url.pathname}.ts`;
      if (/\/_|\.test\.ts$/.test(file) || !existsSync(`${server.config.root}${file}`)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
      try {
        const route = await server.ssrLoadModule(file);
        const handler = route[req.method ?? "GET"];
        if (typeof handler !== "function") {
          return next();
        }
        const chunks: Buffer[] = [];
        if (req.method !== "GET" && req.method !== "HEAD") {
          for await (const chunk of req) {
            chunks.push(chunk as Buffer);
          }
        }
        const response: Response = await handler(
          new Request(url, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
          }),
        );
        if (!res.destroyed) {
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        }
      } catch (error) {
        // The browser cancelled the request (a removed repo, or React's double mount in dev).
        if (!req.destroyed) {
          next(error);
        }
      }
    });
  },
};

// The commit in the page's preview image URL, as `api/page.ts` puts it in a link's (see there).
process.env.VITE_CARD_VERSION = (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7);

export default defineConfig({
  plugins: [react(), tailwindcss(), api],
  server: API_PROXY ? { proxy: { "/api": { target: API_PROXY, changeOrigin: true } } } : {},
  // Frizz threads' worktrees sit in `.frizz/`, each with its own copy of the tests.
  test: { exclude: [...configDefaults.exclude, ".frizz/**"] },
});
