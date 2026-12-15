import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config.ts";

// Local Playwright config for machines where the headless shell segfaults:
// runs full Chromium against an already-running dev server.
const PORT = Number(process.env.PORT ?? 5195);
const grep = process.env.PW_GREP ? new RegExp(process.env.PW_GREP) : undefined;
const { webServer: _webServer, ...rest } = baseConfig;

export default defineConfig({
  ...rest,
  ...(grep ? { grep } : {}),
  retries: 0,
  use: {
    ...rest.use,
    channel: "chromium",
    baseURL: `http://localhost:${PORT}`,
  },
});
