import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, type Connect, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Serves the Vercel function at /api/repo in `vite dev` and `vite preview`.
const api = (): Plugin => {
  let server: ViteDevServer | undefined;
  const handler =
    (load: () => Promise<{ GET: (request: Request) => Promise<Response> }>) =>
    async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
      if (!req.url?.startsWith("/api/repo")) {
        return next();
      }
      try {
        const { GET } = await load();
        const response = await GET(new Request(new URL(req.url, "http://localhost")));
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        next(error);
      }
    };
  return {
    name: "kirby-api",
    configureServer(dev) {
      server = dev;
      dev.middlewares.use(handler(() => server!.ssrLoadModule("/api/repo.ts") as never));
    },
    async configurePreviewServer(preview) {
      const { createServer } = await import("vite");
      const ssr = await createServer({ configFile: false, server: { middlewareMode: true } });
      preview.middlewares.use(handler(() => ssr.ssrLoadModule("/api/repo.ts") as never));
    },
  };
};

export default defineConfig({
  plugins: [react(), tailwindcss(), api()],
  server: { port: 5173 },
});
