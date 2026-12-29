// Playwright config for the 2D minigames browser test suite
// (minigames.spec.ts, served from /minigames.html). Runs once per project:
// "desktop" and a touch-enabled "mobile" phone viewport. Unlike the client
// suite it needs no WebGL, so no SwiftShader flags and a 60 s test timeout.
import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

const repoRoot = resolve(import.meta.dirname, "../..");

// Override only when another worktree's server already holds 5296.
const port = Number(process.env.MINIGAMES_PORT ?? 5296);

export default defineConfig({
  testDir: "..",
  testMatch: "minigames.spec.ts",
  timeout: 60_000,
  fullyParallel: true,
  workers: 2,
  // CI retries a failed test once; a pass on the retry is reported as flaky, not green
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  // kept out of the repo, but this fixed path is shared by every worktree, so
  // two runs at once overwrite each other's traces and diagnostics
  outputDir: "/tmp/daydaze-minigames-test-results",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { browserName: "chromium", viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    cwd: repoRoot,
    url: `http://localhost:${port}/minigames.html`,
    reuseExistingServer: false,
  },
});
