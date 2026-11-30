import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Serves the Vercel function in `vite dev`. */
const api: Plugin = {
  name: "kirby-api",
  configureServer(server) {
    server.middlewares.use("/api/repo", async (req, res, next) => {
      try {
        const { GET } = await server.ssrLoadModule("/api/repo.ts");
        const url = new URL(req.originalUrl ?? "/", "http://localhost");
        const response: Response = await GET(new Request(url));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch (error) {
        next(error);
      }
    });
  },
};

export default defineConfig({ plugins: [react(), tailwindcss(), api] });
