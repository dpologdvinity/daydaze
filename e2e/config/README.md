# e2e/config

Playwright configs for the browser suites in `e2e/`. Each config selects its
own spec files (`testMatch`) and starts its own server, so each npm command
runs only its suite.

| File                             | Suite and server                                                                                                                                         | Environment variables                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `playwright.config.ts`           | Main client suite (`CLIENT_SPECS`); Vite dev server; sharded in CI via `scripts/shard.ts`; the base the other configs extend                             | `PORT` (5195), `PW_GREP`, `SHARD`, `TOTAL_SHARDS`, `TEST_MAP_DIR` |
| `playwright.local.config.ts`     | Same suite with full Chromium against an already running dev server, for machines where the headless shell segfaults                                     | `PORT`, `PW_GREP`                                                 |
| `playwright.minigames.config.ts` | 2D minigames (`minigames.spec.ts`) on `/minigames.html`, desktop and phone projects                                                                      | `MINIGAMES_PORT` (5296)                                           |
| `playwright.online.config.ts`    | Two players against a local Worker with a throwaway D1 (`online.spec.ts`); slow, one worker; exports `persist`, the state directory the teardown deletes | `PORT` (5197), `WORKER_PORT` (8798)                               |
| `playwright.sw.config.ts`        | Service worker tests (`sw.spec.ts`) against `vite preview` of a fresh build, since the worker registers only in production builds                        | `PORT` (5198)                                                     |

Run them through the `npm run test:e2e*` scripts listed in the root `AGENTS.md`.
