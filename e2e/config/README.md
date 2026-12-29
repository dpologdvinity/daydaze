# e2e/config

Playwright configs for the browser suites in `e2e/`.

- `playwright.config.ts`: main client suite (sharded in CI via
  `scripts/shard.ts`); the base the other configs extend.
- `playwright.local.config.ts`: full Chromium against an already running dev
  server, for machines where the headless shell segfaults (`PORT`, `PW_GREP`).
- `playwright.minigames.config.ts`: the 2D minigames suite (`MINIGAMES_PORT`).
- `playwright.online.config.ts`: two players against a local Worker with a
  throwaway D1 (`WORKER_PORT`); slow.
- `playwright.sw.config.ts`: service worker tests against `vite preview` of a
  fresh build, since the worker registers only in production builds.

Run through the `npm run test:e2e*` scripts listed in the root `AGENTS.md`.
