// Vite config for the client (`npm run dev`, `build`, `preview`). Two HTML entry
// points (the game and the minigames page), the dev-only appearance lab plugin,
// and a dev proxy to the local Worker so online play (`?online=1`) is same-origin.
// See AGENTS.md "Online" for how the Worker is started.
import { appearanceLabPlugin } from "./scripts/appearance/appearance-lab-plugin.ts";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// This checkout's own worktrees folder. A glob like "**/.worktrees/**" would
// also match every file when the server runs inside a worktree, and HMR there
// would silently stop.
const worktrees = fileURLToPath(new URL("./.worktrees/", import.meta.url));

// Port of the local Worker (`npm run dev:server`); override when 8787 is taken.
const workerPort = process.env.WORKER_PORT ?? "8787";

// `npm run dev -- --port <n>` overrides the default port.
export default defineConfig({
  plugins: [react(), appearanceLabPlugin()],
  // worktrees share node_modules (a symlink), so two dev servers fight over
  // its .vite dependency cache: `VITE_CACHE_DIR=/tmp/vite-<port>` gives one its own
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite",
  // build stamp (base-36 time) that names the service worker's cache so each
  // build gets its own; replaced at compile time in src/client/serviceWorker.ts
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  server: {
    port: 5173,
    // online play in development: `npm run dev:server` runs the Worker on
    // 8787 (WORKER_PORT if that's taken); proxying keeps its cookie and
    // sockets on this origin
    proxy: {
      "/api": `http://127.0.0.1:${workerPort}`,
      "/ws": { target: `ws://127.0.0.1:${workerPort}`, ws: true },
    },
    // Do not watch .worktrees/ (agents edit there; it would reload the open
    // game), test output, or docs (not part of the app).
    watch: {
      ignored: [
        (path: string) => path.startsWith(worktrees),
        "**/test-results/**",
        "**/docs/**",
      ],
    },
  },
  // Only scan the real entry points for dependencies, not worktree copies.
  optimizeDeps: { entries: ["index.html", "minigames.html"] },
  build: {
    // shortcut: three.js, R3F and drei ship as one ~1.4 MB chunk; code-split
    // when the client gets lazy-loaded minigames (the second HTML entry below
    // is a separate page, not a lazy chunk).
    chunkSizeWarningLimit: 1600,
    // Rolldown-backed Vite: one bundle per HTML page.
    rolldownOptions: {
      input: { index: "index.html", minigames: "minigames.html" },
    },
  },
});
