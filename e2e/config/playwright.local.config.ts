// Local Playwright config for machines where the headless shell segfaults:
// runs full Chromium (channel "chromium") against an already-running dev
// server, so there is no webServer block. Environment: PORT (default 5195) and
// PW_GREP (title regex). No retries, so a failure is reported at once.
import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config.ts";
const PORT = Number(process.env.PORT ?? 5195);
const grep = process.env.PW_GREP ? new RegExp(process.env.PW_GREP) : undefined;
// drop the base's webServer: the dev server is started by hand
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
