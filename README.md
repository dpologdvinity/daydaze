# Daydaze

[![ci](https://github.com/dpologdvinity/daydaze/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/ci.yml)
[![browser tests](https://github.com/dpologdvinity/daydaze/actions/workflows/playwright.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/playwright.yml)
[![online tests](https://github.com/dpologdvinity/daydaze/actions/workflows/online-test.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/online-test.yml)
[![service worker tests](https://github.com/dpologdvinity/daydaze/actions/workflows/sw-test.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/sw-test.yml)
[![nightly browser tests](https://github.com/dpologdvinity/daydaze/actions/workflows/playwright.yml/badge.svg?branch=main&event=schedule)](https://github.com/dpologdvinity/daydaze/actions/workflows/playwright.yml?query=event%3Aschedule)
[![nightly online tests](https://github.com/dpologdvinity/daydaze/actions/workflows/nightly-online.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/nightly-online.yml)

[![codecov](https://codecov.io/gh/dpologdvinity/daydaze/graph/badge.svg?token=0LJ7TMBRFO)](https://codecov.io/gh/dpologdvinity/daydaze)
[![CodeFactor](https://www.codefactor.io/repository/github/dpologdvinity/daydaze/badge)](https://www.codefactor.io/repository/github/dpologdvinity/daydaze)
[![Codacy Badge](https://app.codacy.com/project/badge/Grade/db1595288b3a406c8d0c54c93c9b9d41)](https://app.codacy.com/gh/dpologdvinity/daydaze/dashboard?utm_source=gh&utm_medium=referral&utm_content=&utm_campaign=Badge_grade)
[![actionlint](https://github.com/dpologdvinity/daydaze/actions/workflows/actionlint.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/actionlint.yml)

[![codeql](https://github.com/dpologdvinity/daydaze/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/codeql.yml)
[![gitleaks](https://github.com/dpologdvinity/daydaze/actions/workflows/gitleaks.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/gitleaks.yml)
[![outdated dependencies](https://img.shields.io/github/issues-pr/dpologdvinity/daydaze/dependencies?label=outdated%20dependencies)](https://github.com/dpologdvinity/daydaze/pulls?q=is%3Apr+is%3Aopen+label%3Adependencies)

[![open bugs](https://img.shields.io/github/issues-search/dpologdvinity/daydaze?query=is%3Aissue%20is%3Aopen%20label%3Abug&label=open%20bugs)](https://github.com/dpologdvinity/daydaze/issues?q=is%3Aissue+is%3Aopen+label%3Abug)
[![last commit](https://img.shields.io/github/last-commit/dpologdvinity/daydaze)](https://github.com/dpologdvinity/daydaze/commits/main)
[![commit activity](https://img.shields.io/github/commit-activity/m/dpologdvinity/daydaze)](https://github.com/dpologdvinity/daydaze/pulse)
[![link check](https://github.com/dpologdvinity/daydaze/actions/workflows/link-check.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/link-check.yml)
[![HitCount](https://hits.dwyl.com/dpologdvinity/daydaze.svg)](https://hits.dwyl.com/dpologdvinity/daydaze)

![Node 24.15.0+](https://img.shields.io/badge/node-%3E%3D24.15.0-339933?logo=node.js&logoColor=white)
[![node minimum](https://github.com/dpologdvinity/daydaze/actions/workflows/node-min.yml/badge.svg?branch=main)](https://github.com/dpologdvinity/daydaze/actions/workflows/node-min.yml)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)

A multiplayer open-city game for adults: GTA-style city life meets IMVU-style
dress-up. Drive the city, get into trouble, dress up a doll avatar, hang out
in neon lounges and clubs, and play minigames with friends.

Not intended for children.

## What's in it

- **A night city** of eight neighborhoods, streamed in chunks, with traffic,
  doors into about 65 rooms, fireworks over the beach and a Pride parade on
  the boardwalk. Drive your own car (12 models, wraps, rims, underglow,
  tint, a horn, a radio and headlights), fill up at gas stations.
- **Places**: clubs and bars (Pulse, The Skylark, Sugar Rush, Bassline,
  Karaoke Loft, La Noche, Player 2, a speakeasy), restaurants, shops and the
  Starlight Galleria, a zoo, an aquarium, a water park, an amusement park,
  a speedway, sports venues, a marina, your apartment and a jail.
- **Games**, each with prizes, personal bests and daily challenges: bowling,
  tennis, mini golf, skate, surfing, Skee-Ball, curling, fishing, laser tag,
  paintball, races, counter games (ramen, sushi, boba, halo-halo, a Filipino
  cook-off), a karaoke rhythm game, cliff dives, a speed slide, beach and
  pool volleyball, a haunted house escape, the Midway and arcade cabinets.
- **A semi-realistic 3D doll** built in Blender, with a face and body closet,
  outfits, shoes, piercings, jewelry (earrings, necklaces, rings, bracelets,
  watches and anklets in four metals and nine stones; headbands, tiaras,
  claw clips, bows, scrunchies and clips on every hairstyle; nine glasses
  frames in ten colors with clear, tinted, fade or mirrored lenses), bags
  on the shoulder or carried in a closed hand (a clutch, a tote, a briefcase,
  a duffel and more), eight belts and five scarves in any color, makeup,
  walk styles,
  dances and pronouns.
- **Online** (guests and accounts with cloud saves, shared rooms, chat with
  a strict filter option, friends, block, mute and report, Crazy Eights,
  couple emotes like hugs and slow dances, cook-offs) on a Cloudflare Worker
  with Durable Objects and D1. It's behind `?online=1` and not deployed yet.

All music and sound is synthesized in the browser. NPC lines are handwritten.

## Screenshots

Taken on GitHub's runners (CPU-rendered, low tier) from `main` on
2026-12-14, after the rebuilt city merged, with `gh workflow run screenshots.yml`; every shot is listed in
`scripts/screenshots.ts`, and more live in [`docs/screenshots/`](docs/screenshots/).
The [latest screenshots of every room and door](https://github.com/dpologdvinity/daydaze/tree/screenshots/main)
are retaken on each push to `main` that changes the game.

|                                                                                                                         |                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Downtown from above: blocks of brick and glass towers](docs/screenshots/city-day-overview.png)                        | ![Beachside: a custard stand on the boardwalk](docs/screenshots/city-boardwalk.png)                       |
| The city from above                                                                                                     | The boardwalk at Beachside                                                                                |
| ![The Amusement Park at night: coaster, carousel and Ferris wheel in neon](docs/screenshots/amusement-park-coaster.png) | ![Karaoke Loft: singers on stage and the songbook](docs/screenshots/karaoke-songbook.png)                 |
| The Amusement Park                                                                                                      | Karaoke Loft and its rhythm game                                                                          |
| ![The Water Park: the dive tower, loungers and umbrellas](docs/screenshots/water-park-slide.png)                        | ![Uptown Aquarium: the seal show](docs/screenshots/aquarium-reefwall.png)                                 |
| The Water Park                                                                                                          | Uptown Aquarium's seal show                                                                               |
| ![Your apartment: furniture placed on the decorating grid](docs/screenshots/apartment.png)                              | ![The Speedway: the grid, pit lane and stands](docs/screenshots/speedway-grid.png)                        |
| Decorating your apartment                                                                                               | The Speedway                                                                                              |
| ![The action dock at the El stairs with More actions open](docs/screenshots/hud-el-more.png)                            | ![Zoomed in: a front portrait of the doll's face](docs/screenshots/zoom-room.png)                         |
| One action pill and a More menu                                                                                         | Zoom in for a portrait                                                                                    |
| ![A Nightlife Row sidewalk: the lit doorway of The Velvet Room at dusk](docs/screenshots/tour-spot-velvet-room.png)     | ![Inside The Velvet Room: the bar, bottles and a neon sign](docs/screenshots/walkin-velvet-room-02.png)   |
| Walk in from the sidewalk                                                                                               | Inside, with no loading screen                                                                            |
| ![Downtown by day: brick and glass blocks seen from the El](docs/screenshots/downtown-facades-00.png)                   | ![Little Manila: Point and Eat Kitchen on a brick street](docs/screenshots/little-manila-food-row-00.png) |
| Downtown facades by day                                                                                                 | Little Manila's food row                                                                                  |
| ![Nightlife Row at night: neon signs over parked cars](docs/screenshots/nightlife-row-01.png)                           | ![The Marquise Rooftop: umbrellas and a hot tub at sunset](docs/screenshots/tour-room-hotel-rooftop.png)  |
| Nightlife Row at night                                                                                                  | The Marquise Rooftop                                                                                      |
| ![The Starlight Yacht Party: a deck with a DJ and white sofas](docs/screenshots/tour-room-yacht.png)                    | ![Starlight Galleria: a fountain and shop fronts](docs/screenshots/tour-room-galleria.png)                |
| The Starlight Yacht Party                                                                                               | Starlight Galleria                                                                                        |
| ![Starboard Marina: boats at the dock under city lights](docs/screenshots/tour-room-marina.png)                         | ![The Lune Tasting Room: a piano and wine racks](docs/screenshots/tour-room-lune.png)                     |
| Starboard Marina                                                                                                        | The Lune Tasting Room                                                                                     |

Latest progress (2026-11-14): `main`'s CI is green again. The first load is
568 KB of its 600 KB budget, and `npm run verify` now enforces it. Keyboard and
portrait zoom shipped, and the dock now folds its actions into one pill. The
running log is
[`docs/plans/2026-10-23-next-steps.md`](docs/plans/2026-10-23-next-steps.md);
next up is [`docs/plans/2026-11-14-next.md`](docs/plans/2026-11-14-next.md).

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): how the code is laid out and fits
  together.
- [docs/VISION.md](docs/VISION.md): the product, audience and tone.
- [docs/plans/2026-10-23-next-steps.md](docs/plans/2026-10-23-next-steps.md):
  what's done and what's next.
- [docs/guides/security.md](docs/guides/security.md): threat model and known gaps.
- [docs/guides/deploy.md](docs/guides/deploy.md): deploying the Worker.
- [CONTRIBUTING.md](CONTRIBUTING.md): local workflow, checks, commit and
  pull request conventions.
- [docs/guides/dev-tools.md](docs/guides/dev-tools.md): the in-game dev panel (press
  `` ` `` in `npm run dev`), console handles and every URL flag.
- [CHANGELOG.md](CHANGELOG.md): what changed, newest first.
- [docs/README.md](docs/README.md): an index of everything under `docs/`.
- `docs/specs/`: design specs.
- [docs/agents/](docs/agents/README.md): how the game is built with
  parallel AI coding agents (workflow, agent brief, merge scripts, the
  owner's rules and why).

## Asset folders

| Folder          | What lives here                                                                            |
| --------------- | ------------------------------------------------------------------------------------------ |
| `public/`       | Exported runtime files (`.glb`, `.png`, `.ogg`, `.woff2`) served to the browser at `/`.    |
| `art/`          | Source files (Blender scripts, recipes, build tools) used to generate assets in `public/`. |
| `assets/`       | Shared raw/reference assets used by scripts and tooling.                                   |
| `local-assets/` | Local-only downloaded assets kept out of the browser bundle.                               |
| `archive/`      | Historical files kept for reference (see PRs removing unused prototypes).                  |

## CI

GitHub Actions, in `.github/workflows/`:

| Workflow           | When                                                        | What                                                                                                                                   |
| ------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`           | push and pull request to `main`, `v*` tags                  | install (cached), lint, format and type checks, unit tests with coverage, the production build and perf budget; a tag drafts a release |
| `playwright.yml`   | push and pull request to `main`, by hand                    | `npm run verify`, then the client browser tests in four shards and the minigames suite                                                 |
| `verify.yml`       | push to `feat/**`, `fix/**`, `perf/**`, `ci/**`             | `npm run verify`, so branches are checked before they merge                                                                            |
| `browser-test.yml` | by hand, `-f grep="<title>"`                                | the Playwright tests whose titles match                                                                                                |
| `screenshots.yml`  | push to `main` (game files), by hand, `-f shots="<tokens>"` | screenshots in shards, as an artifact and a gallery folder on the `screenshots` branch                                                 |
| `profile.yml`      | push to `perf/smooth`, by hand                              | a performance profile                                                                                                                  |
| `codeql.yml`       | push and pull request to `main`, weekly                     | CodeQL security scanning of the TypeScript and the workflows; findings in the Security tab                                             |
| `deploy.yml`       | by hand, owner-approved                                     | the Cloudflare deploy                                                                                                                  |

## Develop

Requires Node.js 24.15.0 or newer (`.nvmrc` pins 26).

```bash
npm install
npm run dev               # client at http://localhost:5173
npm run lint              # ESLint (TypeScript and React hooks rules)
npm run lint:md          # markdownlint-cli2 over the Markdown docs
npm test                  # unit tests (game rules, protocol, server)
npm run test:coverage     # the same, with a coverage report in coverage/ and coverage minimums enforced
npm run typecheck         # strict TypeScript, including the Worker
npm run verify            # lint, tests, typecheck, format check, build, perf budget
npm run test:e2e:client   # Playwright browser tests (slow: software WebGL)
npm run test:e2e:online   # two browsers against a local Worker
npm run test:e2e:sw       # the service worker on a production build
npm run smoke:server      # the server end to end
```

In development, press `` ` `` for the dev panel: FPS and draw calls,
wireframe, a free camera, jumps to any room, game or event, a live clock, an
object inspector and more. See [docs/guides/dev-tools.md](docs/guides/dev-tools.md).

URL flags: `?quality=low|high|ultra` forces a quality tier, `?still=1` renders a
few frames and stops (for screenshots), `?debug=1` shows room jump buttons,
`?online=1` turns on online play, `?timescale=0.1` slows game time for frame
strips. The full list is in [docs/guides/dev-tools.md](docs/guides/dev-tools.md#url-flags).

### Online locally

```bash
npx wrangler d1 migrations apply DB --local --config server/wrangler.jsonc
npm run dev:server        # builds, then wrangler dev on port 8787
npm run dev               # in another terminal; Vite proxies /api and /ws
```

Then open `http://localhost:5173/?online=1`.

## Contributing [![contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg?style=flat)](https://github.com/dpologdvinity/daydaze/issues)

See [CONTRIBUTING.md](CONTRIBUTING.md). In short:

- Keep rules in `src/game` (pure, tested) and drawing in `src/client`.
- Add or update tests with every change; for a bug, write the failing test
  first. Run `npm run verify` and the browser tests for what you touched.
- Every file starts with a comment saying what it's for; exported functions
  and components have docstrings.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/),
  small and focused: `feat(net): add room copy directory`.
- Validate anything from the network or `localStorage` before use. Keep the
  18+ venues behind the age gate.

## License

Copyright (c) 2026 Kaitlyn Bassford. All rights reserved. The source is public
to read, not to reuse; see [LICENSE](LICENSE). Third-party assets keep their own
licenses ([docs/assets.md](docs/assets.md)).
