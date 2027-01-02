// Captures review screenshots of each room into docs/screenshots/.
// Needs a dev server: `npm run dev -- --port 5195 --strictPort`, then
// `node --experimental-strip-types scripts/shots/screenshots.ts <token...>`
// (`--matrix "<tokens>" <shards>` instead prints the workflow's shards).
// A token is a SHOTS name below, a raw query of client URL flags
// (`room=city&at=10,5&yaw=1.57&view=full`), or a preset (`all-rooms`,
// `all-spots`, `tour`); script-only params `name=`, `turn=N` and `w=&h=`
// shape a query. The language is in scripts/shots/shot-plan.ts. An unknown name
// or a bad token stops the run before any browser starts. With SHOT_STATS
// set, each shot appends its frames, draw calls, triangles and seconds as a
// JSON line to that file (the gallery's numbers). The hair-* and doll-* shots
// are the dev lineup page's (lineupShot below) and take the same tokens.
import { appendFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import {
  DEFAULT_FACE,
  DEFAULT_LOOK,
  DEFAULT_MAKEUP,
  encodeFace,
  encodeMakeup,
  LASHES,
  isMeshLash,
  type Face,
} from "../../src/game/avatar/look.ts";
import { GARMENTS } from "../../src/game/avatar/wardrobe.ts";
import { createDefaultSave, serializeSave } from "../../src/game/save.ts";
import { SEATS, homeSeats } from "../../src/game/seats.ts";
import { CHAT_GROUPS } from "../../src/game/city/crowd/chatGroups.ts";
import { MESHY_TWINS } from "../../src/game/city/street/meshyStreet.ts";
import { yawTowards } from "../../src/game/core/walk.ts";
import {
  FURNITURE_CATALOG,
  FURNITURE_IDS,
  placeFurniture,
  type Furniture,
} from "../../src/game/home/decor.ts";
import { pickableShots } from "./pr-shots.ts";
import { expandShots, shard, spotIds } from "./shot-plan.ts";
import { waitForFrames } from "../wait-for-frames.ts";

// `?debug=1` puts this on the page (src/client/world/reaction.ts).
declare global {
  interface Window {
    daydazeReact: (id: string) => void;
    /** In the city (src/client/city/traffic/Traffic.tsx). */
    daydazeStepOut: (ahead: number, dry?: boolean) => boolean;
    /** In the city (src/client/city/traffic/CarHits.tsx). */
    daydazeKnockWalker: (
      speed: number,
      pinCam?: boolean,
      dry?: boolean,
    ) => number | boolean;
  }
}

const BASE = process.env.BASE_URL ?? "http://localhost:5195";
// Populated in the browser-capture branch so `--matrix` runs without node_modules.
let expect: (typeof import("@playwright/test"))["expect"];
/** Waits for the street furniture models and street pieces (CityFurniture sets data-furniture, StreetPieces data-street). */
const furnitureReady = async (page: Page) => {
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector("canvas");
      return (
        canvas?.dataset.furniture === "ready" &&
        canvas.dataset.street === "ready" &&
        Number(canvas.dataset.frames) >= 6
      );
    },
    null,
    { timeout: 300_000 },
  );
};
/** Frame a street vendor after its actual instance is mounted. */
function streetFoodShot(
  name: string,
  quality: "low" | "high",
  at: string,
  cam: string,
  file: string | readonly string[] = "",
) {
  const files = typeof file === "string" ? (file ? [file] : []) : file;
  const models = files.map(
    (name) =>
      `meshy ${name}${quality === "low" && MESHY_TWINS.has(name) ? "-lo" : ""}`,
  );
  return {
    name,
    query: `room=city&quality=${quality}&time=12:00&at=${at}&cam=${cam}`,
    ...(quality === "high" ? { viewport: { width: 1024, height: 640 } } : {}),
    act: async (page: Page) => {
      await furnitureReady(page);
      await page.waitForFunction(
        (names) => {
          if (!names.length)
            return (
              document.querySelector("canvas")?.dataset.hotdogModel ===
              "imported"
            );
          const dd: unknown = Reflect.get(window, "__dd");
          if (!dd || typeof dd !== "object") return false;
          const scene: unknown = Reflect.get(dd, "scene");
          if (!scene || typeof scene !== "object") return false;
          const children: unknown = Reflect.get(scene, "children");
          return (
            Array.isArray(children) &&
            names.every((model) =>
              children.some(
                (child: unknown) =>
                  !!child &&
                  typeof child === "object" &&
                  Reflect.get(child, "name") === model &&
                  Number(Reflect.get(child, "count")) > 0,
              ),
            )
          );
        },
        models,
        { timeout: 300_000 },
      );
    },
  };
}
/** Waits for the offshore fleet's models (Fleet sets data-fleet) and the first frames. */
const fleetReady = async (page: Page) => {
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector("canvas");
      return (
        Number(canvas?.dataset.fleet) > 0 && Number(canvas?.dataset.frames) >= 6
      );
    },
    null,
    { timeout: 300_000 },
  );
};
/** Waits for the player's avatar to resolve its outfit, hair, and footwear. */
const avatarReady = async (page: Page) => {
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector("canvas");
      return (
        canvas?.dataset.avatar === "ready" && Number(canvas.dataset.frames) >= 6
      );
    },
    null,
    { timeout: 300_000 },
  );
};
/** Waits for the authored architecture, street furniture, and player avatar. */
const cityReady = async (page: Page) => {
  await furnitureReady(page);
  await avatarReady(page);
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector("canvas");
      return (
        canvas?.dataset.architecture === "ready" &&
        canvas.dataset.architectureMetal === "ready" &&
        (canvas.dataset.landmarkExpected ?? "")
          .split(",")
          .filter(Boolean)
          .every(
            (name) => canvas.getAttribute(`data-landmark-${name}`) === "ready",
          )
      );
    },
    null,
    { timeout: 300_000 },
  );
};
/** Waits for the parked cars' bodies to download and draw (ParkedCars sets data-parked-cars). */
const parkedCarsReady = async (page: Page) => {
  await page.waitForFunction(
    () => document.querySelector("canvas")?.dataset.parkedCars === "ready",
    null,
    { timeout: 300_000 },
  );
};
/** Waits for the street pieces: crosswalks, corners, manholes (StreetPieces sets data-street). */
const streetReady = async (page: Page) => {
  await page.waitForFunction(
    () => document.querySelector("canvas")?.dataset.street === "ready",
    null,
    { timeout: 300_000 },
  );
};
/** Waits for the architecture in any district, including skyline detail. */
const blocksReady = async (page: Page) => {
  await streetReady(page);
  await page.waitForFunction(
    () => {
      return document.querySelector("canvas")?.dataset.architecture === "ready";
    },
    null,
    { timeout: 300_000 },
  );
};
/**
 * Makes the page load as a first visit. An init script runs before the app
 * reads its save on the one navigation, so no reload is needed. (Rewriting
 * the save in the live page and then reloading raced the app's own save
 * writes, which could put `onboarded: true` back and leave the walkthrough
 * never shown: #844.) Added after the runner's own init script, so it wins.
 */
async function firstVisit(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const key = "daydaze-save-v1";
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    const save: Record<string, unknown> =
      typeof parsed === "object" && parsed !== null
        ? Object.fromEntries(Object.entries(parsed))
        : {};
    localStorage.setItem(key, JSON.stringify({ ...save, onboarded: false }));
  });
}

/** A shot with a saved pet: seeds the save, reloads and waits for the pet. */
function petShot(
  name: string,
  query: string,
  kind: string,
  petName: string,
): (typeof SHOTS)[number] {
  return {
    name,
    query,
    live: true,
    act: async (page) => {
      await page.evaluate(
        ([k, n]) => {
          localStorage.setItem(
            "daydaze-save-v1",
            JSON.stringify({
              pet: { kind: k, name: n, adoptedAt: 1, fedAt: Date.now() },
            }),
          );
        },
        [kind, petName],
      );
      await page.reload();
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        undefined,
        { timeout: 150_000 },
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.petClip !== undefined,
        undefined,
        { timeout: 150_000 },
      );
    },
  };
}

/** Every floor piece packed greedily onto the grid, front to the camera; the
 * pieces that no longer fit go to the next page. Used to check each model. */
function catalogPages(): Furniture[][] {
  let rest = FURNITURE_IDS.filter((id) => !FURNITURE_CATALOG[id].wall);
  const pages: Furniture[][] = [];
  while (rest.length > 0) {
    let items: Furniture[] = [];
    const left: typeof rest = [];
    for (const id of rest) {
      let placed = false;
      for (let r = 0; r < 6 && !placed; r++)
        for (let c = 0; c < 8 && !placed; c++) {
          const next = placeFurniture(items, id, [c, r], 0);
          if (next) {
            items = next;
            placed = true;
          }
        }
      if (!placed) left.push(id);
    }
    pages.push(items);
    rest = left;
  }
  return pages;
}

/** A furniture placement at grid cell (c, r) with an optional variant and rotation. */
const at = (
  id: Furniture["id"],
  c: number,
  r: number,
  variant = 0,
  rotation: Furniture["rotation"] = 0,
): Furniture =>
  variant > 0
    ? { id, cell: [c, r], rotation, variant }
    : { id, cell: [c, r], rotation };

/** A city shot with one online invite panel open: the store in
 * `src/client/net/<file>.ts` is filled directly, so no second player is needed. */
function inviteShot(
  name: string,
  file: string,
  store: string,
  state: string,
  panel: string,
) {
  return {
    name,
    query: "room=city&view=full&online=1",
    viewport: { width: 1280, height: 1000 },
    before: async (page: Page) => {
      await page.route("**/api/**", (route) =>
        route.fulfill({ status: 404, body: "{}" }),
      );
    },
    act: async (page: Page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      // a string, so the dynamic import of a client module stays untyped here
      await page.evaluate(
        `import("/src/client/net/${file}.ts").then((m) => { const who = { id: "u_" + "a".repeat(20), name: "Vela" }; m.${store}.set(${state}); })`,
      );
      await expect(page.getByRole("region", { name: panel })).toBeVisible({
        timeout: 60_000,
      });
    },
  };
}

/** Capture a real solo booth print in the current browser context. */
async function takeBoothPrint(page: Page) {
  await expect(page.getByRole("img", { name: "3D room view" })).toHaveAttribute(
    "data-frames",
    "10",
    { timeout: 240_000 },
  );
  await page
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Photo booth" });
  await dialog.getByRole("button", { name: "Take a solo photo" }).click();
  await dialog
    .getByRole("button", { name: "Ready for photo" })
    .click({ timeout: 120_000 });
  await expect(
    dialog.getByRole("img", { name: "Your instant print" }),
  ).toBeVisible({ timeout: 60_000 });
}

/** The adult grow station has both its mature and young plant visible. */
function growShot(name: string, quality: "low" | "high", cam: string) {
  return {
    name,
    query: `room=apartment&adult=1&quality=${quality}&cam=${cam}`,
    act: async (page: Page) => {
      await page.evaluate(() => {
        const then = Date.now() - 120_000;
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            grow: [
              {
                strain: "hybrid",
                plantedAt: then,
                firstWaterAt: then,
                wateredAt: then,
              },
              {
                strain: "sativa",
                plantedAt: then,
                firstWaterAt: null,
                wateredAt: null,
              },
            ],
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("button", { name: "Grow garden", exact: true })
        .click();
      const detailed = quality === "high" || name === "apartment-grow-close";
      await page.waitForFunction(
        (expected) => {
          const probe: unknown = Reflect.get(window, "__dd");
          if (typeof probe !== "object" || !probe) return false;
          const scene: unknown = Reflect.get(probe, "scene");
          if (typeof scene !== "object" || !scene) return false;
          const getObject: unknown = Reflect.get(scene, "getObjectByName");
          if (typeof getObject !== "function") return false;
          const name = expected
            ? "home-grow-mature-high"
            : "home-grow-mature-low";
          const plant: unknown = Reflect.apply(getObject, scene, [name]);
          const model: unknown = Reflect.apply(getObject, scene, [
            `${name}-model`,
          ]);
          const high: unknown = Reflect.apply(getObject, scene, [
            "home-grow-mature-high",
          ]);
          return (
            typeof plant === "object" &&
            plant !== null &&
            typeof model === "object" &&
            model !== null &&
            Reflect.get(plant, "visible") === true &&
            (expected || !high)
          );
        },
        detailed,
        { timeout: 150_000 },
      );
    },
  };
}

/** A shot of the apartment with this furniture already saved. */
function homeShot(
  name: string,
  furniture: readonly Furniture[],
  cam?: string,
  extra: Record<string, unknown> = {},
) {
  return {
    name,
    query: `room=apartment${cam ? `&cam=${cam}` : ""}`,
    act: async (page: Page) => {
      await page.evaluate(
        ({ f, x }) => {
          localStorage.setItem(
            "daydaze-save-v1",
            JSON.stringify({ home: { locked: true, furniture: f, ...x } }),
          );
        },
        { f: furniture, x: extra },
      );
      await page.reload();
      // fold the furniture lists so the panel leaves the room in view
      await page.evaluate(() => {
        for (const d of document.querySelectorAll(".home-panel details"))
          d.removeAttribute("open");
      });
    },
  };
}

/** Most frames a screencast strip keeps. */
const FRAMES = 48;
/** Frames an actionStrip waits for before it may stop (fewer if it keeps less). */
const MIN_STRIP_FRAMES = 8;
/** The longest an actionStrip records while it waits for those frames. */
const MAX_STRIP_SECONDS = 180;
/**
 * A frame strip of the player walking in a style on the full-body camera:
 * a click on the street beside her is a short trip, a held key a long one
 * (past a second she hurries). Saves the first rendered frames as
 * docs/screenshots/<name>-<nn>.png, logging the pace (data-pace, m/s) and the
 * ground covered by each frame, so a stroll, the jog and planted feet can be
 * judged by eye.
 */
function walkStrip(
  name: string,
  gait: string,
  trip: "click" | "hold" | "jump",
  opts: {
    /** Where the click lands (the street beside her by default). */
    at?: readonly [number, number];
    /** Seconds recorded after the click or key. */
    seconds?: number;
    /** Game time as a fraction of real time (?timescale), for short moves. */
    timescale?: number;
    men?: boolean;
    /** Keep the first frames after the click, or (to catch an arrival) the
     * last ones, once she has stood still for `seconds`. */
    keep?: "first" | "last";
  } = {},
): (typeof SHOTS)[number] {
  const {
    at = [960, 500],
    seconds = 6,
    timescale,
    men = false,
    keep = "first",
  } = opts;
  return {
    name,
    query: `room=city&view=full${timescale ? `&timescale=${timescale}` : ""}`,
    live: true,
    act: async (page) => {
      await page.evaluate(
        ([g, look]) => {
          const key = "daydaze-save-v1";
          const save: Record<string, unknown> = (() => {
            const v: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
            return typeof v === "object" && v !== null
              ? Object.fromEntries(Object.entries(v))
              : {};
          })();
          const base: unknown = JSON.parse(look);
          localStorage.setItem(
            key,
            JSON.stringify({
              ...save,
              look: {
                ...(typeof base === "object" ? base : {}),
                gait: g,
              },
            }),
          );
        },
        [
          gait,
          JSON.stringify(
            men ? { ...DEFAULT_LOOK, body: "masculine" } : DEFAULT_LOOK,
          ),
        ],
      );
      await page.reload();
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the set-off, arrival and turn clips load a while after the scene
      if (timescale) await page.waitForTimeout(30_000);
      // a CDP screencast delivers every frame the browser renders (a plain
      // screenshot takes seconds on SwiftShader, too slow to see a stride)
      const cdp = await page.context().newCDPSession(page);
      const frames: Buffer[] = [];
      cdp.on("Page.screencastFrame", (f) => {
        // the first frames, or a ring of the latest
        if (keep === "last" && frames.length >= FRAMES) frames.shift();
        if (keep === "last" || frames.length < FRAMES)
          frames.push(Buffer.from(f.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
      });
      await cdp.send("Page.startScreencast", { format: "png" });
      if (trip === "click") await page.mouse.click(at[0], at[1]);
      else if (trip === "jump") await page.keyboard.press("Space");
      else await page.keyboard.down("d");
      // "first" records for `seconds`; "last" until she has stood still for
      // `seconds` (the first frames after a click are all she needs to set off)
      let steady = 0;
      let lastAt = "";
      for (let n = 0; n < (keep === "last" ? 300 : seconds); n++) {
        await page.waitForTimeout(1000);
        const here = await page.evaluate(() => {
          const d = document.querySelector("canvas")?.dataset;
          return `pace ${d?.pace} at ${d?.playerX},${d?.playerZ}`;
        });
        console.log(`${name} ${n + 1}s: ${here}`);
        steady = here === lastAt ? steady + 1 : 0;
        lastAt = here;
        if (keep === "last" && steady >= seconds) break;
      }
      await cdp.send("Page.stopScreencast");
      frames.forEach((png, n) =>
        writeFileSync(
          `docs/screenshots/${name}-${String(n).padStart(2, "0")}.png`,
          png,
        ),
      );
      console.log(`${name}: ${frames.length} screencast frames`);
    },
  };
}

/** Opens the closet's Outfit tab, wears the striped shirt, favorites it and
 * saves the look as "Brunch" (the closet-find shots). */
async function favoriteAndSave(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.querySelector("canvas")?.dataset.frames === "10",
    null,
    { timeout: 300_000 },
  );
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: "Top", exact: true })
    .getByRole("radio", { name: "Striped shirt", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Favorite Striped shirt", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Outfit name" }).fill("Brunch");
  await page
    .getByRole("button", { name: "Save this outfit", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Wear Brunch", exact: true })
    .waitFor();
}

/**
 * Clicks the debug panel's "Debug: a minute later" button from the DOM, so it
 * still works while the panel is hidden for a recording (a display:none button
 * fails Playwright's visibility check).
 */
async function debugLater(page: Page): Promise<void> {
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(
      (el) => el.textContent?.trim() === "Debug: a minute later",
    );
    if (!(button instanceof HTMLButtonElement))
      throw new Error("no 'Debug: a minute later' button on the page");
    button.click();
  });
}

/**
 * A frame strip of a room action (the ladder climb, the overhand throw): runs
 * `setup` (open the game), then records a CDP screencast while `go` fires the
 * move, saving docs/screenshots/<name>-<nn>.png.
 */
function actionStrip(
  name: string,
  query: string,
  setup: (page: Page) => Promise<void>,
  go: (page: Page) => Promise<void>,
  seconds = 20,
  /** How many frames to keep (the first ones). */
  keep = FRAMES,
): (typeof SHOTS)[number] {
  return {
    name,
    query,
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await setup(page);
      // the strip shows the scene a player sees: the debug buttons go while
      // recording, and `go` clicks "a minute later" through the DOM (debugLater)
      await page.addStyleTag({ content: "nav.debug { display: none }" });
      const cdp = await page.context().newCDPSession(page);
      const frames: Buffer[] = [];
      cdp.on("Page.screencastFrame", (f) => {
        if (frames.length < keep) frames.push(Buffer.from(f.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
      });
      await cdp.send("Page.startScreencast", { format: "png" });
      await go(page);
      // at least `seconds`, then until the strip has its frames: a slow room
      // (green-haze on the high tier renders about 0.3 frames a second on CI)
      // sends its first screencast frame after some 25 s, past a fixed window
      const waited = await waitForFrames({
        have: () => frames.length,
        want: Math.min(keep, MIN_STRIP_FRAMES),
        minMs: seconds * 1000,
        maxMs: MAX_STRIP_SECONDS * 1000,
        clock: { now: Date.now, sleep: (ms) => page.waitForTimeout(ms) },
      });
      if (!waited.reached)
        console.warn(
          `${name}: only ${frames.length} screencast frames in ${waited.elapsedMs / 1000} s`,
        );
      await cdp.send("Page.stopScreencast");
      frames.forEach((png, n) =>
        writeFileSync(
          `docs/screenshots/${name}-${String(n).padStart(2, "0")}.png`,
          png,
        ),
      );
      console.log(`${name}: ${frames.length} screencast frames`);
    },
  };
}

/** An actionStrip of a tag game's round: `start` is its panel's button. */
function firefightStrip(
  name: string,
  query: string,
  start: string,
): (typeof SHOTS)[number] {
  return actionStrip(
    name,
    query,
    async (page) => {
      await page
        .getByRole("button", { name: start })
        .click({ timeout: 150_000 });
    },
    async (page) => {
      await page.evaluate(() => {
        let n = 0;
        window.setInterval(() => {
          const rivals = document.querySelectorAll<HTMLButtonElement>(
            '[aria-label="Fire at"] button',
          );
          rivals[n++ % rivals.length]?.click();
        }, 330);
      });
    },
    25,
  );
}

/**
 * A frame strip of sitting down, standing up or a seated action on a seat,
 * on the full-body camera at a tenth of real time (?timescale), so each frame
 * of the 1-second sit-down or stand-up is caught. She spawns on the seat's
 * approach point, facing the seat. "sit" records the sit-down, "stand" the
 * stand-up (she sits first, waits to settle, then a key press stands her),
 * "emote" a seated clap, "type" typing at the apartment desk.
 */
function seatStrip(
  name: string,
  seatId: string,
  what: "sit" | "stand" | "emote" | "type",
  /** Which side of her the camera stands (1 or -1), clear of the neighbors. */
  side: 1 | -1,
  /** How far out and how high the camera stands (a room with a panel in the way wants more). */
  frame: { dist: number; height: number } = { dist: 3, height: 0.9 },
): (typeof SHOTS)[number] {
  // the apartment desk and chair, saved before the page loads
  const desk = [at("desk", 1, 0), at("office-chair", 1, 1)];
  const seat =
    seatId === "home-chair-1"
      ? homeSeats(desk).find((x) => x.hold === "seat-typing")
      : SEATS.find((x) => x.id === seatId);
  if (!seat) throw new Error(`no seat ${seatId}`);
  // she faces the seat as she arrives
  const yaw = yawTowards(seat.approach, seat.at);
  const room = seatId === "home-chair-1" ? "apartment" : seat.room;
  // a side-on camera three meters out at about her hip height, pinned (?cam=)
  // on the spot she sits, so the bench or chair under her is in the frame
  const mid = [
    (seat.approach[0] + seat.at[0]) / 2,
    (seat.approach[1] + seat.at[1]) / 2,
  ];
  const eye = [
    mid[0] + Math.cos(seat.yaw) * frame.dist * side,
    mid[1] - Math.sin(seat.yaw) * frame.dist * side,
  ];
  const cam = `${eye[0].toFixed(2)},${frame.height},${eye[1].toFixed(2)},${mid[0].toFixed(2)},0.8,${mid[1].toFixed(2)}`;
  // dispatched, not clicked: the apartment's panel sits over the dock
  const takeSeat = async (page: Page) => {
    await page
      .getByRole("button", { name: "Take a seat" })
      .dispatchEvent("click");
  };
  const seated = async (page: Page) => {
    await takeSeat(page);
    await page.waitForFunction(
      () => document.querySelector("canvas")?.dataset.seated !== undefined,
      null,
      { timeout: 300_000 },
    );
    // the sit-down runs a second of game time, 33 of real time
    await page.waitForTimeout(45_000);
  };
  return actionStrip(
    name,
    // low quality and a small window: SwiftShader renders every few seconds, so
    // game time runs at 3% for a frame to span a few hundredths of a second
    // green-haze is 18+: the adult preview flag (src/client/adult.ts) opens it
    `room=${room}${room === "green-haze" ? "&adult=1" : ""}&quality=low&timescale=0.03&cam=${cam}&at=${seat.approach[0]},${seat.approach[1]}&yaw=${yaw}`,
    async (page) => {
      // the emote panel covers a small window's doll: a wide one clears it
      await page.setViewportSize(
        what === "emote"
          ? { width: 1280, height: 720 }
          : { width: 800, height: 500 },
      );
      if (room === "apartment") {
        await page.evaluate((f) => {
          localStorage.setItem(
            "daydaze-save-v1",
            JSON.stringify({ home: { locked: true, furniture: f } }),
          );
        }, desk);
        await page.reload();
        await page.waitForFunction(
          () => document.querySelector("canvas")?.dataset.frames === "10",
          null,
          { timeout: 300_000 },
        );
      }
      // the seated clip pack loads a while after the scene
      await page.waitForTimeout(40_000);
      if (what === "stand" || what === "emote") await seated(page);
    },
    async (page) => {
      if (what === "stand") await page.keyboard.down("d");
      else if (what === "emote") {
        await page.getByRole("radio", { name: "Dance", exact: true }).click();
        await page
          .getByRole("radiogroup", { name: "Emote" })
          .getByRole("radio", { name: "Clapping" })
          .click();
      } else await takeSeat(page);
    },
    what === "type" ? 60 : what === "stand" ? 75 : 45,
    90,
  );
}

/**
 * Tiles PNG frames into one sheet in the page (no image library needed): each
 * frame cropped to `crop` (a rectangle of the full frame), `columns` to a row.
 */
async function tileFrames(
  page: Page,
  frames: Buffer[],
  crop: { x: number; y: number; width: number; height: number },
  columns: number,
): Promise<Buffer> {
  const data = await page.evaluate(
    async ([urls, box, cols]) => {
      const images = await Promise.all(
        urls.map(
          (url) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = url;
            }),
        ),
      );
      const rows = Math.ceil(images.length / cols);
      const sheet = document.createElement("canvas");
      sheet.width = box.width * cols;
      sheet.height = box.height * rows;
      const ctx = sheet.getContext("2d");
      images.forEach((img, i) =>
        ctx?.drawImage(
          img,
          box.x,
          box.y,
          box.width,
          box.height,
          (i % cols) * box.width,
          Math.floor(i / cols) * box.height,
          box.width,
          box.height,
        ),
      );
      return sheet.toDataURL("image/png");
    },
    [
      frames.map((f) => `data:image/png;base64,${f.toString("base64")}`),
      crop,
      columns,
    ] as const,
  );
  return Buffer.from(data.split(",")[1] ?? "", "base64");
}

/**
 * Proof that the player's wheels turn and steer: the car is driven on a
 * paused fake clock that is stepped by hand, so each frame is an exact time
 * after the throttle goes down. Two sheets in docs/screenshots: sheet 00
 * (frames 50 ms apart while pulling away from rest, the car rolling only a few
 * centimeters a frame so the hub's spokes shift a few degrees each) and
 * sheet 01 (straight, then the wheel turned, then turned more), cropped round the car.
 */
function wheelSheet(name: string): (typeof SHOTS)[number] {
  const size = { width: 2400, height: 1500 };
  // the side view keeps the car in the middle of the frame, 10 m off at about
  // 150 px a meter here, nose to the right (the car faces -x): a strip along its wheels
  const crop = { x: 840, y: 620, width: 720, height: 360 };
  return {
    name,
    query: "room=city&time=12:00&at=-58,1.5",
    live: true,
    viewport: size,
    act: async (page) => {
      // the car parked mid-avenue in the far lane facing -x, so its right side
      // (where the side view stands) looks over open road, not a wall
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        const car = {
          id: "quill-lite",
          color: "#d8d8e4",
          at: [-60, 3],
          yaw: -Math.PI / 2,
          fuel: 1,
        };
        localStorage.setItem(key, JSON.stringify({ ...save, car }));
      });
      await page.reload();
      const canvas = page.getByRole("img", { name: "3D room view" });
      await expect(canvas).toHaveAttribute("data-city-car", "parked", {
        timeout: 300_000,
      });
      const { dockAction } = await import("../../e2e/dock.ts");
      await (await dockAction(page, "Drive your car")).click();
      await expect(canvas).toHaveAttribute("data-city-car", "driving", {
        timeout: 120_000,
      });
      // the car's right-hand side, close enough to see the spokes; the camera
      // eases round to it in real time before the clock is paused
      await page.getByRole("button", { name: "Side view" }).click();
      await page.waitForTimeout(8000);
      const shoot = async (ms: number) => {
        await page.clock.runFor(ms);
        // real time: lets the software renderer finish the stepped frames
        await page.waitForTimeout(1500);
        return page.screenshot({ timeout: 180_000 });
      };
      // the fake clock starts at 0 and jumps (firing each due timer once) to
      // 30 s, where it waits for runFor: install to pause takes well under that
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(30_000);
      const spin: Buffer[] = [];
      await page.keyboard.down("w");
      for (const ms of [150, 50, 50, 50]) spin.push(await shoot(ms));
      // still rolling slowly (the steering angle the wheels show does not
      // depend on speed): straight, then the wheel turned, then turned more
      const turn: Buffer[] = [spin[3]];
      await page.keyboard.down("a");
      turn.push(await shoot(300));
      turn.push(await shoot(300));
      await page.keyboard.up("a");
      await page.keyboard.up("w");
      // the runner collects `<name>.png` and `<name>-NN.png`: the sheets are 00
      // (spin) and 01 (turn), the raw frames 10-19 (spin) and 20-29 (turn)
      for (const [sheetNo, frames] of [
        [0, spin],
        [1, turn],
      ] as const) {
        const sheet = await tileFrames(page, frames, crop, 2);
        writeFileSync(`docs/screenshots/${name}-0${sheetNo}.png`, sheet);
        frames.forEach((png, n) =>
          writeFileSync(
            `docs/screenshots/${name}-${10 * (sheetNo + 1) + n}.png`,
            png,
          ),
        );
      }
      console.log(
        `${name}: ${spin.length} spin frames, ${turn.length} turn frames`,
      );
    },
  };
}

/**
 * A lane car caught close at night, by day or at night: the camera stands on
 * the avenue's center line looking west, the clock is paused and stepped (a
 * small window and 100 ms jumps, so it is quick) until the traffic probe
 * (`?debug=1`, Traffic.tsx) shows a car in the open between 8 and 15 m away,
 * then the window grows to full size and the frame is taken. `<name>-00` has
 * a car coming toward the camera (headlights), `<name>-01` one going away
 * (tail lamps).
 */
function trafficClose(name: string, hour: number): (typeof SHOTS)[number] {
  const camera = { x: -110, z: 0.5 };
  const full = { width: 1280, height: 800 };
  return {
    name,
    query: `room=city&view=room&time=${hour}:00&debug=1&at=-110,8&cam=${camera.x},1.5,${camera.z},-150,1.2,${camera.z}`,
    live: true,
    act: async (page) => {
      const canvas = page.getByRole("img", { name: "3D room view" });
      await furnitureReady(page);
      await page.setViewportSize({ width: 480, height: 300 });
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(30_000);
      /** Steps until a car moving along the avenue is 8 to 15 m west of the camera. */
      const find = async (toward: boolean) => {
        for (let step = 0; step < 900; step++) {
          await page.clock.fastForward(100);
          await page.waitForTimeout(40);
          const probe = (await canvas.getAttribute("data-traffic-probe")) ?? "";
          for (const entry of probe.split(";")) {
            const [x, z, yaw, speed] = entry.split(",").map(Number);
            if (!(speed > 1)) continue;
            const behind = camera.x - x;
            // west of the camera, in its lanes, running along the avenue
            if (behind < 8 || behind > 15 || Math.abs(z - camera.z) > 4)
              continue;
            const along = Math.cos(yaw);
            if (Math.abs(along) < 0.95 || along > 0 !== toward) continue;
            console.log(`${name}: step ${step}, car at ${x},${z} yaw ${yaw}`);
            return;
          }
        }
        console.log(`${name}: no car found, shooting anyway`);
      };
      for (const [n, toward] of [
        [0, true],
        [1, false],
      ] as const) {
        await find(toward);
        await page.setViewportSize(full);
        // the resize lands on a timer and the canvas repaints a frame later
        await page.clock.runFor(100);
        await page.waitForTimeout(1500);
        await page.clock.runFor(100);
        await page.waitForTimeout(2500);
        writeFileSync(
          `docs/screenshots/${name}-0${n}.png`,
          await page.screenshot({ timeout: 180_000 }),
        );
        await page.setViewportSize({ width: 480, height: 300 });
      }
      await page.setViewportSize(full);
      await page.clock.runFor(50);
    },
  };
}

/**
 * A jeepney rolling past, four frames 60 ms apart (`<name>-00` to `-03`): the
 * camera stands on the pavement looking across the near lane, the clock is
 * paused and stepped (a small window, so it is quick) until the traffic probe
 * (`?debug=1`, Traffic.tsx; its fifth field is `j` for a jeepney) shows one
 * moving along the avenue right in front of it. Between frames the wheels have
 * turned by the road rolled, so the spokes are at a new angle in each.
 */
function jeepneyRoll(name: string): (typeof SHOTS)[number] {
  const camera = { x: -110, z: 12.5 };
  const full = { width: 1280, height: 800 };
  return {
    name,
    query: `room=city&view=room&quality=low&time=12:00&debug=1&at=${camera.x + 9},10&cam=${camera.x},1.5,${camera.z},${camera.x},0.8,3`,
    live: true,
    act: async (page) => {
      const canvas = page.getByRole("img", { name: "3D room view" });
      await furnitureReady(page);
      await page.setViewportSize({ width: 480, height: 300 });
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(30_000);
      let found = false;
      for (let step = 0; step < 1500 && !found; step++) {
        await page.clock.fastForward(100);
        await page.waitForTimeout(40);
        const probe = (await canvas.getAttribute("data-traffic-probe")) ?? "";
        for (const entry of probe.split(";")) {
          const [x, z, yaw, speed, kind] = entry.split(",");
          if (kind !== "j" || !(Number(speed) > 2)) continue;
          // in front of the camera, in the near lane, running along the avenue
          if (Math.abs(Number(x) - camera.x) > 1.5) continue;
          if (Number(z) < 0.5 || Number(z) > 6) continue;
          if (Math.abs(Math.cos(Number(yaw))) < 0.95) continue;
          console.log(`${name}: step ${step}, jeepney at ${x},${z} yaw ${yaw}`);
          found = true;
        }
      }
      if (!found) console.log(`${name}: no jeepney found, shooting anyway`);
      await page.setViewportSize(full);
      await page.clock.runFor(100);
      await page.waitForTimeout(1500);
      for (let n = 0; n < 4; n++) {
        await page.clock.runFor(60);
        await page.waitForTimeout(1200);
        writeFileSync(
          `docs/screenshots/${name}-0${n}.png`,
          await page.screenshot({ timeout: 180_000 }),
        );
      }
    },
  };
}

/** The pair standing by the city's spawn, for the sidewalk conversation shots. */
const CHAT = CHAT_GROUPS[0] ?? { at: [22, 10.4] as const };

/** The lineup page's hair colors, a spread from near-black to dyed. */
const HAIR_COLORS = "1b1014,4a2a1c,b77a3e,f1d78f,ff4fb3,7b4dff";
/** The same spread for the men's lineups. */
const MEN_COLORS = "1b1014,4a2a1c,b77a3e,1b1014,4a2a1c,c0c0c8";
/** Three mixed looks for the wardrobe shots (lineup.tsx's `wears`): a
 * corset over cargos with a puffer, a tee and pleated mini over tights, a
 * blouse under the fur jacket with skinny jeans. */
const WEAR_MIX = [
  "corset~141018.cargos~6b7a2a.puffer~e8e2ff",
  "baby-tee~ff2f9a.pleated-mini~9b5cff.tights~141018",
  "blouse~f2e6c8.skinny-jeans~3a5a8a.fur-jacket~ffb02e",
].join(",");
/** The downloaded tops and outerwear (art/doll/blender/src/garments.json),
 * three dolls a shot: each top over straight jeans, then each jacket over a
 * roomy top, which its under_outer key presses in (doll_outfits.py layer). */
// #240: color, PBR highlights and moving hems on both body rigs.
const FABRIC_WEARS = [
  "sundress~b766d6~satin",
  "sequin-gown~eab76f~sequin",
  "tee~f0e5d6~mesh.maxi-skirt~447d9a~wool.fur-jacket~e8e2ff~fur",
].join(",");
const REVIEW_COLORS = ["ff2f9a", "e8e2ff", "3a5a8a"];
const UNDER_JACKETS = ["peasant-blouse", "zip-hoodie", "lace-up-blouse"];
/** Splits a list into groups of three, one group per lineup shot. */
const inThrees = <T>(list: readonly T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / 3) }, (_, i) =>
    list.slice(i * 3, i * 3 + 3),
  );
// Wear strings (lineup.tsx syntax `id~hex.id~hex`) for the garment review shots, three dolls each.
const TOP_WEARS = inThrees(
  GARMENTS.filter((g) => g.slot === "top" && g.from === null),
).map((group) =>
  group
    .map((g, k) => `${g.id}~${REVIEW_COLORS[k]}.straight-jeans~141018`)
    .join(","),
);
const OUTER_WEARS = inThrees(
  GARMENTS.filter((g) => g.slot === "outer" && g.from === null),
).map((group) =>
  group
    .map(
      (g, k) =>
        `${UNDER_JACKETS[k]}~f2e6c8.straight-jeans~141018.${g.id}~${REVIEW_COLORS[k]}`,
    )
    .join(","),
);
/** The downloaded bottoms (under a fitted tee) and dresses and one-pieces,
 * three dolls a shot, full length. */
const BOTTOM_WEARS = inThrees(
  GARMENTS.filter((g) => g.slot === "bottom" && g.from === null),
).map((group) =>
  group.map((g, k) => `tee~f2e6c8.${g.id}~${REVIEW_COLORS[k]}`).join(","),
);
const DRESS_WEARS = inThrees(
  GARMENTS.filter((g) => g.slot === "dress" && g.from === null),
).map((group) => group.map((g, k) => `${g.id}~${REVIEW_COLORS[k]}`).join(","));
/** Upper bodies of the three dolls. */
const TORSOS = "cam=0,1.15,4.8&target=0,1.1,0";
/** Exposed ankles and legwear for the footwear reviews. */
const WEAR_FEET = [
  "tee~e8e2ff.denim-shorts~3a5a8a.leg-warmers~f2e6c8",
  "tee~141018.denim-shorts~3a5a8a",
  "tee~e8e2ff.denim-shorts~141018.crew-socks~e8e2ff",
].join(",");
/** A camera from behind the dolls, for the back of the hair. */
const BEHIND = "cam=0,1.52,-2.4";
/**
 * A shot of the dev lineup page (src/client/avatar/lineup.tsx) at 1100 x 650.
 * `scene` is the page's `?shot=` (hairs shows a row of heads, one style and
 * color per doll); `query` adds its other params (styles, colors, men, cam).
 */
function lineupShot(
  name: string,
  query: string,
  scene = "hairs",
): (typeof SHOTS)[number] {
  return {
    name,
    query: [`shot=${scene}`, query].filter(Boolean).join("&"),
    lineup: true,
    viewport: { width: 1100, height: 650 },
  };
}

/** The lineup page's `data-stats` JSON: `{ dolls, scene: { calls, tris } }`. */
function sceneStats(raw: string): { calls: number; tris: number } {
  const stats: unknown = raw ? JSON.parse(raw) : null;
  const scene =
    typeof stats === "object" && stats !== null && "scene" in stats
      ? stats.scene
      : null;
  if (
    typeof scene === "object" &&
    scene !== null &&
    "calls" in scene &&
    typeof scene.calls === "number" &&
    "tris" in scene &&
    typeof scene.tris === "number"
  )
    return { calls: scene.calls, tris: scene.tris };
  return { calls: 0, tris: 0 };
}

/** The shot registry: one entry per named shot (the tokens `shot-plan.ts` and PR shot
 * requests refer to). Entries are plain objects or built by the helpers above
 * (strips, sheets, lineup shots). The runner at the bottom of this file drives them. */
/** A controlled room snapshot for review captures only. The running marker
 * and lobby come from the same protocol the live two-player browser test uses. */
function museumRelayReview(phase: "lobby" | "running") {
  const self = "g_" + "a".repeat(20);
  const peer = "g_" + "b".repeat(20);
  return {
    query: "room=city&at=-262,15.9&online=1&join=city.1&quality=low&time=12:00",
    before: async (page: Page) => {
      await page.route("**/api/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/api/me")
          return route.fulfill({
            json: { id: self, name: "Dusty", isGuest: true, isAdmin: false },
          });
        if (pathname === "/api/rooms/city")
          return route.fulfill({
            json: { pick: 1, copies: [{ copy: 1, count: 1, full: false }] },
          });
        return route.fulfill({ status: 404, body: "{}" });
      });
      await page.routeWebSocket(/\/ws\/room\/city\/\d+/, (socket) => {
        socket.onMessage((raw) => {
          if (typeof raw !== "string") return;
          const message: unknown = JSON.parse(raw);
          if (!message || typeof message !== "object" || !("type" in message))
            return;
          if (message.type === "join") {
            socket.send(
              JSON.stringify({
                type: "snapshot",
                roomId: "city",
                entities: [
                  {
                    id: peer,
                    x: -265,
                    z: 19.2,
                    yaw: 0,
                    action: "idle",
                    timestamp: Date.now(),
                  },
                ],
                time: Date.now(),
              }),
            );
            socket.send(
              JSON.stringify({
                type: "profile",
                roomId: "city",
                id: peer,
                name: "Vela",
                look: DEFAULT_LOOK,
              }),
            );
          } else if (message.type === "activity") {
            socket.send(
              JSON.stringify({
                type: "activity-state",
                roomId: "city",
                epoch: "museum-review",
                session: {
                  id: 1,
                  round: 1,
                  mode: "museum-relay",
                  host: self,
                  phase,
                  deadline:
                    Date.now() + (phase === "running" ? 30_000 : 120_000),
                  members: [
                    {
                      id: self,
                      role: "west-gallery",
                      ready: true,
                      completed: false,
                    },
                    {
                      id: peer,
                      role: "east-gallery",
                      ready: true,
                      completed: false,
                    },
                  ],
                  result: null,
                },
                invite: null,
              }),
            );
          }
        });
      });
    },
    act: async (page: Page) => {
      await expect(page.locator("canvas")).toHaveAttribute(
        "data-walk-in",
        "museum",
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/net/session.ts').then(m => m.onlineSession()?.sendActivity({ action: 'sync' }))",
      );
      const panel = page.getByRole("dialog", { name: "Museum Relay" });
      await expect(panel).toBeVisible({ timeout: 120_000 });
      if (phase === "running")
        await expect(
          panel.getByRole("button", { name: "Walk to checkpoint" }),
        ).toBeEnabled({ timeout: 120_000 });
      else
        await expect(
          panel.getByRole("button", { name: "Start round" }),
        ).toBeEnabled({ timeout: 120_000 });
    },
  };
}

const SHOTS: {
  name: string;
  query: string;
  viewport?: { width: number; height: number };
  /** Live shots keep the frame loop running, so a ride can move between frames. */
  live?: boolean;
  touch?: boolean;
  /** A shot of the dev lineup page (lineup.html), not the game: its doll rows
   * report readiness and renderer numbers on <body>, not a canvas. */
  lineup?: boolean;
  /** Runs before the page loads, e.g. to stand in for the server. */
  before?: (page: Page) => Promise<void>;
  /** Drives the scene before the capture, e.g. to start a race. */
  act?: (page: Page) => Promise<void>;
}[] = [
  wheelSheet("car-wheels"),
  jeepneyRoll("jeepney-wheels"),
  trafficClose("car-traffic-close-night", 23),
  walkStrip("walk-feminine-short", "feminine", "click"),
  walkStrip("walk-feminine-long", "feminine", "hold"),
  walkStrip("walk-swagger-short", "swagger", "click"),
  // the set-off, arrival and turn clips (locomotion.ts), at a tenth of real
  // time so each half-second move spans several rendered frames
  walkStrip("move-start", "natural", "click", { timescale: 0.1, seconds: 30 }),
  walkStrip("move-stop", "natural", "click", {
    timescale: 0.1,
    seconds: 12,
    keep: "last",
  }),
  walkStrip("move-turn", "natural", "click", {
    at: [700, 650],
    timescale: 0.1,
    seconds: 30,
  }),
  walkStrip("move-jump", "natural", "jump", { timescale: 0.1, seconds: 30 }),
  // acid at its peak: radiant color, faint peripheral geometry, tracers
  actionStrip(
    "acid-peak",
    "quality=high&room=green-haze&adult=1&debug=1",
    async (page) => {
      await page
        .getByRole("button", { name: "Drop a tab" })
        .click({ timeout: 150_000 });
      const later = page.getByRole("button", { name: "Debug: a minute later" });
      for (let i = 0; i < 5; i++) await later.click();
    },
    // a minute on in the peak
    async (page) => {
      await debugLater(page);
    },
    12,
    8,
  ),
  // molly at its peak: neon glow, faint tracers, a wide smile
  actionStrip(
    "molly-peak",
    "quality=high&room=green-haze&adult=1&debug=1",
    async (page) => {
      await page
        .getByRole("button", { name: "Pop a molly" })
        .click({ timeout: 150_000 });
      const later = page.getByRole("button", { name: "Debug: a minute later" });
      for (let i = 0; i < 4; i++) await later.click();
    },
    async (page) => {
      await debugLater(page);
    },
    12,
    8,
  ),
  // cocaine at its peak (2 min on, before the 183 s it ends): no screen
  // change, just her wide eyes
  actionStrip(
    "cocaine-peak",
    "quality=high&room=green-haze&adult=1&debug=1",
    async (page) => {
      await page
        .getByRole("button", { name: "Do a line" })
        .click({ timeout: 150_000 });
      const later = page.getByRole("button", { name: "Debug: a minute later" });
      for (let i = 0; i < 1; i++) await later.click();
    },
    async (page) => {
      await debugLater(page);
    },
    12,
    8,
  ),
  // the room actions: the ladder climb and the Hot Shots throw
  actionStrip(
    "move-climb",
    "room=water-park",
    async (page) => {
      await page
        .getByRole("button", { name: "Climb the tower" })
        .click({ timeout: 150_000 });
      const panel = page.getByRole("region", { name: "Cliff dive" });
      await panel.getByRole("button", { name: /Pencil drop/ }).click();
    },
    async (page) => {
      await page
        .getByRole("region", { name: "Cliff dive" })
        .getByRole("button", { name: "Dive!" })
        .click();
    },
  ),
  actionStrip(
    "move-throw",
    "room=dome",
    async (page) => {
      const panel = page.getByRole("region", { name: "Hot Shots" });
      await panel.getByRole("button", { name: "Start the clock" }).click();
      await panel.getByRole("button", { name: "Aim" }).click();
    },
    async (page) => {
      await page
        .getByRole("region", { name: "Hot Shots" })
        .getByRole("button", { name: "Shoot!" })
        .click();
    },
    12,
  ),
  // a firefight in each tag game: start the round, then tag a rival every
  // third of a second from inside the page (a click takes whole frames on
  // SwiftShader), so the strip holds the run, aim, shot, flinch and fall
  firefightStrip("firefight-laser", "room=laser-tag&quality=low", "Suit up"),
  firefightStrip("firefight-paint", "room=paintball&quality=low", "Gear up"),
  walkStrip("move-start-man", "natural", "click", {
    men: true,
    timescale: 0.1,
    seconds: 30,
  }),
  seatStrip("seat-bench-sit", "dome-bench-0", "sit", -1),
  seatStrip("seat-bench-stand", "dome-bench-0", "stand", -1),
  seatStrip("seat-stadium-sit", "stadium-dugout-0", "sit", 1),
  seatStrip("seat-stadium-stand", "stadium-dugout-0", "stand", 1),
  seatStrip("seat-clap", "dome-bench-0", "emote", -1),
  seatStrip("seat-stool-cellar", "cellar-stool-0", "sit", 1),
  seatStrip("seat-stool-skylark", "skylark-stool-0", "sit", 1),
  seatStrip("seat-typing", "home-chair-1", "type", -1, {
    dist: 3.2,
    height: 1.4,
  }),
  // a doll sitting down on a Green Haze nook couch (game/venues/nightlife/greenHaze.ts)
  // from the north, high enough to see over the front couch's back at the doll
  seatStrip("green-haze-couch-sit", "green-haze-nook0-back-a", "sit", 1, {
    dist: 4.5,
    height: 2.8,
  }),
  // a pair talking on the sidewalk (game/city/crowd/chatGroups.ts), a few turns' worth
  // of frames from the street side, her out of the way across the road
  actionStrip(
    "chat-sidewalk",
    `room=city&quality=low&at=14,3&cam=${CHAT.at[0]},1.55,${CHAT.at[1] - 2.66},${CHAT.at[0]},1.2,${CHAT.at[1]}`,
    async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.chatGroups) >= 1,
        null,
        { timeout: 300_000 },
      );
      // the social clip pack loads a while after the scene
      await page.waitForTimeout(40_000);
    },
    async () => {},
    90,
    90,
  ),
  // the same pair from above and farther back: what stands round them
  actionStrip(
    "chat-sidewalk-wide",
    `room=city&quality=low&at=14,3&cam=${CHAT.at[0]},4.5,${CHAT.at[1] - 8.9},${CHAT.at[0]},0.8,${CHAT.at[1]}`,
    async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.chatGroups) >= 1,
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(40_000);
    },
    async () => {},
    30,
    20,
  ),
  // a flinch from a tag and a fall with its get-up, full body on the street
  ...(
    [
      ["react-flinch", "hit-front"],
      ["react-flinch-left", "hit-left"],
      ["react-fall", "trip-fall"],
    ] as const
  ).map(([name, id]) => {
    const play = (page: Page, r: string) =>
      page.evaluate((r) => window.daydazeReact(r), r);
    const fall = id === "trip-fall";
    return actionStrip(
      name,
      // a twentieth of speed: the software renderer draws a frame every few seconds
      "room=city&view=full&quality=low&debug=1&timescale=0.05",
      async (page) => {
        // the debug room list (the hook needs ?debug=1) would cover her
        await page.addStyleTag({ content: "nav.debug { display: none }" });
        await page.waitForTimeout(40_000);
        // the moves pack loads on the first reaction, a minute or so on the software
        // renderer: a flinch is over before it arrives, so a fall warms it up first
        if (!fall) {
          await play(page, "trip-fall");
          await page.waitForTimeout(110_000);
        }
      },
      (page) => play(page, id).then(() => undefined),
      fall ? 150 : 60,
      60,
    );
  }),
  // stepping out too close in front of a moving car: the hit, the fall and the
  // get-up (game/city/traffic/carHits.ts); the dolls at a twentieth of speed, the
  // car at its own
  actionStrip(
    "car-hit",
    "room=city&view=full&quality=low&debug=1&time=12:00&timescale=0.05",
    async (page) => {
      await page.waitForTimeout(40_000);
      // warm the moves pack up, so the fall is not missed while it loads
      await page.evaluate(() => window.daydazeReact("stumble"));
      await page.waitForTimeout(110_000);
      // before recording starts, a car near her to step out in front of,
      // so the strip is not spent waiting
      await page.waitForFunction(() => window.daydazeStepOut(5, true), null, {
        timeout: 120_000,
        polling: 2_000,
      });
    },
    async (page) => {
      // retried in case that car stopped or turned meanwhile
      await page.waitForFunction(() => window.daydazeStepOut(5), null, {
        timeout: 120_000,
        polling: 2_000,
      });
    },
    150,
    60,
  ),
  // your car knocking a walker down: the hit, her fall and get-up, her line for
  // the driver and bystanders stopping to look (game/city/traffic/streetKnocks.ts);
  // the camera pinned on the scene and events at a twentieth of speed
  actionStrip(
    "walker-hit",
    "room=city&view=room&quality=low&debug=1&time=12:00&timescale=0.05",
    async (page) => {
      await page.waitForTimeout(40_000);
      // warm the moves pack up, so the fall is not missed while it loads
      await page.evaluate(() => window.daydazeReact("stumble"));
      await page.waitForTimeout(110_000);
      // before recording starts, a walker near her to knock down,
      // pinning the camera on the hit spot
      await page.waitForFunction(
        () => window.daydazeKnockWalker(9, true, true) === true,
        null,
        {
          timeout: 120_000,
          polling: 2_000,
        },
      );
    },
    async (page) => {
      await page.waitForFunction(
        () => {
          const res = window.daydazeKnockWalker(9, true);
          return typeof res === "number" && res >= 0;
        },
        null,
        {
          timeout: 120_000,
          polling: 2_000,
        },
      );
    },
    150,
    60,
  ),
  // the player's own emotes, full body: a whisper and a laugh
  ...(["Whisper", "Laughing"] as const).map((emote) =>
    actionStrip(
      `emote-${emote === "Whisper" ? "whisper" : "laugh"}`,
      "room=city&view=full&quality=low",
      async (page) => {
        await page.waitForTimeout(40_000);
      },
      async (page) => {
        await page.getByRole("radio", { name: "Dance", exact: true }).click();
        await page
          .getByRole("radiogroup", { name: "Emote" })
          .getByRole("radio", { name: emote })
          .click();
      },
      40,
      60,
    ),
  ),
  // Pulse's floor and podiums at a twentieth of speed, once the dance packs have
  // loaded (a minute or two on the software renderer): hip-hop's own moves
  actionStrip(
    "dance-pulse",
    "room=pulse&quality=low&timescale=0.1",
    async (page) => {
      await page.waitForTimeout(150_000);
    },
    async () => {},
    70,
    40,
  ),
  // a goth night is Thriller night at the Velvet Room
  actionStrip(
    "dance-monster",
    "room=velvet-room&quality=low&timescale=0.1&night=goth-night",
    async (page) => {
      await page.waitForTimeout(150_000);
    },
    async () => {},
    70,
    40,
  ),
  // two of the new player dances, picked by style then move, full body in the city
  ...(
    [
      ["dance-headspin", "Breaking", "Head spin"],
      ["dance-uprock", "Breaking", "Uprock"],
    ] as const
  ).map(([name, style, move]) =>
    actionStrip(
      name,
      "room=city&view=full&quality=low&timescale=0.08",
      async (page) => {
        await page.waitForTimeout(40_000);
        await page.getByRole("radio", { name: "Dance", exact: true }).click();
        await page
          .getByRole("radiogroup", { name: "Dance style" })
          .getByRole("radio", { name: style })
          .click();
        await page
          .getByRole("radiogroup", { name: "Dance move" })
          .getByRole("radio", { name: move, exact: true })
          .click();
        // the packs load: wait for the move to play
        await page.waitForTimeout(110_000);
      },
      async () => {},
      60,
      40,
    ),
  ),
  { name: "club-pulse", query: "room=pulse" },
  // Orbit's Amethyst Ring lounge island and the orrery over it, from the dance floor
  {
    name: "orbit-lounge",
    query: "room=orbit&quality=low&cam=-0.5,2.6,1.2,-6,0.8,-3.2",
  },
  // the Dark Iris vitrine against the east wall, from the dance floor
  {
    name: "violet-hour-vitrine",
    query: "room=violet-hour&quality=low&cam=0.8,1.9,2.2,5.6,1.2,4",
  },
  // the Jade Marigold proscenium on the stage, from the dance floor
  {
    name: "la-noche-stage",
    query: "room=la-noche&quality=low&cam=0,2.6,1.2,0,1.8,-5",
  },
  // the Ion Ribbon booth and the Cherry Circuit crown over the dance floor, from the door
  {
    name: "club-pulse-booth",
    query: "room=pulse&quality=low&cam=-5.6,3.8,4.4,1.4,2.5,-3",
  },
  // the Citrus Voltage portal over the street door, from the dance floor
  {
    name: "club-pulse-entry",
    query: "room=pulse&quality=low&cam=0,2.4,-1.8,0,1.5,5",
  },
  {
    name: "apartment",
    query: "room=apartment",
    act: async (page) => {
      for (const [piece, cell] of [
        ["Velvet sofa", "Empty cell 2, 2"],
        ["Scalloped rug", "Empty cell 2, 4"],
        ["Floor lamp", "Empty cell 1, 1"],
      ]) {
        await page.getByRole("button", { name: piece }).click();
        await page.getByRole("button", { name: cell }).click();
      }
    },
  },
  ...(["high", "low"] as const).map((detail) => ({
    name: `apartment-cooking-${detail}`,
    query: `room=apartment&quality=${detail}&cam=1,2.5,2,0,0.8,-0.5`,
    live: true,
    act: async (page: Page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            home: { furniture: [{ id: "table", cell: [3, 2], rotation: 0 }] },
            farm: { groceries: { tomato: 1 } },
            garden: { produce: { tomato: 1, herb: 1 } },
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("button", { name: "Home cooking", exact: true })
        .click({ timeout: 150_000 });
      await page
        .getByRole("region", { name: "Home cooking" })
        .getByRole("button", { name: "Heirloom tomato salad" })
        .click();
      await expect(
        page.getByRole("list", { name: "Ingredients" }),
      ).toContainText("tomato: 2 / 2");
    },
  })),
  ...(["low", "ultra"] as const).map((quality) => ({
    name: `apartment-plated-${quality}`,
    query: `room=apartment&quality=${quality}&cam=0.55,1.25,0.35,0,0.8,-0.5`,
    live: true,
    act: async (page: Page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            home: { furniture: [{ id: "table", cell: [3, 2], rotation: 0 }] },
            farm: { groceries: { tomato: 1 } },
            garden: { produce: { tomato: 1, herb: 1 } },
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("button", { name: "Home cooking", exact: true })
        .click({ timeout: 150_000 });
      const panel = page.getByRole("region", { name: "Home cooking" });
      await panel
        .getByRole("button", { name: "Heirloom tomato salad" })
        .click();
      await panel.getByRole("button", { name: "Start cooking" }).click();
      for (const action of ["Wash", "Chop", "Mix", "Plate"]) {
        await panel.getByRole("button", { name: action, exact: true }).click();
      }
      await expect(panel.getByRole("status")).toContainText("Quality 100%");
      const detail = quality === "ultra" ? "high" : "medium";
      await expect(page.locator("canvas")).toHaveAttribute(
        `data-plated-recipe-tomato-salad-${detail}`,
        "true",
        { timeout: 150_000 },
      );
    },
  })),
  growShot("apartment-grow", "low", "1.5,2.45,1.4,3.2,2.25,-2.2"),
  growShot("apartment-grow-close", "low", "2.7,2.55,-0.5,3.4,2.5,-2.2"),
  growShot("apartment-grow-high", "high", "1.5,2.45,1.4,3.2,2.25,-2.2"),
  homeShot("apartment-furnished", [
    at("plant", 0, 0),
    at("tv", 1, 0),
    at("sofa", 3, 0, 1),
    at("lamp", 6, 0),
    at("armchair", 2, 2, 3),
    at("coffee-table", 3, 1),
    at("table-small", 5, 1),
    at("rug", 3, 3, 3),
    at("bed", 6, 2, 2),
    at("nightstand", 5, 2, 2),
    at("desk", 0, 4),
    at("office-chair", 0, 5, 1),
    at("bookshelf", 1, 5, 1),
    at("fridge", 3, 5),
    at("oven", 4, 5),
    at("kitchen-sink", 5, 5),
    at("toilet", 7, 5),
    at("wall-art", 0, 0, 2),
    at("wall-neon", 4, 0, 1),
    at("wall-mirror", 6, 0),
  ]),
  ...catalogPages().map((page, i) =>
    homeShot(`apartment-catalog-${i + 1}`, page, "0,7.5,6,0,0.4,0.5"),
  ),
  // lamps, a fire and a neon sign all lit: they glow while switched on
  homeShot("apartment-lit", [
    at("fireplace", 3, 0),
    at("lamp", 7, 1),
    at("lamp-desk", 6, 3),
    at("tv", 0, 2),
    at("wall-neon", 6, 0),
  ]),
  homeShot(
    "apartment-restored-cabinets",
    [at("restored-natural-cabinet", 1, 0), at("restored-walnut-cabinet", 4, 0)],
    "0,2.1,0.5,0,0.8,-2.5",
  ),
  // the customizable home aquarium (src/client/rooms/home/aquascape/): tank, plants,
  // hardscape and the warm tank light, beside a lamp and sofa for scale
  homeShot(
    "apartment-aquarium",
    [at("aquarium-tank", 3, 0), at("sofa", 3, 3, 0, 2), at("lamp", 6, 0)],
    "2.6,1.8,2.4,0.6,0.7,-2.5",
    {
      aquascape: {
        fish: "betta",
        plants: true,
        lighting: "warm",
        hardscape: "stone",
      },
    },
  ),
  // a vase picked up, carried and set down: the "Pick up" chips, and the bend of
  // the set-down (the capture waits for the walk to end, so the final frame is
  // the vase set down; the doll mid-carry is the apartment-carry-walk frame)
  (() => {
    const base = homeShot("apartment-carry", [
      at("vase", 1, 1),
      at("stool", 5, 4),
      at("lamp-desk", 6, 1),
    ]);
    return {
      ...base,
      // a tenth of real time, so the short walk spans enough rendered frames
      // for the screencast to catch the carry clip
      query: `${base.query}&timescale=0.1`,
      // keep rendering: still mode draws four frames, then the walk freezes
      live: true,
      act: async (page: Page) => {
        await base.act(page);
        await page.getByRole("button", { name: "Pick up vase" }).click();
        await page.waitForFunction(
          () => document.querySelector("canvas")?.dataset.carrying,
        );
        // a CDP screencast delivers the frames the browser renders (a plain
        // screenshot takes seconds on SwiftShader, longer than the walk)
        const cdp = await page.context().newCDPSession(page);
        const frames: Buffer[] = [];
        cdp.on("Page.screencastFrame", (f) => {
          frames.push(Buffer.from(f.data, "base64"));
          void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
        });
        await cdp.send("Page.startScreencast", { format: "png" });
        const size = page.viewportSize();
        await page.mouse.click(
          (size?.width ?? 1280) * 0.53,
          (size?.height ?? 720) * 0.86,
        );
        await page.waitForFunction(
          () => document.querySelector("canvas")?.dataset.carryWalk,
        );
        // the ninth frame of the walk, once the carry clip has blended in (the
        // latest if she stops short)
        const start = frames.length;
        const walking = () =>
          page.evaluate(
            () => !!document.querySelector("canvas")?.dataset.carryWalk,
          );
        // only frames counted before a check that found the flag set precede
        // the walk's end
        let walkEnd = start;
        for (let n = 0; n < 120 && frames.length < start + 9; n++) {
          await page.waitForTimeout(250);
          const seen = frames.length;
          if (!(await walking())) break;
          walkEnd = seen;
        }
        await cdp.send("Page.stopScreencast");
        console.log(
          `apartment-carry: ${frames.length} frames, walk at ${start}`,
        );
        const shot = frames[Math.min(start + 8, walkEnd - 1)];
        if (shot && walkEnd > start)
          writeFileSync("docs/screenshots/apartment-carry-walk.png", shot);
        // let the walk end and the vase go down for the final frame
        await page.waitForFunction(
          () => !document.querySelector("canvas")?.dataset.carryWalk,
        );
      },
    };
  })(),
  homeShot(
    "apartment-tv",
    [at("tv", 3, 2), at("tv-flat", 3, 4)],
    "0,3,5,0,0.3,0.5",
  ),
  homeShot(
    "apartment-catalog-wall",
    [
      at("wall-art", 0, 0, 5),
      at("wall-art-wide", 4, 0, 4),
      at("wall-shelf", 6, 0),
    ],
    "0,3,8,0,1.6,-3",
  ),
  {
    name: "jail",
    query: "room=jail",
    act: async (page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({ jail: { endsAt: Date.now() + 180_000 } }),
        );
      });
      await page.reload();
      await expect(page.getByRole("timer")).toContainText("Time left");
    },
  },
  // storefront windows from the sidewalk, so facade PRs show their glass
  {
    name: "storefront-skylark",
    query: "spot=skylark&view=full&dist=12&pitch=10",
  },
  {
    name: "storefront-galleria",
    query: "spot=galleria&view=full&dist=12&pitch=10",
  },
  { name: "precinct", query: "room=precinct" },
  // the PRECINCT building and its door from the sidewalk
  {
    name: "precinct-door",
    query: "spot=city-precinct&view=full&dist=12&pitch=10",
  },
  // spot placement: facades and street props seen from the sidewalk
  ...(
    ["patisserie", "pulse", "velvet-room", "aquarium", "arcade-square"] as const
  ).map((id) => ({
    name: `spot-${id}`,
    // wide and tilted up so the facade and props fit, as precinct-door
    query: `spot=${id}&view=full&dist=12&pitch=10`,
  })),
  // a patrol shift under way: the call text, four handlers and the 2/8 count
  {
    name: "precinct-patrol",
    query: "room=precinct",
    act: async (page) => {
      await page.getByRole("button", { name: "Start patrol" }).click();
      await page.getByRole("button", { name: /^Warn/ }).click();
      await expect(page.getByLabel("Shift")).toContainText("2/8");
    },
  },
  {
    name: "hospital",
    query: "room=hospital",
    act: async (page) => {
      await page.evaluate(() =>
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({ injury: { endsAt: Date.now() + 86_400_000 } }),
        ),
      );
      await page.reload();
      await expect(
        page.getByRole("button", { name: /Treatment/ }),
      ).toBeVisible();
    },
  },
  { name: "jail-cells", query: "room=jail&cam=0,2.2,2.4,0,0.9,-3.2" },
  {
    name: "club-pulse-mobile",
    query: "room=pulse",
    viewport: { width: 390, height: 844 },
    touch: true,
  },
  { name: "lesbian-bar", query: "room=violet-hour" },
  {
    name: "minigame-from-world",
    query: "room=velvet-room",
    act: async (page) => {
      await page
        .getByRole("button", { name: "Play Last Call at the bar" })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 120_000 });
    },
  },
  { name: "velvet-room", query: "room=velvet-room" },
  { name: "rooftop-bar", query: "room=rooftop-bar" },
  { name: "rooftop-lounge", query: "room=rooftop-bar&cam=-1,2.4,4.5,-7,0.8,1" },
  // the Meshy feather bar east of the wooden bar, and the star pergola over
  // the picnic table, at night (they are judged under night lighting)
  {
    name: "skylark-feather-bar",
    query: "room=rooftop-bar&time=22:00&cam=2.8,1.7,1.4,3.5,1,-5",
  },
  {
    name: "skylark-star-pergola",
    query: "room=rooftop-bar&time=22:00&cam=5,3.2,9,2.6,1,4.3",
  },
  { name: "sugar-rush", query: "room=sugar-rush" },
  // Sugar Rush's candy moon on its shelf over the west podium, from above and east of the dance floor, clear of the lollipops
  {
    name: "sugar-rush-moon",
    query: "room=sugar-rush&quality=low&cam=-1.5,3.0,-2.5,-4.4,2.4,-5.7",
  },
  // the twisted ribbon tree in the north-east corner, from the dance floor
  {
    name: "sugar-rush-tree",
    query: "room=sugar-rush&quality=low&cam=2.2,1.8,-1.2,5,1.3,-4.2",
  },
  { name: "warehouse", query: "room=warehouse" },
  // the Haunted House's astronomer's clock at the east end of the entry hall
  {
    name: "haunted-clock",
    query: "room=haunted-house&quality=low&cam=3.5,1.7,4.4,6.25,1.3,1.4",
  },
  // the mirror transom on its lintel over the gap, from the entry hall
  {
    name: "haunted-transom",
    query: "room=haunted-house&quality=low&cam=-3.5,1.7,4.8,-5.25,2.4,1.2",
  },
  { name: "karaoke", query: "room=karaoke" },
  {
    // the songbook: a song from the blues shelf picked in the Loft's mic panel
    name: "karaoke-songbook",
    query: "room=karaoke&quality=low&time=23:30",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.getByLabel("Song").selectOption("careless-love");
    },
  },
  {
    // a tango from the songbook's Tango group (src/game/karaoke/book/tango.ts),
    // picked in the Loft's song select: the frame shows the picked song and its
    // credit, not the group name (a closed native select can't show its groups)
    name: "karaoke-songbook-genres",
    query: "room=karaoke&quality=low&time=23:30",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.getByLabel("Song").selectOption("la-cumparsita");
    },
  },
  // a weekly night on in its venue (`?night=` sets the clock an hour into it):
  // the light takes the night's color and its decor fills the air
  ...(
    [
      ["uv-night", "mini-golf"],
      ["mall-rave", "galleria"],
      ["stargazing", "hotel-rooftop"],
      ["fashion-show", "catwalk"],
      ["haunted-late", "haunted-house"],
      ["pajama-party", "skate-diner"],
      ["night-market", "market"],
      ["poetry-slam", "bookshop"],
    ] as const
  ).map(([night, room]) => ({
    name: `night-${night}`,
    query: `room=${room}&night=${night}&quality=low&time=23:30`,
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // let the decor drift for a few frames
      await page.waitForTimeout(3_000);
    },
  })),
  // trivia night: the quiz host and the glowing pad that opens the hosted round
  ...(
    [
      ["skate-diner", "1,3,8,4.8,0.8,3.4"],
      ["wine-bar", "0,2.8,4.6,-5.3,0.8,1.2"],
    ] as const
  ).map(([room, cam]) => ({
    name: `trivia-night-${room}`,
    query: `room=${room}&night=trivia-night&quality=low&time=23:30&cam=${cam}`,
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
    },
  })),
  {
    // game-show night: the host and the glowing pad on the Hotel Rooftop
    name: "game-show-night-hotel-rooftop",
    query:
      "room=hotel-rooftop&night=game-show-night&quality=low&time=23:30&cam=1,2.4,5.5,3.9,0.8,1.4",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
    },
  },
  {
    // game-show night: a round open, the host's buzz line and the right answer lit
    name: "game-show-night-round",
    query: "room=hotel-rooftop&night=game-show-night&quality=low&time=23:30",
    act: async (page: Page) => {
      await avatarReady(page);
      await page
        .getByRole("button", { name: "Play Buzzer & Wheel with the host" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Buzzer & Wheel" });
      await expect(dialog).toBeVisible({ timeout: 120_000 });
      await dialog.getByRole("button", { name: "Play" }).click();
      await dialog.getByRole("button", { name: "Buzz in!" }).click();
      await expect(dialog.locator(".gs-answer").first()).toBeVisible();
    },
  },
  {
    // game-show night: the wheel and Buzzer & Wheel prize card after cashing out
    name: "game-show-night-payout",
    query: "room=hotel-rooftop&night=game-show-night&quality=low&time=23:30",
    act: async (page: Page) => {
      await avatarReady(page);
      await page
        .getByRole("button", { name: "Play Buzzer & Wheel with the host" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Buzzer & Wheel" });
      await expect(dialog).toBeVisible({ timeout: 120_000 });
      await dialog.getByRole("button", { name: "Play" }).click();
      await dialog.getByRole("button", { name: "Buzz in!" }).click();
      await dialog.locator(".gs-answer").first().click();
      await dialog.getByRole("button", { name: "Collect and leave" }).click();
    },
  },
  {
    // trivia night: the hosted round open, the host's welcome and a first answer
    name: "trivia-night-round",
    query: "room=skate-diner&night=trivia-night&quality=low&time=23:30",
    act: async (page: Page) => {
      // the doll loads on demand now: let the scene settle before clicking
      await avatarReady(page);
      await page
        .getByRole("button", { name: "Play Trivia Night with the host" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Trivia Night" });
      await expect(dialog).toBeVisible({ timeout: 120_000 });
      await dialog.getByRole("button", { name: "Play" }).click();
      await dialog.locator(".tt-answer").first().click();
      await expect(
        dialog.locator('.tt-answer[data-state="right"]'),
      ).toBeVisible();
    },
  },
  // trivia night: the tenth question's double-points banner, then the scoreboard
  ...(["final", "scoreboard"] as const).map((stage) => ({
    name: `trivia-night-${stage}`,
    query: "room=skate-diner&night=trivia-night&quality=low&time=23:30",
    act: async (page: Page) => {
      // the doll loads on demand now: let the scene settle before clicking
      await avatarReady(page);
      await page
        .getByRole("button", { name: "Play Trivia Night with the host" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Trivia Night" });
      await expect(dialog).toBeVisible({ timeout: 120_000 });
      // hold the question clock (a 250 ms interval) so the final outlasts the
      // capture's settle wait; every answer is still ours to click
      await page.evaluate(() => {
        const real = window.setInterval.bind(window);
        // Reflect.set: the DOM's overloaded setInterval type can't be assigned
        Reflect.set(
          window,
          "setInterval",
          (fn: TimerHandler, ms?: number, ...a: unknown[]) =>
            ms === 250 ? 0 : real(fn, ms, ...a),
        );
      });
      await dialog.getByRole("button", { name: "Play" }).click();
      // nine quick picks (the first answer each time), up to the final
      for (let n = 1; n <= 9; n++) {
        await dialog.getByText(`Question ${n} of 10`).waitFor();
        await dialog.locator(".tt-answer").first().click();
      }
      await expect(dialog.getByText("Final: double points")).toBeVisible({
        timeout: 10_000,
      });
      if (stage === "final") return;
      await dialog.locator(".tt-answer").first().click();
      await expect(
        dialog.getByText(/points? for your team tonight/),
      ).toBeVisible({ timeout: 10_000 });
    },
  })),
  // the same nights from further back: the whole hall, and the whole course
  ...(
    [
      ["mall-rave", "galleria", "-10,7,9.4,3,0.5,-2"],
      ["mall-rave", "sugar-rush", ""],
      ["uv-night", "laser-tag", ""],
      // the other stargazing venue, from its default (night) camera
      ["stargazing", "rooftop-bar", ""],
      ["uv-night", "mini-golf", "0,6,12,0,0,0"],
      // looking up past the towers at the stargazing sky
      ["stargazing", "hotel-rooftop", "2,1.8,8,-6,34,-70"],
      // and across the open side of the deck, horizon and all
      ["stargazing", "hotel-rooftop", "0,2,0,3,12,40"],
    ] as const
  ).map(([night, room, cam]) => ({
    name: `night-${night}-${room}${cam === "0,2,0,3,12,40" ? "-open" : ""}`,
    query: `room=${room}&night=${night}&quality=low&time=23:30${cam ? `&cam=${cam}` : ""}`,
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(4_000);
    },
  })),
  { name: "bowling", query: "room=bowling" },
  { name: "bowling-concourse", query: "room=bowling&cam=0,2.4,9.8,0,0.6,5" },
  // the Meshy trophy on its plinth, the shoe counter and right wall behind it
  {
    name: "bowling-trophy",
    query: "room=bowling&cam=-3.4,1.75,9.9,2.2,0.85,8.8",
  },
  { name: "arcade-bar", query: "room=arcade-bar" },
  { name: "orbit", query: "room=orbit" },
  { name: "la-noche", query: "room=la-noche" },
  { name: "mini-golf", query: "room=mini-golf" },
  { name: "dome", query: "room=dome" },
  {
    name: "kamayan-hall",
    query: "room=kamayan-hall&time=12:00&date=2026-12-23",
  },
  // indoor windows follow ?time= (issue #110): the same room at noon and at night
  {
    name: "window-sky-apartment-noon",
    query: "room=apartment&quality=low&time=12:00",
  },
  {
    name: "window-sky-apartment-night",
    query: "room=apartment&quality=low&time=23:00",
  },
  {
    name: "window-sky-kamayan-noon",
    query: "room=kamayan-hall&time=12:00&cam=0,1.7,1,0,2,-6",
  },
  {
    name: "window-sky-kamayan-night",
    query: "room=kamayan-hall&time=23:00&cam=0,1.7,1,0,2,-6",
  },
  { name: "galleria", query: "room=galleria&time=12:00&date=2026-12-23" },
  // the atrium's runway arch and halo pedestals (Meshy), from the concourse
  {
    name: "galleria-arch",
    query: "room=galleria&cam=-0.5,3.4,6.5,8,1.8,-4",
  },
  { name: "roller-rink", query: "room=roller-rink" },
  { name: "skatepark", query: "room=skatepark" },
  { name: "gridiron", query: "room=gridiron" },
  { name: "driving-range", query: "room=driving-range" },
  { name: "marina", query: "room=marina" },
  {
    name: "marina-derby",
    query: "room=marina&contest=marina-derby",
  },
  {
    name: "marina-fishing-props",
    query:
      "room=marina&quality=ultra&at=0,-11.2&cam=1.3,1.6,-11.2,0.6,1.1,-11.92",
  },
  {
    // from the promenade junction back to the gateway and the sail monument
    name: "marina-gateway",
    query: "room=marina&quality=low&cam=1.5,2.2,0.8,-0.8,2,8.4",
  },
  {
    // the sail monument beside the first promenade junction
    name: "marina-monument",
    query: "room=marina&quality=low&cam=0.4,2.4,0.9,-3.3,1.3,4.3",
  },
  {
    // the tide gauge and the inshore catch trophy beside the fishing spot
    name: "marina-dock-decor",
    query: "room=marina&quality=low&cam=0,1.7,-5.6,0,0.8,-10",
  },
  {
    // out past the dock end: the liner on the horizon, the tall ships beside the course
    name: "marina-fleet",
    query: "room=marina&view=room&cam=0,3.2,-8,0,5,-38",
    act: fleetReady,
  },
  { name: "yacht", query: "room=yacht" },
  { name: "courtside", query: "room=courtside" },
  { name: "catwalk", query: "room=catwalk" },
  { name: "catwalk-theme", query: "room=catwalk&theme=y2k" },
  { name: "mermaid-cove", query: "room=mermaid-cove" },
  {
    name: "mermaid-cove-beach",
    query: "room=mermaid-cove&quality=low&cam=0,4.5,-5.2,0,1.25,6.5",
  },
  {
    name: "mermaid-cove-rocks",
    query: "room=mermaid-cove&cam=-2,2.4,1.5,-6.5,1.1,-3.3",
  },
  { name: "open-water", query: "room=open-water" },
  { name: "open-water-whale", query: "room=open-water&cam=8,4,-40,8,-1,-64" },
  { name: "open-water-full", query: "room=open-water&view=full" },
  { name: "reef-dive", query: "room=reef-dive" },
  {
    // the reef's newer residents: cardinalfish and cowfish near the wreck
    name: "reef-dive-schools",
    query: "room=reef-dive&quality=low&cam=-2,1.6,-8,-9,1.4,-17",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "reef-dive-wrasse",
    query: "room=reef-dive&quality=low&cam=8,1.6,-12,19,1.8,-20",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "reef-dive-cardinal",
    query: "room=reef-dive&quality=low&cam=-8,1.6,-14.2,-8,1.3,-17",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "reef-dive-parrot",
    query: "room=reef-dive&quality=low&cam=15.2,1.9,-10,18,1.8,-10",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "reef-dive-gramma",
    query: "room=reef-dive&quality=low&cam=-15.3,1.6,-6,-18,1.3,-6",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "reef-dive-deep",
    query: "room=reef-dive&at=3,-14&yaw=3.14&view=full",
  },
  {
    // swimming out past the lane buoys, strokes and all, fish below
    name: "open-water-swim",
    query: "room=open-water&at=2,-9&yaw=3.14&view=full",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.keyboard.down("w");
      await page.waitForTimeout(6_000);
    },
  },
  {
    // a diver on the reef: tank, mask, bubbles, the gauge, the log
    name: "reef-dive-swim",
    query: "room=reef-dive&at=0,-4&yaw=3.14&view=full",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.keyboard.down("w");
      await page.waitForTimeout(6_000);
    },
  },
  { name: "skate-diner", query: "room=skate-diner&time=12:00&date=2026-12-23" },
  { name: "museum", query: "room=museum" },
  { name: "museum-relay-lobby", ...museumRelayReview("lobby") },
  { name: "museum-relay-round", ...museumRelayReview("running") },
  {
    name: "museum-donations",
    query: "room=museum&quality=low&at=-2.9,3.6",
    live: true,
    act: async (page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            finds: ["downtown-1", "downtown-2", "downtown-3"],
            donations: ["city:downtown-1", "city:downtown-2"],
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("group", { name: "Games here" })
        .getByRole("button", { name: "Donations" })
        .click({ timeout: 150_000 });
    },
  },
  { name: "salon", query: "room=salon&time=12:00&date=2026-12-23" },
  { name: "laser-tag", query: "room=laser-tag" },
  { name: "market", query: "room=market&time=12:00&date=2026-12-23" },
  {
    name: "market-produce",
    query:
      "room=market&time=12:00&date=2026-12-23&at=-3.2,3.1&cam=-1.5,1.7,5.2,-6.5,1.1,3.1",
  },
  {
    name: "vending-menu",
    query: "room=market&at=7,-2.8",
    act: async (page) => {
      await expect(
        page.getByRole("region", { name: "Vending machine" }),
      ).toBeVisible({ timeout: 150_000 });
    },
  },
  { name: "paintball", query: "room=paintball" },
  { name: "music-studio", query: "room=music-studio" },
  { name: "zoo", query: "room=zoo" },
  {
    name: "zoo-trophy-high",
    query: "room=zoo&quality=ultra&at=-5,12&cam=-4.6,1.8,12.4,-6,1.05,10.2",
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.petTrophyDetail === "high",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "zoo-trophy-low",
    query: "room=zoo&quality=low&at=-5,12&cam=-4.6,1.8,12.4,-6,1.05,10.2",
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.petTrophyDetail ===
          "medium",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "zoo-pet-show",
    query: "room=zoo&quality=low&debug=1",
    live: true,
    act: async (page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            pet: {
              kind: "cat",
              name: "Mochi",
              adoptedAt: 1,
              fedAt: Date.now(),
              training: {
                bond: 25,
                skills: { sit: 7, stay: 5, come: 4 },
                bestShow: 80,
                shows: 4,
                lastPractice: 0,
              },
            },
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("group", { name: "Games here" })
        .getByRole("button", { name: "Pet show" })
        .click({ timeout: 150_000 });
      await expect(
        page.getByRole("region", { name: "Pet show" }),
      ).toContainText("Silver");
    },
  },
  // close on the savanna: the static giraffes and the zebras
  { name: "zoo-savanna", query: "room=zoo&cam=-8,3.2,-1,-13,1,-9" },
  // close on the elephants and the lions' rocks
  { name: "zoo-elephants", query: "room=zoo&cam=8,3.4,-1,13,1.2,-9" },
  // the big cats' rocks (lions and tigers) and the woods (bear and elk)
  { name: "zoo-bigcats", query: "room=zoo&cam=-13,3.2,-2.5,-13,1,4" },
  {
    name: "park-deer",
    query:
      "room=city&quality=high&time=14:00&at=268,-279&cam=277,26,-250,277,0,-277",
    act: furnitureReady,
  },
  { name: "zoo-woods", query: "room=zoo&cam=0,7,2,0,1,-6.2" },
  { name: "forest", query: "room=forest" },
  // the vending machines in Skyline Supply, Player 2 and the Boardwalk Arcade
  { name: "vending-market", query: "room=market&cam=6.4,1.6,-1.2,8.6,1,-2.8" },
  {
    name: "vending-arcade-bar",
    query: "room=arcade-bar&cam=-1,1.8,4.4,-5.6,1,4.4",
  },
  {
    name: "vending-boardwalk-arcade",
    query: "room=boardwalk-arcade&cam=-6,1.8,5.2,-8.6,1,3.9",
  },
  // Larkspur's meadow glade and the garden's beds, with their butterflies
  {
    name: "butterflies-meadow",
    query: "room=forest&cam=6,2.6,16,16,1,5",
  },
  { name: "butterflies-garden", query: "room=garden&cam=0,3,12,0,1,0" },
  { name: "forest-path", query: "room=forest&cam=2,3,2,-1,1.2,-10" },
  { name: "forest-top", query: "room=forest&cam=0,26,8,0,0,-4" },
  { name: "forest-creek", query: "room=forest&cam=2,7,-4,1,0,-14" },
  { name: "forest-lookout", query: "room=forest&cam=7,3.4,-34,7,1.6,-46" },
  { name: "dealership", query: "room=dealership&time=12:00&date=2026-12-23" },
  // the two unbadged showpieces on their plinths, from the aisle
  {
    name: "dealership-saloon",
    query: "room=dealership&cam=-9.2,2.6,7.6,-10.6,0.8,1.2",
  },
  {
    name: "dealership-concept",
    query: "room=dealership&cam=11.8,3.2,6.8,10.6,0.7,0",
  },
  { name: "jazz-club", query: "room=jazz-club" },
  // the Meshy brass wall sculpture behind the band: from the floor, and from a table
  { name: "jazz-club-stage", query: "room=jazz-club&cam=0,2.2,0.5,0,1.5,-7" },
  {
    name: "jazz-club-seated",
    query: "room=jazz-club&cam=-1,1.5,3,0.5,1.6,-7",
  },
  { name: "vinyl-vault", query: "room=vinyl-vault&time=12:00&date=2026-12-23" },
  // the sound crown (Meshy) arching behind the counter's clerk, from the shop floor
  {
    name: "vinyl-vault-crown",
    query: "room=vinyl-vault&cam=2.2,2.0,3.4,5.8,1.3,-2.7",
  },
  { name: "back-room", query: "room=back-room" },
  // the Meshy sunburst fireplace on the south wall of the west lounge
  {
    name: "back-room-fireplace",
    query: "room=back-room&cam=-1,2.2,0,-6.3,1,6",
  },
  {
    name: "back-room-lounge",
    query: "room=back-room&cam=-3,3,-3,-6.3,1,5.5",
  },
  { name: "tiki-bar", query: "room=tiki-bar" },
  {
    name: "thrift-temple",
    query: "room=thrift-temple&time=12:00&date=2026-12-23",
  },
  // the Orchid Rail on the back wall, seen along the aisle between the round rack and the long rails
  {
    name: "thrift-temple-rail",
    query: "room=thrift-temple&quality=low&cam=3.4,1.7,-2.2,3.6,1.0,-7.3",
  },
  {
    name: "espresso-lab",
    query: "room=espresso-lab&time=12:00&date=2026-12-23",
  },
  // the Meshy roaster on the back counter, over the bar from the cafe floor
  {
    name: "espresso-lab-roaster",
    query: "room=espresso-lab&cam=-1.2,2.3,1.4,1,1.5,-5.6",
  },
  // a finished barista shift: empty cups count as wrong orders, so the shift
  // ends after eight and the panel shows the pay slip (game/economy/shifts.ts)
  {
    name: "barista-pay-slip",
    query: "room=espresso-lab&time=12:00&date=2026-12-23",
    act: async (page) => {
      const panel = page.getByRole("region", { name: "Barista station" });
      await panel
        .getByRole("button", { name: "Start a shift" })
        .click({ timeout: 150_000 });
      for (let i = 0; i < 8; i++)
        await panel.getByRole("button", { name: "Hand it over" }).click();
      await expect(panel).toContainText(/Paid \d+ coins/);
    },
  },
  // the shift that reaches a new rank (barista 2 worked, the third promotes):
  // the slip adds the promotion line (game/economy/careers.ts)
  {
    name: "barista-promotion",
    query: "room=espresso-lab&time=12:00&date=2026-12-23",
    act: async (page) => {
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        const shifts = { day: 0, today: 0, worked: { barista: 2 } };
        localStorage.setItem(key, JSON.stringify({ ...save, shifts }));
      });
      await page.reload();
      const panel = page.getByRole("region", { name: "Barista station" });
      await panel
        .getByRole("button", { name: "Start a shift" })
        .click({ timeout: 150_000 });
      const { completeBaristaShift } = await import("../../e2e/barista.ts");
      await completeBaristaShift(panel);
      await expect(panel).toContainText("Promoted to Cafe");
    },
  },
  // the game menu's Careers group with some shifts worked
  {
    name: "careers-menu",
    query: "room=city&view=full",
    act: async (page) => {
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        const worked = { ramen: 6, "halo-halo": 3, barista: 3, feeding: 1 };
        localStorage.setItem(
          key,
          JSON.stringify({ ...save, shifts: { day: 0, today: 0, worked } }),
        );
      });
      await page.reload();
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.locator("details[data-career='chef'] summary").click();
      await page.locator("details[data-career='cafe'] summary").click();
      await expect(page.locator("details[data-career='chef']")).toContainText(
        "Line cook",
      );
    },
  },
  // a finished patrol: eight calls answered and the pay slip
  {
    name: "precinct-payslip",
    query: "room=precinct",
    act: async (page) => {
      await page.getByRole("button", { name: "Start patrol" }).click();
      const panel = page.getByRole("region", { name: "Patrol" });
      for (let i = 0; i < 8; i++) {
        await expect(panel.getByLabel("Shift")).toContainText(`${i + 1}/8`);
        await panel.getByRole("button", { name: /^Warn/ }).click();
      }
      await expect(
        panel.getByRole("status").filter({ hasText: "Paid" }),
      ).toContainText("Street XP");
    },
  },
  // the careers menu with the Police career opened (a patrol shift worked)
  {
    name: "careers-menu-police",
    query: "room=city&view=full",
    act: async (page) => {
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        localStorage.setItem(
          key,
          JSON.stringify({
            ...save,
            shifts: { day: 0, today: 0, worked: { patrol: 4 } },
          }),
        );
      });
      await page.reload();
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      const cop = page.locator("details[data-career='cop']");
      await cop.locator("summary").click();
      // open and showing its ranks, not just a visible summary
      await expect(cop).toHaveAttribute("open", "");
      await expect(cop).toContainText("Officer");
      await cop.scrollIntoViewIfNeeded();
    },
  },
  { name: "hotel-rooftop", query: "room=hotel-rooftop" },
  { name: "bookshop", query: "room=bookshop&time=12:00&date=2026-12-23" },
  { name: "patisserie", query: "room=patisserie&time=12:00&date=2026-12-23" },
  {
    name: "patisserie-case",
    query: "room=patisserie&cam=-2,2.0,-0.6,-1,0.95,-4",
  },
  { name: "clay-day", query: "room=pottery" },
  {
    name: "clay-day-keepsakes",
    query: "room=pottery&quality=ultra&cam=0.5,2.8,-3.6,0.4,2.5,-4.85",
  },
  {
    name: "clay-day-crafting",
    query: "room=pottery&quality=low",
    live: true,
    act: async (page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            farm: { groceries: { wheat: 3 } },
            garden: { produce: { sunflower: 1 } },
            crafts: {
              records: { "paper-star": { crafted: 5, owned: 5, best: 95 } },
            },
          }),
        );
      });
      await page.reload();
      await page
        .getByRole("group", { name: "Games here" })
        .getByRole("button", { name: "Craft workshop" })
        .click({ timeout: 150_000 });
      await page
        .getByRole("region", { name: "Craft workshop" })
        .getByRole("button", { name: "Woven keepsake basket" })
        .click();
    },
  },
  { name: "florist", query: "room=florist&time=12:00&date=2026-12-23" },
  // the Night-Bloom Fan on the counter, seen from where a shopper stands
  {
    name: "florist-fan",
    query: "room=florist&quality=low&cam=0.4,1.9,0.2,1.0,1.4,-3.7",
  },
  { name: "gallery", query: "room=gallery" },
  {
    name: "gallery-mobile",
    query: "room=gallery&quality=low&cam=-0.9,1.7,4.6,-0.9,3.4,0.4",
  },
  {
    name: "gallery-fold",
    query: "room=gallery&quality=low&cam=-4.4,1.7,0.2,-7.6,1,-2.1",
  },
  { name: "surf-shack", query: "room=surf-shack" },
  { name: "boardwalk-arcade", query: "room=boardwalk-arcade" },
  // the trophy displays: each Meshy trophy with the floor and a wall or fixture round it
  {
    name: "karaoke-trophy",
    query: "room=karaoke&quality=low&cam=1.0,1.8,3.9,5.5,1.2,0.5",
  },
  {
    name: "speedway-trophy",
    query: "room=speedway&quality=low&cam=-1.5,2.6,3.8,2.6,1.0,-4.6",
  },
  {
    name: "boardwalk-arcade-trophy",
    query: "room=boardwalk-arcade&quality=low&cam=5.4,1.7,5.6,6.05,1.2,2.1",
  },
  {
    name: "surf-shack-trophy",
    query: "room=surf-shack&quality=low&cam=2.2,1.9,5.8,4.8,1.45,4.45",
  },
  {
    name: "skatepark-trophy",
    query: "room=skatepark&quality=low&cam=1.0,4.6,4.5,4.7,2.9,-3.3",
  },
  {
    name: "catwalk-backstage",
    query: "room=catwalk&quality=low&theme=y2k&cam=-3.5,2.4,-3,-7.4,1.0,-7.6",
  },
  {
    name: "catwalk-rails",
    query: "room=catwalk&quality=low&theme=y2k&cam=3,3.4,2,7.5,1,-7",
  },
  {
    name: "catwalk-trophy",
    query: "room=catwalk&quality=low&cam=-1.2,1.9,5.2,-7,1.0,7.6",
  },
  // Little Manila's Meshy decor: Kamayan Hall's proscenium, centerpiece and cook-off trophy,
  // and the Halo-Halo Haus crown over its door (seen from the sidewalk across the street)
  {
    name: "kamayan-proscenium",
    query: "room=kamayan-hall&quality=low&cam=1.2,1.7,2.8,5.85,1.5,-2.2",
  },
  {
    name: "kamayan-centerpiece",
    query: "room=kamayan-hall&quality=low&cam=-2.6,2.0,0.9,-0.28,0.9,-1.6",
  },
  {
    name: "kamayan-cookoff-trophy",
    query: "room=kamayan-hall&quality=low&cam=3.4,1.7,-2.6,5.4,1.2,-5.3",
  },
  // seen from the sidewalk side of the missing front wall, the stand faces the street
  {
    name: "ube-bakery-window-display",
    query: "room=ube-bakery&quality=low&cam=-2.0,1.5,7.8,-2.6,0.65,4.95",
  },
  {
    name: "halo-halo-haus-crown",
    query:
      "room=city&at=-314,131&view=room&cam=-316,1.7,128,-310,4.8,135.4&quality=low&time=15:00",
  },
  // Beachside's Meshy decor on the deck: a conch shower at a beach access, a
  // shell seat beside a bench, and both on the deck (the widest view); 15:30,
  // not 15:00, because the parade sets off every 1.5 h from midnight and fills the lane
  {
    name: "beachside-conch-shower",
    query:
      "room=city&at=-1,296&view=room&cam=0.2,1.7,296,-1.2,1.3,289.4&quality=low&time=15:30",
  },
  {
    name: "beachside-shell-seat",
    query:
      "room=city&at=82,296&view=room&cam=81.5,3.2,296,83,0.7,288.8&quality=low&time=15:30",
  },
  {
    name: "beachside-deck-wide",
    query:
      "room=city&at=80,283.5&view=room&cam=82,3.2,281,66,0.8,289&quality=low&time=15:30",
  },
  // Lagoon Links' Meshy decor: the black-pearl shell on the concourse, and the
  // copper shell cup on the scorecard, both seen from where a golfer stands
  {
    name: "lagoon-links-pearl",
    query: "room=mini-golf&quality=low&cam=1.5,2.0,8.9,2.7,0.7,5.4",
  },
  {
    name: "lagoon-links-shell-cup",
    query: "room=mini-golf&quality=low&cam=3.0,1.7,8.7,4.0,1.3,7.4",
  },
  { name: "drive-in", query: "room=drive-in" },
  { name: "wine-bar", query: "room=wine-bar" },
  { name: "video-store", query: "room=video-store" },
  // the Laserdisc Crescent at the gondola's end, seen from the door side
  {
    name: "video-store-moon",
    query: "room=video-store&quality=low&cam=1.6,2.3,5.7,-2.0,0.9,1.9",
  },
  {
    name: "green-haze",
    query: "room=green-haze&adult=1&time=12:00&date=2026-12-23",
  },
  {
    name: "green-haze-stock",
    query:
      "room=green-haze&adult=1&time=12:00&date=2026-12-23&quality=high&cam=-2.9,2.6,-0.9,-4.8,1.1,-3.8",
  },
  { name: "piercing", query: "room=piercing&time=12:00&date=2026-12-23" },
  // the jewelry case tab: a spot picked, the Earlobes' pieces with prices
  {
    name: "jewelry-counter",
    query: "room=piercing&time=12:00&date=2026-12-23",
    live: true,
    act: async (page: Page) => {
      await page
        .getByRole("radiogroup", { name: "Counter", exact: true })
        .getByRole("radio", { name: "Jewelry case", exact: true })
        .click();
      await page.getByRole("button", { name: /Statement hoop/ }).click();
      await page
        .getByRole("list", { name: "Metal", exact: true })
        .scrollIntoViewIfNeeded();
    },
  },
  {
    name: "halo-halo-cafe",
    query: "room=halo-halo-cafe&time=12:00&date=2026-12-23",
  },
  { name: "ramen-shop", query: "room=ramen-shop&time=12:00&date=2026-12-23" },
  { name: "sushi-bar", query: "room=sushi-bar" },
  { name: "lune", query: "room=lune" },
  { name: "bistro", query: "room=bistro" },
  { name: "gym", query: "room=gym" },
  {
    name: "boxing-gym",
    query: "room=city&at=156,-75.9&cam=159,3.4,-71.8,156,1,-77.6&time=12:00",
    act: async (page) => {
      // The initial still frames can finish before the lazy gym props load.
      await page.waitForFunction(
        () => {
          const probe: unknown = Reflect.get(window, "__dd");
          if (typeof probe !== "object" || !probe) return false;
          const scene: unknown = Reflect.get(probe, "scene");
          if (typeof scene !== "object" || !scene) return false;
          const getObject: unknown = Reflect.get(scene, "getObjectByName");
          if (typeof getObject !== "function") return false;
          const bag: unknown = Reflect.apply(getObject, scene, [
            "detail-punching-bag",
          ]);
          if (typeof bag !== "object" || !bag) return false;
          const children: unknown = Reflect.get(bag, "children");
          return Array.isArray(children) && children.length > 0;
        },
        null,
        { timeout: 240_000 },
      );
    },
  },
  {
    name: "boxing-gym-door",
    query: "spot=boxing-gym&view=full&dist=12&pitch=10",
  },
  {
    name: "boxing-sparring",
    query: "room=city&at=156,-75.9",
    act: async (page) => {
      await page.getByRole("button", { name: "Spar with trainer" }).click();
      await expect(
        page.getByRole("region", { name: "Sparring" }),
      ).toBeVisible();
    },
  },
  { name: "stadium", query: "room=stadium" },
  { name: "velvet-room-full-look", query: "room=velvet-room&view=full" },
  { name: "velvet-room-detail", query: "room=velvet-room&view=detail" },
  {
    // the scalloped bar with its stools, and the moon crown behind the dancers
    name: "velvet-room-bar",
    query: "room=velvet-room&quality=low&cam=-1.4,1.9,3.9,-1.6,1.2,-3",
  },
  {
    // the moon crown hung over the dance floor, seen from above and the south
    name: "velvet-room-crown",
    query: "room=velvet-room&quality=low&cam=-2.4,5.2,5.6,-2.4,2.4,1.5",
  },
  {
    // the crescent banquette on the east wall, from the dance floor
    name: "velvet-room-banquette",
    query: "room=velvet-room&quality=low&cam=1.2,1.9,3.8,5,0.7,0.7",
  },
  { name: "club-pulse-detail", query: "room=pulse&view=detail" },
  { name: "lesbian-bar-detail", query: "room=violet-hour&view=detail" },
  { name: "plaza-detail", query: "room=plaza&view=detail" },
  { name: "plaza", query: "room=plaza" },
  { name: "plaza-face", query: "room=plaza&view=face" },
  {
    // the sun beds, their towels and the umbrellas, from the pool's far side
    name: "water-park-loungers",
    query: "room=water-park&cam=-3,2.6,11.5,1,0.4,5.6",
  },
  { name: "water-park-wide", query: "room=water-park" },
  { name: "water-park-swimsuit", query: "room=water-park&view=full" },
  {
    name: "water-park-slide",
    query: "room=water-park&slide=0.45",
    live: true,
  },
  {
    name: "water-park-mobile",
    query: "room=water-park",
    viewport: { width: 390, height: 844 },
  },
  { name: "amusement-park-wide", query: "room=amusement-park" },
  {
    name: "photo-booth-exterior",
    query: "room=amusement-park&at=-7.9,-7.4&yaw=1.57&view=full&dist=5",
  },
  {
    name: "photo-booth-print",
    query: "room=amusement-park&at=-7.9,-7.4",
    act: takeBoothPrint,
  },
  {
    name: "apartment-photos",
    query: "room=amusement-park&at=-7.9,-7.4",
    act: async (page) => {
      await takeBoothPrint(page);
      await page.goto(
        `${BASE}/?room=apartment&quality=low&still=1&cam=1.5,2.15,0,-3.92,1.95,0`,
        { timeout: 300_000 },
      );
      await expect(
        page.getByRole("img", { name: "3D room view" }),
      ).toHaveAttribute("data-apartment-photos", "1", { timeout: 120_000 });
    },
  },
  {
    name: "amusement-park-coaster",
    query: "room=amusement-park&ride=coaster",
    live: true,
  },
  {
    // the Starlight's station roof and crest from the cobbled path, the queue portal below
    name: "starlight-station",
    query: "room=amusement-park&quality=low&cam=5.2,2.9,-27,-1.8,3.4,-36.5",
  },
  {
    // through the queue portal to the boarding ring, the roof and crest over the track
    name: "starlight-queue",
    query: "room=amusement-park&quality=low&cam=-3.4,1.7,-29.4,-2.6,3.0,-36",
  },
  {
    // the Mango Ube Comet cart in the west line of booths, from the midway's middle
    name: "midway-cart",
    query: "room=amusement-park&quality=low&cam=-3.6,2.4,-1.2,-10.9,1.1,-2",
  },
  {
    // the star signal beside the lane to the toy train's station, from the lane's north end
    name: "kiddie-signal",
    query: "room=amusement-park&quality=low&cam=31.6,2.4,-11,30.3,1.2,-19",
  },
  {
    // the marquee sculpture on its plinth, from the lane that runs to the Starship's ring
    name: "starship-sculpture",
    query:
      "room=amusement-park&quality=low&cam=-16.4,2.6,-40.5,-17.35,1.4,-47.6",
  },
  {
    // Kiddie Land from the east lot: the toy train on its oval, the station
    name: "kiddie-land",
    query: "room=amusement-park&quality=low&at=31,-14&cam=29,5.5,-9,40,0.6,-22",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the train circles on its own clock: let it get off the station
      await page.waitForTimeout(5_000);
    },
  },
  {
    // the whole loop from above, a rider a few seconds into the lap
    name: "kiddie-train-top",
    query:
      "room=amusement-park&quality=low&ride=kiddie-train&cam=40,14,-12,40,0,-23",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.rideState === "riding",
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(16_000);
    },
  },
  {
    // a rider in the first wagon, mid-lap (the slow software renderer draws a frame every few seconds)
    name: "kiddie-train-ride",
    query: "room=amusement-park&quality=low&ride=kiddie-train",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.rideState === "riding",
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(16_000);
    },
  },
  {
    name: "amusement-park-mobile",
    query: "room=amusement-park",
    viewport: { width: 390, height: 844 },
  },
  { name: "aquarium", query: "room=aquarium" },
  {
    // the reef wall's school, close to the right glass
    name: "aquarium-reefwall",
    query: "room=aquarium&quality=low&cam=0,1.9,-6.5,7,1.8,0",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  {
    name: "aquarium-reefwall-b",
    query: "room=aquarium&quality=high&cam=3,2.2,5.5,7,1.8,-2",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      // the fish are skinned GLBs that stream in after the first frames
      await page.waitForTimeout(4_000);
    },
  },
  { name: "ice-rink", query: "room=ice-rink" },
  { name: "haunted-house", query: "room=haunted-house" },
  // the escape's first room: the front hall dressed as a set, three doors ahead
  {
    name: "haunted-escape",
    query: "room=haunted-house",
    act: async (page) => {
      await page
        .getByRole("button", { name: "Step inside" })
        .click({ timeout: 150_000 });
      await expect(page.locator("canvas")).toHaveAttribute(
        "data-haunted-set",
        /^[a-z]+$/,
      );
      // the shot camera eases out to the hall: give it time to settle
      await page.waitForTimeout(10_000);
    },
  },
  {
    name: "haunted-escape-wide",
    query: "room=haunted-house",
    viewport: { width: 2400, height: 800 },
    act: async (page) => {
      await page
        .getByRole("button", { name: "Step inside" })
        .click({ timeout: 150_000 });
      await expect(page.locator("canvas")).toHaveAttribute(
        "data-haunted-set",
        /^[a-z]+$/,
      );
      // the shot camera eases out to the hall: give it time to settle
      await page.waitForTimeout(10_000);
    },
  },
  // your adopted pet beside you in the city, and asleep in its bed at home
  petShot("pet-city", "room=city&view=full&time=12:00", "husky", "Biscuit"),
  petShot("pet-home", "room=apartment", "shibainu", "Kiko"),
  petShot("pet-lab", "room=city&view=full&time=12:00", "labrador", "Maple"),
  // Vix at the piercing parlor greets a player she has known for weeks and
  // not seen for twenty days (a returning-greeting bubble, by name)
  {
    name: "npc-returning",
    query: "room=piercing&time=12:00&date=2026-12-23",
    live: true,
    act: async (page) => {
      // the capture waits out 8 quiet seconds and the bubble lasts 6: keep it up
      await page.addInitScript(() => {
        const native = window.setTimeout.bind(window);
        const slowBubble = (
          handler: TimerHandler,
          ms?: number,
          ...args: unknown[]
        ) => native(handler, ms === 6000 ? 600_000 : ms, ...args);
        Reflect.set(window, "setTimeout", slowBubble);
      });
      await page.evaluate(() => {
        const day = Math.floor(Date.now() / 86_400_000);
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            name: "Dana",
            onboarded: true,
            npcs: { "piercing:vix": { visits: 6, last: day - 20 } },
          }),
        );
      });
      await page.reload();
      await expect(page.locator(".bubble")).toBeVisible({ timeout: 150_000 });
    },
  },
  // Sloane greets with this week's runway theme (a speech bubble naming Y2K)
  {
    name: "catwalk-sloane",
    query: "room=catwalk&quality=low&theme=y2k&cam=2,2.4,4.8,4.6,1.5,7.6",
    live: true,
    act: async (page) => {
      // the capture waits out 8 quiet seconds and the bubble lasts 6: keep it up
      await page.addInitScript(() => {
        const native = window.setTimeout.bind(window);
        const slowBubble = (
          handler: TimerHandler,
          ms?: number,
          ...args: unknown[]
        ) => native(handler, ms === 6000 ? 600_000 : ms, ...args);
        Reflect.set(window, "setTimeout", slowBubble);
      });
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({ name: "Dana", onboarded: true }),
        );
      });
      await page.reload();
      await expect(page.locator(".bubble")).toBeVisible({ timeout: 150_000 });
    },
  },
  // Little Manila's food street: the carinderia's patchwork canopy and the
  // Turo-Turo's mango awning, from across the street and from the sidewalk
  {
    name: "little-manila-market-street",
    query:
      "room=city&quality=low&time=12:00&at=-327,56&cam=-326,2.2,50,-310,3.8,56",
  },
  {
    name: "little-manila-market-sidewalk",
    query:
      "room=city&quality=low&time=12:00&at=-313,46&cam=-313.4,1.6,45,-310,3.4,54",
  },
  // Skyline B (#924, #925, #927): the Vesper Hotel's canopy and roof planters,
  // City Trust's grille and the Skydeck's roof pavilion. Every camera is
  // pinned. The street pieces are seen from the sidewalk; the roof pieces from
  // up in the air, where OrbitControls levels a `view=room` camera to its
  // target's height, so those pins sit at roof height.
  {
    name: "vesper-hotel-canopy",
    query: "room=city&quality=low&time=12:00&at=32,36&cam=27,1.7,38,32,4,48",
  },
  {
    name: "vesper-hotel-roof",
    query:
      "room=city&view=room&quality=low&time=12:00&at=32,36&cam=32,58,12,32,54,50",
  },
  {
    name: "skydeck-roof",
    query:
      "room=city&view=room&quality=low&time=12:00&at=32,100&cam=32,40,98,32,36,114",
  },
  {
    name: "skydeck-roof-dusk",
    query:
      "room=city&view=room&quality=low&time=19:30&at=60,100&cam=64,42,100,32,36,114",
  },
  {
    name: "commute-morning",
    query:
      "room=city&quality=low&time=08:00&at=-24,11&cam=-20,2.5,14,-27,1.2,8",
    live: true,
    act: furnitureReady,
  },
  {
    name: "commute-evening",
    query:
      "room=city&quality=low&time=18:00&at=-24,11&cam=-20,2.5,14,-27,1.2,8",
    live: true,
    act: furnitureReady,
  },
  {
    name: "street-food-closed",
    query:
      "room=city&quality=low&time=04:00&weather=clear&at=246,-267.4&cam=246,2.1,-265,246,1.2,-270",
    live: true,
    act: furnitureReady,
  },
  {
    name: "night-market-closed",
    query:
      "room=city&quality=low&time=04:00&at=313,53&cam=318,1.7,53,300,1.9,53",
  },
  {
    name: "boardwalk-overnight",
    query:
      "room=city&quality=low&time=04:00&at=40,283&cam=-10,2.2,284,90,1.8,283.5",
  },
  {
    name: "thrift-closed",
    query: "room=thrift-temple&time=04:00&date=2026-12-23",
  },
  {
    name: "transit-kiosk-close",
    query:
      "room=city&quality=ultra&time=08:00&at=-29,10.5&cam=-27.5,1.6,8,-27.5,0.95,10.5",
    live: true,
    act: furnitureReady,
  },
  {
    name: "transit-terminal-close",
    query:
      "room=city&quality=ultra&time=08:00&at=71,-105&cam=69.8,1.6,-103.5,72.5,0.9,-103.5",
    live: true,
    act: furnitureReady,
  },
  // the night market's moon gate: from across the street at dusk, and from the
  // cross street's sidewalk looking down the lane through its opening
  {
    name: "night-market-gate",
    query:
      "room=city&quality=low&time=20:30&at=322,53&cam=322.5,2.4,45,308.8,1.9,53",
  },
  {
    name: "night-market-gate-sidewalk",
    query:
      "room=city&quality=low&time=12:00&at=313,53&cam=318,1.7,53,300,1.9,53",
  },
  // the Jade Tea House's lantern finial at dusk: from its sidewalk, and from
  // a hundred meters down the avenue (the distant view)
  {
    name: "east-district-finial",
    query:
      "room=city&quality=low&time=19:30&at=210,9&cam=210,1.7,9,208.5,22,-16",
  },
  {
    name: "east-district-finial-far",
    query:
      "room=city&quality=low&time=19:30&at=120,-4&cam=120,1.8,-3,214,17,-17.5",
  },
  // Skyline A (#920 to #923): each building's Meshy accent. Every camera is
  // pinned (the default follow camera is not repeatable between runs). The
  // roof pieces are seen from up in the air: OrbitControls levels a pinned
  // camera to its target's height, so those pins sit at roof height. The
  // facade pieces and the sundial are seen from the sidewalk.
  {
    name: "arcade-square-skyline",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-24,38&cam=-30,24,6,-30,21,52",
  },
  {
    name: "arcade-square-bay",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-30,38&cam=-38,1.7,37,-30,9,48",
  },
  {
    name: "glass-tower-skyline",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-158,-9&cam=-165,76,-14,-165,72,33",
  },
  {
    name: "glass-tower-skyline-far",
    query:
      "room=city&view=room&quality=low&time=19:30&at=-60,0&cam=-60,78,-12,-165,70,33",
  },
  {
    name: "museum-skyline",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-255,-9&cam=-262,26,-14,-262,22,24",
  },
  {
    name: "museum-sundial",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-255,8&cam=-245.4,2.4,5,-247.6,2.2,20",
  },
  {
    name: "exchange-block-skyline",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-160,96&cam=-168,32,85,-168,30,110",
  },
  {
    name: "exchange-block-frieze",
    query:
      "room=city&view=room&quality=low&time=12:00&at=-152,96&cam=-156,1.7,95,-152,7,104",
  },
  { name: "city-street", query: "room=city&view=full&time=12:00&at=45,11" },
  {
    name: "courier-gallery-phone",
    query:
      "room=city&view=room&quality=low&time=16:00&at=-114,-249&cam=-114,2.4,-250,-110,1.2,-248",
    act: cityReady,
  },
  {
    name: "courier-marina-phone",
    query:
      "room=city&view=room&quality=low&time=16:00&at=-124,248&cam=-124,2.4,249,-120,1.2,247",
    act: cityReady,
  },
  {
    name: "courier-marina-phone-ultra",
    query:
      "room=city&quality=ultra&view=room&time=16:00&at=-124,248&cam=-122.8,2.2,248.5,-120,1.3,247",
    act: cityReady,
  },
  // Fixed, human-scale compositions for the dream-city architecture review.
  ...[
    ["arrival", "12:00", "8,12", "-16,14,43,16,10,-25"],
    ["arrival-night", "22:00", "8,12", "-16,14,43,16,10,-25"],
    ["avenue", "15:00", "-40,-8", "-45,8,-4,18,11,-22"],
    ["nightlife", "22:00", "106,10", "64,9,3,130,12,27"],
    ["manila", "15:00", "-300,-8", "-309,8,-7,-275,10,-25"],
    ["lanterns", "22:00", "280,9", "263,9,5,306,13,-22"],
    ["arts", "12:00", "-96,-256", "-122,9,-249,-82,12,-278"],
    ["uptown", "12:00", "264,-256", "237,10,-248,282,14,-278"],
    ["coast", "16:00", "-12,263", "-45,9,262,20,11,240"],
    ["storybook", "12:00", "-350,-256", "-380,8,-256,-340,9,-280"],
    ["skyline", "17:00", "8,12", "-95,95,145,30,12,-60"],
    ["palace", "15:00", "31,38", "-10,10,30,32,18,72"],
    ["palace-far", "15:00", "110,72", "-10,10,30,32,18,72"],
    ["manor", "15:00", "-32,10", "-65,15,12,-30,18,-34"],
    ["manor-far", "15:00", "80,-38", "-65,15,12,-30,18,-34"],
  ].map(([name, time, at, cam]) => ({
    name: `dream-${name}`,
    query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
    act: cityReady,
  })),
  // Ambient occlusion by tier (src/client/city/contactPads.ts, Effects.tsx): a
  // kerb of parked cars, a lamp post and a wall base, day and night. Compare the
  // wall and sidewalk where things meet, and the ground under the cars and lamp.
  ...(["low", "high", "ultra"] as const).flatMap((quality) =>
    (
      [
        ["day", "15:00"],
        ["night", "22:00"],
      ] as const
    ).map(([when, time]) => ({
      name: `ao-street-${quality}-${when}`,
      query: `room=city&quality=${quality}&time=${time}&at=14,2&cam=14,3,0,24,0.8,5.2`,
      act: async (page: Page) => {
        await cityReady(page);
        await parkedCarsReady(page);
      },
    })),
  ),
  {
    name: "transit-city-street-before",
    query: "room=city&view=full&time=12:00&at=45,11",
  },
  {
    name: "transit-bus-stop-before",
    query: "room=city&view=full&time=12:00&at=-24,13",
  },
  {
    name: "transit-bus-stop",
    query: "room=city&view=full&time=12:00&at=-24,13",
  },
  // street dressing (src/game/city/street/streetPieces.ts): the avenue's crossing at
  // street level by day and night, Shore Boulevard's with its SLOW word, and
  // the avenue from far down the road (low tier, the one with the budget)
  ...[
    ["street-crossing", "12:00", "-80,9", "-96,4,4,-62,0,-1"],
    ["street-crossing-night", "22:00", "-80,9", "-96,4,4,-62,0,-1"],
    ["street-shore", "12:00", "70,238", "64,4,216,64,0,252"],
    ["street-far", "12:00", "-120,9", "-135,3.5,3,-30,1,0"],
    ["street-aerial", "12:00", "-60,9", "-110,45,28,-30,0,-4"],
    ["street-shore-far", "12:00", "-100,262", "-190,22,266,-40,0,256"],
  ].map(([name, time, at, cam]) => ({
    name: name,
    query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
    act: furnitureReady,
  })),
  // the nature pass (CityTrees, CityPark, the palms): street trees down the
  // avenue, the Uptown park's lawn, Maple Drive's lawns, Shore Boulevard's
  // palms and the dune grass, by day and night; all low tier (the one with the budget)
  ...[
    ["nature-avenue", "12:00", "-60,11", "-78,2.6,12,-10,4,9"],
    ["nature-avenue-night", "22:00", "-60,11", "-78,2.6,12,-10,4,9"],
    ["nature-park-lawn", "14:00", "228,-282", "216,2.2,-270,244,3,-300"],
    ["nature-park-lawn-night", "22:00", "228,-282", "216,2.2,-270,244,3,-300"],
    ["nature-suburbia", "12:00", "-400,-240", "-420,2.4,-244,-370,3.5,-262"],
    ["nature-shore", "12:00", "-100,262", "-130,2.6,262,-40,5,262"],
    ["nature-shore-night", "22:00", "-100,262", "-130,2.6,262,-40,5,262"],
    ["nature-park-gate", "14:00", "254,-262", "254,3,-254,254,4,-290"],
    ["nature-park-wide", "14:00", "212,-270", "206,7,-262,268,3,-300"],
    ["nature-dunes", "15:00", "-100,300", "-70,1.8,301,-150,1.2,295"],
  ].map(([name, time, at, cam]) => ({
    name: name,
    query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
    // Maple Drive and the dunes have no furniture (data-furniture), so wait
    // on the blocks instead
    act: async (page: Page) => {
      await page.locator("canvas").waitFor();
      await blocksReady(page);
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
    },
  })),
  // the infill and yards (infill.ts, yards.ts): a back alley between two rows
  // seen from the cross street at x 64, the rows themselves from the avenue's
  // cross street, a pocket lot and a lane; day and night, low tier. The blocks
  // around the gaps have no bays or lots, so wait on the furniture
  ...[
    ["yards-alley", "12:00", "64,-173", "60,2.2,-173,110,2,-173"],
    ["yards-alley-night", "22:00", "64,-173", "60,2.2,-173,110,2,-173"],
    ["yards-rows", "12:00", "64,-100", "58,4,-96,100,6,-140"],
    ["yards-rows-night", "22:00", "64,-100", "58,4,-96,100,6,-140"],
    ["yards-lot", "12:00", "64,-185", "58,3.5,-183,140,1.5,-170"],
  ].map(([name, time, at, cam]) => ({
    name: name,
    query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
    act: furnitureReady,
  })),
  { name: "city-overview", query: "room=city" },
  {
    name: "city-find-low",
    query:
      "room=city&quality=low&at=-72.4,-42&time=12:00&cam=-70,1.4,-40,-71,0.18,-42",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document
            .querySelector("canvas")
            ?.getAttribute("data-city-find-pins-medium") === "true",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "city-find-ultra",
    query:
      "room=city&quality=ultra&at=-72.4,-42&time=12:00&cam=-70.5,0.55,-41.4,-71,0.18,-42",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document
            .querySelector("canvas")
            ?.getAttribute("data-city-find-pins-high") === "true",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "city-find-bicycle-low",
    query:
      "room=city&quality=low&at=57,180.6&time=12:00&cam=58,1.4,183,57,0.18,182",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document
            .querySelector("canvas")
            ?.getAttribute("data-city-find-bicycle-pin-medium") === "true",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "city-find-bicycle-ultra",
    query:
      "room=city&quality=ultra&at=57,180.6&time=12:00&cam=57.4,0.42,182.5,57,0.18,182",
    live: true,
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document
            .querySelector("canvas")
            ?.getAttribute("data-city-find-bicycle-pin-high") === "true",
        null,
        { timeout: 600_000 },
      );
    },
  },
  // the city by day and at sunset (daylight.ts), pinned with ?time=
  {
    name: "city-day",
    query: "room=city&view=full&time=12:00",
    act: cityReady,
  },
  {
    name: "city-plaza-npc-bench",
    query:
      "room=city&view=room&time=13:00&at=8,20&cam=1,1.8,26.8,3.4,1.05,23.1",
    act: cityReady,
  },
  {
    name: "fruit-stand-detail",
    query:
      "room=city&quality=low&time=12:00&at=168,10.5&cam=165,2.8,7.5,168,1.2,12.7",
    act: cityReady,
  },
  {
    name: "fruit-stand-detail-high",
    query:
      "room=city&quality=high&time=12:00&at=168,10.5&cam=165,2.8,7.5,168,1.2,12.7",
    act: cityReady,
  },
  {
    name: "city-day-overview",
    query: "room=city&time=12:00",
    // the overview draws no New York bays (baysWanted in budget.ts), so
    // data-bays never reads "ready" there: wait on the furniture alone
    act: furnitureReady,
  },
  {
    name: "city-night-overview",
    query: "room=city&time=22:00",
    act: furnitureReady,
  },
  // the far city (feat/far-city): elevated views over the blocks past the
  // near load, and the avenue under the El
  ...[
    ["far-el-day", "12:00", "8,12", "-8,12,6,150,3,-6"],
    ["far-el-night", "22:00", "8,12", "-8,12,6,150,3,-6"],
    ["far-ferris-day", "14:00", "338,290", "338,32,296,230,0,170"],
    ["far-ferris-night", "22:00", "338,290", "338,32,296,230,0,170"],
    ["far-roof-day", "12:00", "0,0", "0,46,10,110,0,-130"],
    ["under-el-day", "12:00", "60,3", "36,2.4,4.5,110,0.8,0"],
    ["under-el-night", "22:00", "60,3", "36,2.4,4.5,110,0.8,0"],
    ["under-el-down", "12:00", "60,3", "62,14,6,62,0,-1"],
    ["under-el-wear", "12:00", "140,3", "128,6,2.5,150,0,0.5"],
    ["under-el-wear-night", "22:00", "140,3", "128,6,2.5,150,0,0.5"],
  ].map(([name, time, at, cam]) => ({
    name: name,
    query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
    act: furnitureReady,
  })),
  // the New York blocks from the street (src/game/city/nyc.ts), by day and at night
  ...[
    ["nyc-street", "12:00", "-30,-6", 0],
    ["nyc-night", "22:00", "-30,-6", 0],
    ["nyc-corner", "12:00", "-70,-8", Math.PI / 2],
    ["nyc-manila", "12:00", "-262,-6", 0],
    ["nyc-chinatown", "12:00", "262,-6", 0],
    ["nyc-suburbia", "12:00", "-404,-236", 0],
    // the district lots (src/game/city/districts.ts), each by day and by night
    ["lots-manila-day", "12:00", "-300,-8", 0],
    ["lots-manila-night", "22:00", "-300,-8", 0],
    ["lots-chinatown-day", "12:00", "262,-8", 0],
    ["lots-chinatown-night", "22:00", "262,-8", 0],
    ["lots-koreatown-day", "12:00", "372,-8", 0],
    ["lots-koreatown-night", "22:00", "372,-8", 0],
    ["lots-arts-day", "12:00", "-96,-256", 0],
    ["lots-arts-night", "22:00", "-96,-256", 0],
    ["lots-uptown-day", "12:00", "264,-256", 0],
    ["lots-uptown-night", "22:00", "264,-256", 0],
    ["el-station", "12:00", "10,12", 0],
    ["el-train", "12:00", "-6,14&elat=69", 0],
  ].map(([name, time, at, yaw]) => ({
    name: String(name),
    query: `room=city&view=full&time=${time}&at=${at}&yaw=${yaw}`,
    live: true,
    act: async (page: Page) => {
      await page.locator("canvas").waitFor();
      await blocksReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.mouse.move(640, 400);
      for (let i = 0; i < (String(name).startsWith("el-train") ? 24 : 12); i++)
        await page.mouse.wheel(0, 100);
    },
  })),
  // each district's facades from across the street, by day and by night
  ...[
    ["manila", "-300,-8", "-252,5,-12,-298,9,14"],
    ["chinatown", "240,-8", "205,4,-12,244,10,14"],
    ["koreatown", "372,-8", "330,4,-12,372,10,14"],
    ["arts", "-96,-256", "-130,5,-262,-96,10,-244"],
    ["uptown", "214,-256", "180,5,-262,214,10,-244"],
  ].flatMap(([name, at, cam]) =>
    [
      ["day", "12:00"],
      ["night", "22:00"],
    ].map(([when, time]) => ({
      name: `lotsw-${name}-${when}`,
      live: true,
      query: `room=city&quality=low&time=${time}&at=${at}&cam=${cam}`,
      act: async (page: Page) => {
        await blocksReady(page);
        await page.waitForFunction(
          () => document.querySelector("canvas")?.dataset.frames === "10",
          null,
          { timeout: 300_000 },
        );
      },
    })),
  ),
  // a district shop board from the pavement in front of it (2.2 m up, 10 m
  // back, a step to the side), by day and by night: legible, sized, lit
  ...(
    [
      ["manila", [-265, -7], [-264.8, 14]],
      ["chinatown", [240, -7], [239.3, 14]],
      ["koreatown", [402, -7], [401.4, 14]],
      ["arts", [-23, -262], [-23, -244]],
      ["uptown", [207, -262], [207.1, -244]],
    ] as const
  ).flatMap(([name, eye, sign]) =>
    (
      [
        ["day", "12:00"],
        ["night", "22:00"],
      ] as const
    ).map(([when, time]) => ({
      name: `shop-${name}-${when}`,
      live: true,
      // the walker stands a few meters off the camera's line, out of frame
      query: `room=city&view=room&quality=low&time=${time}&at=${eye[0] + 7},${eye[1]}&cam=${eye[0]},1.9,${eye[1]},${sign[0]},2.6,${sign[1]}`,
      act: async (page: Page) => {
        await streetReady(page);
        // the lots themselves, not just the bays: without them a board hangs on bare brick
        await page.waitForFunction(
          () =>
            document.querySelector("canvas")?.dataset.architecture === "ready",
          null,
          { timeout: 300_000 },
        );
        await page.waitForFunction(
          () => document.querySelector("canvas")?.dataset.frames === "10",
          null,
          { timeout: 300_000 },
        );
      },
    })),
  ),
  // Little Manila's El stairs from the sidewalk, looking west along the shop
  // row: the flight must leave the shop doors in view
  {
    name: "el-manila-stairs",
    live: true,
    query:
      "room=city&view=room&quality=low&time=12:00&at=-262,10&cam=-268,2.2,11,-300,4,7.6",
    act: async (page: Page) => {
      await streetReady(page);
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.architecture === "ready",
        null,
        { timeout: 300_000 },
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
    },
  },
  // the light lit shop boards spill on the wall below and the pavement in
  // front at night (dressing.ts signSpill), low tier: Little Manila's row, the
  // two shops that stand again west of its El stairs, and Downtown's avenue
  ...[
    ["spill-manila-night", "-262,10", "-268,2.2,11,-300,4,7.6"],
    ["spill-manila-west-night", "-326,10", "-318,2.2,10,-352,4,14"],
    ["spill-downtown-night", "50,-10", "54,2.6,-11,28,3.2,-17"],
    ["spill-manila-day", "-262,10", "-268,2.2,11,-300,4,7.6", "12:00"],
  ].map(([name, at, cam, time = "22:00"]) => ({
    name: name,
    live: true,
    query: `room=city&view=room&quality=low&time=${time}&at=${at}&cam=${cam}`,
    act: async (page: Page) => {
      await streetReady(page);
      // Downtown has no district lots to wait for
      if (name.includes("manila"))
        await page.waitForFunction(
          () =>
            document.querySelector("canvas")?.dataset.architecture === "ready",
          null,
          { timeout: 300_000 },
        );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
    },
  })),
  { name: "city-sunset", query: "room=city&view=full&time=19:30" },
  {
    name: "city-night",
    query: "room=city&view=full&time=23:00",
    act: furnitureReady,
  },
  // seasonal dressing (src/client/city/weather/SeasonalDressing.tsx), previewed with ?date=
  ...[
    // fairy lights along Nightlife Row's south facades
    [
      "season-winter",
      "2026-12-20",
      "21:00",
      "high",
      "100,10",
      "100,2.2,4,128,4,14",
    ],
    // the Plaza tree
    [
      "season-winter-tree",
      "2026-12-20",
      "21:00",
      "high",
      "24,36",
      "28,2.5,44,12,4,29",
    ],
    // jack-o'-lanterns and bats at the Pulse door, seen along the facade
    [
      "season-halloween",
      "2026-10-28",
      "19:30",
      "high",
      "118,10",
      "126,1.8,11.5,110,2.4,13.4",
    ],
    // lanterns over Chinatown's avenue, from above the traffic
    [
      "season-lunar",
      "2027-02-10",
      "20:00",
      "high",
      "226,4",
      "214,6,-1,262,5,0",
    ],
    // the same winter and Halloween views on the low tier, for the budget
    [
      "season-winter-low",
      "2026-12-20",
      "21:00",
      "low",
      "100,10",
      "100,2.2,4,128,4,14",
    ],
    [
      "season-halloween-low",
      "2026-10-28",
      "19:30",
      "low",
      "118,10",
      "126,1.8,11.5,110,2.4,13.4",
    ],
  ].map(([name, date, time, quality, at, cam]) => ({
    name: name,
    query: `room=city&quality=${quality}&date=${date}&time=${time}&at=${at}&cam=${cam}`,
    act: furnitureReady,
  })),
  // the string lights over Nightlife Row's avenue (garland in dressing.ts)
  {
    name: "cubes-strings",
    query: "room=city&quality=high&time=21:00&at=100,8&cam=100,2.2,8,150,7,-2",
    act: furnitureReady,
  },
  // the queue outside Pulse, baked doll people on the forecourt (QueueCrowd.tsx)
  {
    name: "crowd-queue",
    query: "room=city&quality=high&time=21:00&at=112,6&cam=96,2.4,4,113,1.6,17",
    act: furnitureReady,
  },
  // the avenue sidewalk with its street furniture (src/client/city/street/CityFurniture.tsx)
  ...(
    [
      ["garden-square-day", "-37,42", "-40,3,42,-30,2,42", "12:00"],
      ["garden-square-night", "-37,42", "-40,3,42,-30,2,42", "21:00"],
      ["garden-hotel-day", "25,42", "22,3,42,32,2,42", "12:00"],
      ["garden-hotel-night", "25,42", "22,3,42,32,2,42", "21:00"],
    ] as const
  ).map(([name, at, cam, time]) => ({
    name,
    query: `room=city&quality=low&at=${at}&cam=${cam}&time=${time}`,
    act: furnitureReady,
  })),
  {
    name: "city-sidewalk",
    query: "room=city&view=full&time=12:00&at=-36,9.5",
    act: furnitureReady,
  },
  // The imported vendor models at sidewalk height, at both graphics tiers.
  streetFoodShot(
    "street-food-hotdog",
    "low",
    "-18,15.6",
    "-14,2.8,18.5,-18,1.3,13",
  ),
  streetFoodShot(
    "street-food-hotdog-high",
    "high",
    "-18,15.6",
    "-14,2.8,18.5,-18,1.3,13",
  ),
  streetFoodShot(
    "street-food-cart",
    "low",
    "-55,-262",
    "-56.5,2.7,-261.8,-52.8,1.2,-264.6",
    "ny-hotdog-cart",
  ),
  streetFoodShot(
    "street-food-cart-high",
    "high",
    "-55,-262",
    "-56.5,2.7,-261.8,-52.8,1.2,-264.6",
    "ny-hotdog-cart",
  ),
  streetFoodShot(
    "street-food-grill",
    "low",
    "71.5,12",
    "79.5,2.8,14,74.6,1.2,12.1",
    "avika-grill",
  ),
  streetFoodShot(
    "street-food-grill-high",
    "high",
    "71.5,12",
    "79.5,2.8,14,74.6,1.2,12.1",
    "avika-grill",
  ),
  streetFoodShot(
    "street-food-hotdog-van",
    "low",
    "-23,-11",
    "-20,3,-13,-24.6,1.7,-8.7",
    "hotdog-van",
  ),
  streetFoodShot(
    "street-food-hotdog-van-high",
    "high",
    "-23,-11",
    "-20,3,-13,-24.6,1.7,-8.7",
    "hotdog-van",
  ),
  streetFoodShot(
    "street-food-icecream-van",
    "low",
    "55.5,231.4",
    "52,3,235,57.3,1.7,231.4",
    "icecream-van",
  ),
  streetFoodShot(
    "street-food-icecream-van-high",
    "high",
    "55.5,231.4",
    "52,3,235,57.3,1.7,231.4",
    "icecream-van",
  ),
  streetFoodShot(
    "street-food-coffee",
    "low",
    "-21.8,8.4",
    "-20,2.8,14,-24,1.2,10",
    "coffee-cart",
  ),
  streetFoodShot(
    "street-food-coffee-high",
    "high",
    "-21.8,8.4",
    "-20,2.8,14,-24,1.2,10",
    "coffee-cart",
  ),
  streetFoodShot(
    "street-food-simit",
    "low",
    "-28.7,9.2",
    "-32.8,2.6,7.5,-29.5,1,10.5",
    "simit-cart",
  ),
  streetFoodShot(
    "street-food-simit-high",
    "high",
    "-28.7,9.2",
    "-32.8,2.6,7.5,-29.5,1,10.5",
    "simit-cart",
  ),
  streetFoodShot(
    "street-food-kokorec",
    "low",
    "100.5,10.5",
    "100,2.8,8.5,103,1.2,12",
    "kokorec-cart",
  ),
  streetFoodShot(
    "street-food-kokorec-high",
    "high",
    "100.5,10.5",
    "100,2.8,8.5,103,1.2,12",
    "kokorec-cart",
  ),
  streetFoodShot(
    "street-food-truck",
    "low",
    "-305.2,-7.7",
    "-301.1,3.1,-4.9,-305.2,1.6,-9.6",
    "sketchfab-food-truck",
  ),
  streetFoodShot(
    "street-food-truck-high",
    "high",
    "-305.2,-7.7",
    "-301.1,3.1,-4.9,-305.2,1.6,-9.6",
    "sketchfab-food-truck",
  ),
  streetFoodShot(
    "street-food-tasting-table",
    "low",
    "-35.3,8.5",
    "-36.5,2.05,8.35,-36.7,0.89,10",
    ["vendor-pepperoni-pizza", "vendor-croissant-tray"],
  ),
  streetFoodShot(
    "street-food-tasting-table-high",
    "high",
    "-35.3,8.5",
    "-36.5,2.05,8.35,-36.7,0.89,10",
    ["vendor-pepperoni-pizza", "vendor-croissant-tray"],
  ),
  streetFoodShot(
    "street-food-sushi",
    "low",
    "98,10.8",
    "100,2.3,8.8,100,0.98,10.5",
    "vendor-sushi-plates",
  ),
  streetFoodShot(
    "street-food-sushi-high",
    "high",
    "98,10.8",
    "100,2.3,8.8,100,0.98,10.5",
    "vendor-sushi-plates",
  ),
  streetFoodShot(
    "street-food-panipuri",
    "low",
    "-98,7.7",
    "-94.5,2.6,6,-98,1.1,9.5",
    "panipuri-cart",
  ),
  streetFoodShot(
    "street-food-panipuri-high",
    "high",
    "-98,7.7",
    "-94.5,2.6,6,-98,1.1,9.5",
    "panipuri-cart",
  ),
  streetFoodShot(
    "street-food-vietnam",
    "low",
    "261,276.8",
    "264,2.8,279,261,1.2,275",
    "vietnam-drinks-cart",
  ),
  streetFoodShot(
    "street-food-vietnam-high",
    "high",
    "261,276.8",
    "264,2.8,279,261,1.2,275",
    "vietnam-drinks-cart",
  ),
  streetFoodShot(
    "street-food-vendor-details",
    "low",
    "39,-9.3",
    "31.5,1.75,-7.5,35.5,0.8,-10.5",
    [
      "vendor-stool",
      "vendor-cooler",
      "vendor-shallow-crate",
      "vietnam-drinks-cart",
    ],
  ),
  streetFoodShot(
    "street-food-vendor-details-high",
    "high",
    "39,-9.3",
    "31.5,1.75,-7.5,35.5,0.8,-10.5",
    [
      "vendor-stool",
      "vendor-cooler",
      "vendor-shallow-crate",
      "vietnam-drinks-cart",
    ],
  ),
  streetFoodShot(
    "street-food-produce-display",
    "low",
    "180,11.8",
    "178.8,2.6,8.5,175.1,0.95,12",
    [
      "vendor-vegetable-rack",
      "vendor-fruit-crate",
      "vendor-market-table",
      "vendor-market-scan",
    ],
  ),
  streetFoodShot(
    "street-food-produce-display-high",
    "high",
    "180,11.8",
    "178.8,2.6,8.5,175.1,0.95,12",
    [
      "vendor-vegetable-rack",
      "vendor-fruit-crate",
      "vendor-market-table",
      "vendor-market-scan",
    ],
  ),
  streetFoodShot(
    "street-food-market-dishes",
    "low",
    "-16,8.5",
    "-16.8,1.9,7.4,-18.5,0.95,10.1",
    [
      "vendor-bento",
      "vendor-donuts",
      "vendor-asian-dishes",
      "vendor-market-table",
      "vendor-bakery-case",
    ],
  ),
  streetFoodShot(
    "street-food-market-dishes-high",
    "high",
    "-16,8.5",
    "-16.8,1.9,7.4,-18.5,0.95,10.1",
    [
      "vendor-bento",
      "vendor-donuts",
      "vendor-asian-dishes",
      "vendor-market-table",
      "vendor-bakery-case",
    ],
  ),
  streetFoodShot(
    "street-food-bread-rack",
    "low",
    "-34.8,11.5",
    "-34.5,2.1,7.4,-31.8,0.8,10.4",
    "vendor-bread-rack",
  ),
  streetFoodShot(
    "street-food-bread-rack-high",
    "high",
    "-34.8,11.5",
    "-34.5,2.1,7.4,-31.8,0.8,10.4",
    "vendor-bread-rack",
  ),
  streetFoodShot(
    "street-food-popcorn",
    "low",
    "287.5,264.7",
    "288,2.5,263,285,0.9,266.5",
    "popcorn-vendor",
  ),
  streetFoodShot(
    "street-food-popcorn-high",
    "high",
    "287.5,264.7",
    "288,2.5,263,285,0.9,266.5",
    "popcorn-vendor",
  ),
  // the parked sports car and cop car from the road, by day and at night:
  // wheels, glass and lamps of the downloaded bodies (trafficBodies.ts)
  ...(
    [
      ["sports", 12, "-40,-1", "-34,1.6,0.2,-43,0.7,-5.2"],
      ["cop", 12, "-27,-1", "-21,1.6,0.2,-30,0.7,-5.2"],
      ["sports", 23, "-40,-1", "-34,1.6,0.2,-43,0.7,-5.2"],
      ["cop", 23, "-27,-1", "-21,1.6,0.2,-30,0.7,-5.2"],
    ] as const
  ).map(([body, hour, at, cam]) => ({
    name: `car-parked-${body}-${hour === 12 ? "day" : "night"}`,
    query: `room=city&view=room&quality=low&time=${hour}:00&at=${at}&cam=${cam}`,
    act: furnitureReady,
  })),
  // your own car at its home kerb (src/game/city/traffic/drive.ts HOME_PARKING), the
  // full-detail body: nose and rear, by day and at night
  ...(
    [
      ["front", 12, "24,1.5,-0.5,14,0.7,5.4"],
      ["rear", 12, "4,1.4,-0.5,14,0.7,5.4"],
      ["front", 23, "24,1.5,-0.5,14,0.7,5.4"],
      ["rear", 23, "4,1.4,-0.5,14,0.7,5.4"],
    ] as const
  ).map(([end, hour, cam]) => ({
    name: `car-own-${end}-${hour === 12 ? "day" : "night"}`,
    query: `room=city&view=room&quality=low&time=${hour}:00&at=10,7&cam=${cam}`,
    act: furnitureReady,
  })),
  // lane traffic at a busy crossing, by day and at night
  ...(
    [
      ["day", 12],
      ["night", 23],
    ] as const
  ).map(([label, hour]) => ({
    name: `city-traffic-${label}`,
    query: `room=city&view=room&quality=low&time=${hour}:00&at=-130,8&cam=-120,2.4,9,-165,1,0`,
    act: furnitureReady,
  })),
  {
    // a signal head at a crossing, its lit bulbs cycling (Traffic.tsx)
    name: "city-signal",
    query: "room=city&view=full&time=12:00&at=-47,9.5",
    act: furnitureReady,
  },
  {
    // the palms stand on Shore Boulevard and the beach only
    name: "city-palms",
    query: "room=city&view=full&time=12:00&at=-100,262",
    act: furnitureReady,
  },
  {
    // Uptown's Park and Gardens (src/game/city/park/park.ts): the fountain plaza,
    // paths, pond, bandstand and picnics
    name: "city-park",
    query: "room=city&view=full&time=14:00&at=254,-280",
    act: cityReady,
  },
  ...(
    [
      ["park-games-menu", "", "idle"],
      ["park-games-dash", "Fountain Dash", "dash"],
      ["park-games-memory", "Lantern Memory", "memory"],
      ["park-games-chase", "Firefly Chase", "chase"],
      ["park-games-hunt", "Petal Hunt", "hunt"],
      ["park-games-stoplight", "Stoplight Sprint", "stoplight"],
    ] as const
  ).map(([name, game, mode]) => ({
    name,
    live: game === "Firefly Chase" || game === "Stoplight Sprint",
    query:
      "room=city&view=room&time=14:00&at=254,-279&cam=254,13,-263,255,0.5,-279",
    act: async (page: Page) => {
      await cityReady(page);
      await page.getByRole("button", { name: "Park field games" }).click();
      if (game) {
        await page.getByRole("button", { name: game }).click();
        await expect(page.getByRole("region", { name: game })).toBeVisible();
      }
      await expect(
        page.getByRole("img", { name: "3D room view" }),
      ).toHaveAttribute("data-field-game", mode);
    },
  })),
  // a snack vending machine on the avenue's north pavement, by day and lit at night
  {
    name: "vending-street-day",
    query:
      "room=city&view=room&time=13:00&at=103,7&cam=103.8,1.5,7.4,106.8,1,9.9",
    act: furnitureReady,
  },
  {
    name: "vending-street-night",
    query:
      "room=city&view=room&time=22:00&at=103,7&cam=103.8,1.5,7.4,106.8,1,9.9",
    act: furnitureReady,
  },
  {
    // butterflies over the park's east lawn, close
    name: "butterflies-park",
    query:
      "room=city&view=room&time=14:00&at=254,-280&cam=251,2,-285,268,1.3,-277",
    act: async (page) => {
      await cityReady(page);
      // the flock is in: it exists only while a flock is near and it is day
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.butterflies) > 0,
        undefined,
        { timeout: 120_000 },
      );
    },
  },
  {
    // the park's entrance from Park Avenue, flanked by trees
    name: "city-park-entrance",
    query: "room=city&view=full&time=14:00&at=254,-262",
    act: cityReady,
  },
  {
    // the dog yard east of the park's north-south path (src/game/city/park/dogPark.ts)
    name: "dog-park",
    query:
      "room=city&view=room&time=14:00&at=264,-292&cam=276,7,-292,264,0.5,-304",
    act: async (page) => {
      await cityReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.dogs !== undefined,
        null,
        { timeout: 300_000 },
      );
    },
  },
  {
    // the weekend farmers market (src/game/city/events/farmersMarket.ts), forced open
    name: "farmers-market",
    query:
      "room=city&view=room&time=11:00&market=1&at=252,-290&cam=253,6.5,-290,244,1.2,-302",
    act: async (page) => {
      await cityReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.market === "open",
        null,
        { timeout: 300_000 },
      );
    },
  },
  {
    // the weekend farmers market (src/game/city/events/farmersMarket.ts), forced open
    name: "market-bakehouse",
    query:
      "room=city&view=room&quality=low&time=11:00&market=1&at=249,-292&cam=246.9,2.1,-296.2,242.2,1.2,-296.4",
    act: async (page) => {
      // the stall wares (data-market-items) and a few frames: the market opens
      // once its models are in, which is all this shot needs of the city
      await page.waitForFunction(
        () => {
          const c = document.querySelector("canvas");
          return (
            c?.dataset.market === "open" &&
            Number(c.dataset.marketItems) > 0 &&
            Number(c.dataset.frames) >= 6
          );
        },
        null,
        { timeout: 300_000 },
      );
    },
  },
  {
    // the same stalls on a weekday: closed, bare and unmanned
    name: "farmers-market-closed",
    query:
      "room=city&view=room&time=11:00&market=0&at=252,-290&cam=253,6.5,-290,244,1.2,-302",
    act: async (page) => {
      await cityReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.market === "closed",
        null,
        { timeout: 300_000 },
      );
    },
  },
  {
    // the park band on its shell's stage mid-tune (src/game/city/events/bandShell.ts)
    name: "band-shell",
    // live: the band's dolls stream in after the first ten frames
    live: true,
    query:
      "room=city&view=room&time=11:00&band=40&at=222,-284&cam=230,7.5,-301,230,1.2,-276",
    act: async (page) => {
      await cityReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.band === "playing",
        null,
        { timeout: 300_000 },
      );
      // the dolls' models stream in after the shell
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.bandDolls) > 0,
        null,
        { timeout: 300_000 },
      );
      await page.waitForTimeout(8_000);
    },
  },
  {
    name: "city-park-pond",
    query: "room=city&view=full&time=14:00&at=233,-290",
    act: furnitureReady,
  },
  {
    // Beachside's boardwalk (src/game/city/buildings/boardwalk.ts)
    name: "city-boardwalk",
    query: "room=city&view=full&time=15:00&at=-34,286",
    act: furnitureReady,
  },
  {
    // a deck bench from the front quarter: bleached planks, facing the sea
    name: "bench-boardwalk",
    query:
      "room=city&view=room&time=15:00&at=-380,276&cam=-391,1.4,289.4,-394.5,0.7,288.7",
    act: furnitureReady,
  },
  {
    // a park bench from the front quarter: green slats on iron, facing the path
    name: "bench-park",
    query:
      "room=city&view=room&time=14:00&at=235,-282&cam=225,1.9,-291.2,222,0.6,-285.8",
    act: furnitureReady,
  },
  {
    // the boardwalk's fairground end: carousel and Ferris wheel
    name: "city-boardwalk-fair",
    query: "room=city&view=room&time=15:00&at=320,292&cam=290,3,289,338,12,301",
    act: furnitureReady,
  },
  ...[
    // Palm Court: the lane one block back from the boardwalk, with the motels
    // along its north side (the camera is pinned with ?cam=)
    ["beachside-motels", "-212,10,214,-130,6,194"],
    ["beachside-motels-east", "-60,9,214,40,6,194"],
    ["beachside-motels-far", "-60,30,260,-60,4,190"],
    ["beachside-motel-close", "-168,5,217,-184,3.5,194"],
    ["beachside-motel-wide", "-120,12,236,-165,4,196"],
  ].map(([name, cam]) => ({
    name: name,
    query: cam
      ? `room=city&view=room&time=15:00&at=-110,213&cam=${cam}`
      : "room=city&time=15:00&at=-182,214",
    live: true,
    act: async (page: Page) => {
      await page.locator("canvas").waitFor();
      await blocksReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
    },
  })),
  {
    // from the sand out to sea: the liner, two sail ships and a Viking boat
    name: "city-horizon-day",
    query:
      "room=city&view=room&time=15:00&at=-60,316&cam=-60,2.6,316,-150,24,585",
    act: fleetReady,
  },
  {
    name: "city-horizon-night",
    query:
      "room=city&view=room&time=22:00&at=-60,316&cam=-60,2.6,316,-150,24,585",
    act: fleetReady,
  },
  {
    // sunbathers' umbrellas, a lifeguard stand and the dune fence
    name: "city-beach",
    query: "room=city&view=full&time=15:00&at=-135,317",
    act: furnitureReady,
  },
  {
    // along the boardwalk, looking east: shops on the left, beach and sea on
    // the right, the Ferris wheel ahead (the camera is pinned with ?cam=)
    name: "city-boardwalk-wide",
    query:
      "room=city&view=room&time=15:00&at=250,284&cam=160,2.8,282,340,3,296",
    act: furnitureReady,
  },
  {
    // eye level on the deck: the crowd, the kiosks and carts, the cyclists
    name: "city-boardwalk-crowd",
    query:
      "room=city&view=room&time=15:00&at=40,283&cam=-10,2.2,284,90,1.8,283.5",
    act: furnitureReady,
  },
  {
    // a parade float up close (held 60 s into a parade)
    name: "city-parade-float",
    query:
      "room=city&view=room&time=15:00&parade=60&at=-40,283&cam=-62,2.6,288,-10,2.2,283",
    act: furnitureReady,
  },
  {
    // the lead float's celestial trailer, side-on (held 60 s into a parade)
    name: "city-parade-towed-float",
    query:
      "room=city&view=room&time=15:00&parade=60&at=-37,276&cam=-37,3.2,274,-37,2.2,283",
    act: furnitureReady,
  },
  {
    // the heist: robbers running from City Trust to the getaway car, alarm
    // strobe over the door (slot 1000's heist, an escape)
    name: "city-heist-run",
    query:
      "room=city&view=room&time=22:00&heist=6.5&at=-170,9&cam=-160,3.5,6,-178,1,-11",
    act: furnitureReady,
  },
  {
    // the squad cars parked outside City Trust, light bars flashing
    name: "city-heist-cops",
    query:
      "room=city&view=room&time=22:00&heist=40&at=-160,9&cam=-138,5,10,-165,1,-8",
    act: furnitureReady,
  },
  {
    // the bust: robbers boxed in by squad cars at the getaway car
    name: "city-heist-bust",
    query:
      "room=city&view=room&time=22:00&heist=30&heistend=caught&at=-170,9&cam=-150,4,8,-180,1,-10",
    act: furnitureReady,
  },
  {
    // the bust up close: the three caught robbers with their hands up
    name: "city-heist-hands-up",
    query:
      "room=city&view=room&time=22:00&heist=30&heistend=caught&at=-170,9&cam=-177,1.7,-3,-184.5,1.3,-10.6",
    act: furnitureReady,
  },
  {
    // the flash mob: sixteen dancers in a block on the glowing floor in
    // Downtown Plaza (slot 1000's mob, 20 s in, fully gathered)
    name: "city-flashmob",
    query:
      "room=city&view=room&time=20:00&flashmob=20&at=-22,18&cam=-17,5,12,-26,0.8,30",
    act: furnitureReady,
  },
  {
    // The shared slot-1002 performer on the south side of Downtown Plaza.
    name: "city-street-performer",
    query:
      "room=city&view=room&time=17:00&street-performer=20&at=15,40&cam=20,5,45,15,1,39",
    act: furnitureReady,
  },
  {
    // A live slot-1000 merchant visit on the west side of the plaza.
    name: "city-traveling-merchant",
    query:
      "room=city&view=room&time=17:00&traveling-merchant=20&at=-36,32&cam=-31,5,37,-36,1,31",
    act: furnitureReady,
  },
  {
    // Slot-1001's outdoor party, held while the host is dancing.
    name: "city-popup-party",
    query:
      "room=city&view=room&time=20:00&popup-party=20&at=36,32&cam=41,5,37,36,1,31",
    act: furnitureReady,
  },
  {
    // the celebrity sighting: the star under her beam with fans ringed round
    // (slot 1000's sighting, 70 s in, standing at the end of her walk)
    name: "city-celebrity",
    query:
      "room=city&view=room&time=20:00&celebrity=70&at=38,26&cam=43,5.5,31,30,0.8,18",
    act: furnitureReady,
  },
  {
    // the thunderstorm at midday: forced storm weather over Downtown Plaza, 100 s in
    // (full strength; held under a lightning-free moment is not guaranteed,
    // the steady storm lighting is what the shot judges). Camera sits across the
    // plaza angled down the open avenue corridor above the wet street without
    // hitting OrbitControls maxPolarAngle.
    name: "city-storm",
    query:
      "room=city&view=room&time=14:00&storm=100&at=0,24&cam=-10,4.2,36,2,2.0,4",
    act: furnitureReady,
  },
  {
    // the blackout: signs, windows and lamps dark along the plaza, emergency
    // lights flickering blue-white and the substation beacon (100 s in, at
    // the bottom of the sag)
    name: "city-blackout",
    query:
      "room=city&view=room&time=23:30&blackout=100&at=36,22&cam=30,5,30,44,3,14",
    act: furnitureReady,
  },
  {
    // police chase: squad cars in pursuit of a fleeing sports car through Gallery Row
    name: "city-chase-run",
    query:
      "room=city&view=room&time=22:00&chase=10&at=-30,-250&cam=-15,4,-246,-50,1.5,-256",
    act: furnitureReady,
  },
  {
    // police chase crash: wrecked sports car smoking and boxed in by squad cars on Main Ave
    name: "city-chase-crash",
    query:
      "room=city&view=room&time=22:00&chase=32&at=55,10&cam=45,3.5,12,65,1.2,-2",
    act: furnitureReady,
  },
  {
    // straight down on the planks: the boards run north-south, across the walk
    name: "city-deck-top",
    query: "room=city&time=15:00&at=-34,286&cam=-34,14,283,-34,0,283.5",
    act: furnitureReady,
  },
  {
    name: "city-boardwalk-dusk",
    query:
      "room=city&view=room&time=19:40&at=250,284&cam=160,2.8,282,340,3,296",
    act: furnitureReady,
  },
  {
    name: "city-sidewalk-night",
    query: "room=city&view=full&time=23:00&at=-36,9.5",
    act: furnitureReady,
  },
  {
    name: "city-boardwalk-rain",
    query:
      "room=city&view=room&time=15:00&at=40,283&cam=-10,2.2,284,90,1.8,283.5&weather=rain",
    act: furnitureReady,
  },
  {
    name: "city-neon-rain",
    query: "room=city&view=full&time=04:00&at=-36,9.5&weather=rain",
    act: cityReady,
  },
  {
    // the game menu open over the city: everything not needed this moment
    name: "city-menu",
    query: "room=city&view=full",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
    },
  },
  {
    // progression ladders open in the game menu, with ranks earned and title picked
    name: "menu-ladders",
    query: "room=city&view=full",
    act: async (page) => {
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        localStorage.setItem(
          key,
          JSON.stringify({
            ...save,
            progression: {
              version: 1,
              xp: { street: 1200, fame: 500, hustle: 300 },
              title: "street:2",
              events: {},
            },
          }),
        );
      });
      await page.reload();
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.locator("details[data-ladder='street'] summary").click();
      await expect(
        page.locator("details[data-ladder='street']"),
      ).toHaveAttribute("open", "");
    },
  },
  {
    // street rank-up celebration moment when first-visit XP crosses rank threshold
    name: "rank-up",
    query: "room=karaoke",
    act: async (page) => {
      await page.addInitScript(() => {
        const native = window.setTimeout.bind(window);
        const slowBubble = (
          handler: TimerHandler,
          ms?: number,
          ...args: unknown[]
        ) => native(handler, ms === 6000 ? 600_000 : ms, ...args);
        Reflect.set(window, "setTimeout", slowBubble);
      });
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        localStorage.setItem(
          key,
          JSON.stringify({
            ...save,
            visited: ["city"],
            progression: {
              version: 1,
              xp: { street: 240, fame: 0, hustle: 0 },
              title: null,
              events: {},
            },
          }),
        );
      });
      await page.reload();
      await expect(page.locator(".rank-moment")).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.locator(".rank-moment")).toContainText("Corner kid");
    },
  },
  {
    // rank-up celebration moment under reduced motion
    name: "rank-up-reduced",
    query: "room=karaoke",
    act: async (page) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(() => {
        const native = window.setTimeout.bind(window);
        const slowBubble = (
          handler: TimerHandler,
          ms?: number,
          ...args: unknown[]
        ) => native(handler, ms === 6000 ? 600_000 : ms, ...args);
        Reflect.set(window, "setTimeout", slowBubble);
      });
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        localStorage.setItem(
          key,
          JSON.stringify({
            ...save,
            visited: ["city"],
            progression: {
              version: 1,
              xp: { street: 240, fame: 0, hustle: 0 },
              title: null,
              events: {},
            },
          }),
        );
      });
      await page.reload();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator(".rank-moment")).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.locator(".rank-moment")).toContainText("Corner kid");
    },
  },
  {
    // finished scored game prize card with grade and earned XP
    name: "prize-card",
    query: "room=city&view=full&prizehold=1",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/prizeDesk.ts').then((m) => m.award('bowling', 190))",
      );
      await expect(page.locator(".prize-card")).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.locator(".prize-card .prize-xp")).toBeVisible();
    },
  },
  {
    // shop counter open with stock, prices, buy and shoplift options
    name: "shop-panel",
    query: "room=city",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/shopRequest.ts').then((m) => m.openShop('thrift', 'Thrift Temple'))",
      );
      await expect(
        page.getByRole("dialog", { name: "Thrift Temple" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    // closet mirror open to face tab with brow and makeup controls
    name: "closet-mirror",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await expect(page.locator(".mirror-panel")).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.getByRole("tab", { name: "Face" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    },
  },
  {
    // city map dialog showing streets, neighborhoods and event calendar
    name: "city-map",
    query: "room=city",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/cityMapRequest.ts').then((m) => m.requestCityMap())",
      );
      await expect(page.getByRole("dialog", { name: "City map" })).toBeVisible({
        timeout: 120_000,
      });
    },
  },
  {
    // weekly club events schedule inside the city map dialog
    name: "event-calendar",
    query: "room=city",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/cityMapRequest.ts').then((m) => m.requestCityMap())",
      );
      await expect(page.getByRole("dialog", { name: "City map" })).toBeVisible({
        timeout: 120_000,
      });
      const cal = page.getByRole("region", { name: "Events", exact: true });
      await expect(cal).toBeVisible();
      await cal.scrollIntoViewIfNeeded();
    },
  },
  {
    // Planned annual calendar in the existing date preview, with weekly events intact.
    name: "annual-festival-calendar",
    query: "room=city&date=2027-10-31",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/cityMapRequest.ts').then((m) => m.requestCityMap())",
      );
      await expect(page.getByRole("dialog", { name: "City map" })).toBeVisible({
        timeout: 120_000,
      });
      const cal = page.getByRole("region", { name: "Annual festivals" });
      await expect(cal).toBeVisible();
      await expect(cal).toContainText("Haunted October");
      await cal.scrollIntoViewIfNeeded();
    },
  },
  {
    // collections dialog showing photo album places and closet sets
    name: "collections",
    query: "room=city",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/collectionsBook.ts').then((m) => m.collectionsBook.set({ open: true }))",
      );
      await expect(
        page.getByRole("dialog", { name: "Collections" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    name: "fish-journal",
    query: "room=city",
    act: async (page) => {
      await page.evaluate(() => {
        const key = "daydaze-save-v1";
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        const save: Record<string, unknown> =
          typeof parsed === "object" && parsed !== null
            ? Object.fromEntries(Object.entries(parsed))
            : {};
        localStorage.setItem(
          key,
          JSON.stringify({
            ...save,
            fishJournal: { marina: { Sardine: 0.2, "Sunset marlin": 21.4 } },
          }),
        );
      });
      await page.reload();
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/collectionsBook.ts').then((m) => m.collectionsBook.set({ open: true, tab: 'Fishing' }))",
      );
      await expect(
        page.getByRole("region", { name: "Starboard Marina" }),
      ).toContainText("Best 21.4 kg", { timeout: 120_000 });
    },
  },
  {
    // daily streak dialog with calendar and flame milestone ladder
    name: "streak-panel",
    query: "room=city",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/hud/Streak.tsx').then((m) => m.openStreak())",
      );
      await expect(
        page.getByRole("dialog", { name: "Daily streak" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    // graphics sheet: presets, advanced switches and live FPS readout
    name: "graphics-menu",
    query: "room=city&view=full",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Graphics", exact: true }).click();
      await expect(
        page.getByRole("dialog", { name: "Graphics", exact: true }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    // online friends and account panel with room copies and strict chat filter
    name: "friends-panel",
    query: "room=city&view=full&online=1",
    viewport: { width: 1280, height: 1000 },
    before: async (page) => {
      const json = (body: unknown) => ({
        contentType: "application/json",
        body: JSON.stringify(body),
      });
      await page.route("**/api/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/api/me")
          return route.fulfill(
            json({
              id: "u_" + "a".repeat(20),
              name: "Dusty",
              isGuest: false,
              isAdmin: false,
            }),
          );
        if (pathname === "/api/friends")
          return route.fulfill(
            json({
              incoming: [],
              sent: [],
              friends: [
                {
                  id: "u_" + "b".repeat(20),
                  name: "Vela",
                  room: { roomId: "pulse", copy: 1 },
                },
              ],
            }),
          );
        return route.fulfill({ status: 404, body: "{}" });
      });
    },
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Friends", exact: true }).click();
      await expect(page.getByRole("region", { name: "Friends" })).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.getByRole("region", { name: "Account" })).toBeVisible();
      // the panel also renders while loading; a rejected fixture stays there
      await expect(
        page.getByRole("button", { name: "Go to Vela" }),
      ).toBeVisible({ timeout: 30_000 });
    },
  },
  inviteShot(
    "party-invite",
    "party",
    "party",
    "{ invite: who }",
    "Party invite",
  ),
  inviteShot(
    "duel-invite",
    "duel",
    "duel",
    "{ invite: { ...who, seed: 1 } }",
    "Card game invite",
  ),
  inviteShot(
    "race-invite",
    "raceFriend",
    "raceFriend",
    '{ ask: { ...who, track: "neon-oval" } }',
    "Race invite",
  ),
  inviteShot("ride-invite", "ride", "ride", "{ offer: who }", "Ride offer"),
  inviteShot(
    "together-invite",
    "together",
    "pairUp",
    '{ invite: { ...who, e: "hug" } }',
    "Emote invite",
  ),
  inviteShot(
    "cook-off-invite",
    "cookOff",
    "cookOff",
    "{ invite: { ...who, seed: 1 } }",
    "Cook-off invite",
  ),
  {
    // a friend's card: race, do-together and report/block menus
    name: "peer-card",
    query: "room=city&view=full&online=1",
    viewport: { width: 1280, height: 1000 },
    before: async (page) => {
      await page.route("**/api/**", (route) =>
        route.fulfill({ status: 404, body: "{}" }),
      );
    },
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/net/peerCard.ts').then((m) => m.peerCard.set({ open: { id: 'u_' + 'a'.repeat(20), name: 'Vela' } }))",
      );
      await expect(
        page.getByRole("region", { name: "Vela's card" }),
      ).toBeVisible({ timeout: 60_000 });
    },
  },
  {
    // 18+ dev preview: named dispensary menu and the collection after a buy
    name: "weed-shop-panel",
    query: "room=green-haze&adult=1&time=12:00&date=2026-12-23",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      const shop = page.getByRole("region", { name: "Dispensary" });
      await shop.getByText("Named strains", { exact: true }).click();
      await shop
        .getByRole("button", { name: "Buy Mango Mosaic joint" })
        .click();
      await page.getByRole("button", { name: "Pouch (1)" }).click();
      await expect(
        page.getByRole("button", { name: /^Use Mango Mosaic joint/ }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        page.getByRole("region", { name: "Strain collection" }),
      ).toBeVisible();
    },
  },
  {
    // crazy eights card table against an NPC
    name: "card-table",
    query: "room=jail",
    act: async (page) => {
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({ jail: { endsAt: Date.now() + 180_000 } }),
        );
      });
      await page.reload();
      await page
        .getByRole("button", { name: "Play cards with the guard" })
        .click();
      await expect(page.locator(".card-table")).toBeVisible({
        timeout: 120_000,
      });
    },
  },
  {
    // shoplifting test panel with suspicion meter at apartment shelf
    name: "shoplift-panel",
    query: "room=apartment",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("button", { name: "Practice at the shelf" }).click();
      await expect(
        page.getByRole("region", { name: "Practice shelf", exact: true }),
      ).toBeVisible();
    },
  },
  {
    // dance picker open with styles and moves
    name: "dance-picker",
    query: "room=city&view=full",
    act: async (page) => {
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.frames) >= 6,
        null,
        { timeout: 300_000 },
      );
      await page.getByRole("radio", { name: "Dance", exact: true }).click();
      await expect(
        page.getByRole("radiogroup", { name: "Dance move" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    // first-visit walkthrough card
    name: "onboarding",
    query: "room=city",
    before: firstVisit,
    act: async (page) => {
      await expect(
        page.getByRole("dialog", { name: "Welcome to Daydaze" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  {
    // the walkthrough's look step: the starter grid
    name: "onboarding-looks",
    query: "room=city",
    before: firstVisit,
    act: async (page) => {
      const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
      await welcome
        .getByRole("button", { name: "Next" })
        .click({ timeout: 120_000 });
      await expect(
        welcome.getByRole("radiogroup", { name: "Starter looks" }),
      ).toBeVisible();
    },
  },
  {
    // the walkthrough's last step: the three nights out
    name: "onboarding-night",
    query: "room=city",
    before: firstVisit,
    act: async (page) => {
      const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
      const next = welcome.getByRole("button", { name: "Next" });
      await next.click({ timeout: 120_000 });
      await next.click();
      await expect(
        welcome.getByRole("group", { name: "Pick a night out" }),
      ).toBeVisible();
    },
  },
  {
    // after picking Fame: the Tonight card with its route, on a phone
    name: "first-night-plan-phone",
    query: "room=city",
    viewport: { width: 390, height: 844 },
    touch: true,
    before: firstVisit,
    act: async (page) => {
      const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
      const next = welcome.getByRole("button", { name: "Next" });
      await next.click({ timeout: 120_000 });
      await next.click();
      await welcome.getByRole("button", { name: /Fame: Karaoke Loft/ }).click();
      await expect(
        page.getByRole("region", { name: "Tonight's plan" }),
      ).toBeVisible();
    },
  },
  {
    // a saved Hustle plan, inside the Belt Sushi Yard: the start button and controls
    name: "first-night-arrival",
    query: "room=sushi-bar",
    before: async (page) => {
      await page.addInitScript(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            name: "Dana",
            onboarded: true,
            firstNight: { path: "hustle", done: false },
          }),
        );
      });
    },
    act: async (page) => {
      await expect(
        page.getByRole("region", { name: "Tonight's plan" }),
      ).toContainText("Catch some sushi", { timeout: 120_000 });
    },
  },
  {
    // The city ticker on a phone, with a real-shaped weekly board response.
    name: "city-news-mobile",
    query: "room=city&view=full&online=1",
    viewport: { width: 390, height: 844 },
    touch: true,
    before: async (page) => {
      let started = false;
      await page.route("**/api/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/guest") {
          started = true;
          return route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({
              id: "u_" + "a".repeat(20),
              name: "Mochi",
              isGuest: true,
              isAdmin: false,
            }),
          });
        }
        if (path.startsWith("/api/leaderboard/")) {
          if (!started) return route.fulfill({ status: 401, body: "{}" });
          const week = 7 * 24 * 3_600_000;
          const startsAt = Math.floor(Date.now() / week) * week;
          return route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({
              week: 1,
              startsAt,
              endsAt: startsAt + week,
              entries: [{ name: "Mochi", rank: 1, value: 100 }],
              you: null,
            }),
          });
        }
        return route.fulfill({ status: 404, body: "{}" });
      });
    },
    act: async (page) => {
      await cityReady(page);
      await expect(page.getByRole("note", { name: "City news" })).toBeVisible();
    },
  },
  {
    // an account's game menu, with a weekly board from a stand-in server
    name: "weekly-board",
    query: "room=city&view=full&online=1",
    viewport: { width: 1280, height: 1000 },
    before: async (page) => {
      const json = (body: unknown) => ({
        contentType: "application/json",
        body: JSON.stringify(body),
      });
      const week = 7 * 24 * 3_600_000;
      const startsAt = Math.floor(Date.now() / week) * week;
      const names = ["Mochi", "Vela", "Juniper", "Rue", "Odessa", "Pip"];
      await page.route("**/api/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/me")
          return route.fulfill(
            json({
              id: "u_" + "a".repeat(20),
              name: "Dusty",
              isGuest: false,
              isAdmin: false,
            }),
          );
        if (path.startsWith("/api/leaderboard/"))
          return route.fulfill(
            json({
              week: 1,
              startsAt,
              endsAt: startsAt + week,
              entries: names.map((name, i) => ({
                name,
                rank: i + 1,
                value: 4200 - i * 530,
              })),
              you: { rank: 4, value: 2610 },
            }),
          );
        return route.fulfill({ status: 404, body: "{}" });
      });
    },
    act: async (page) => {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      const boards = page.getByRole("region", { name: "Weekly boards" });
      await expect(boards.getByText(/^You: #4/)).toBeVisible();
      await boards.scrollIntoViewIfNeeded();
    },
  },
  {
    // a finished game for an account: the card shows the server's XP and note
    name: "prize-note",
    query: "room=city&view=full&online=1&prizehold=1",
    before: async (page) => {
      const json = (body: unknown) => ({
        contentType: "application/json",
        body: JSON.stringify(body),
      });
      await page.route("**/api/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/api/me")
          return route.fulfill(
            json({
              id: "u_" + "a".repeat(20),
              name: "Dusty",
              isGuest: false,
              isAdmin: false,
            }),
          );
        if (pathname === "/api/save")
          return route.fulfill(
            json(
              JSON.parse(
                serializeSave({
                  ...createDefaultSave("Dusty"),
                  onboarded: true,
                }),
              ),
            ),
          );
        if (pathname === "/api/progress/score")
          return route.fulfill(
            json({
              xp: { street: 0, fame: 125, hustle: 0 },
              title: null,
              dailyXpLeft: 4875,
              grade: "S",
              ladder: "fame",
              gained: 125,
              best: true,
              capped: false,
            }),
          );
        return route.fulfill({ status: 404, body: "{}" });
      });
    },
    act: async (page) => {
      // the account's save has come down, so the score may go up
      await page.waitForFunction(
        "import('/src/client/net/account.ts').then((m) => m.account.get().cloudReady)",
        null,
        { timeout: 300_000 },
      );
      await page.evaluate(
        "import('/src/client/ui/state/prizeDesk.ts').then((m) => m.award('bowling', 190))",
      );
      await expect(page.getByText("4,875 XP left today")).toBeVisible();
    },
  },
  {
    name: "credits",
    query: "room=city&view=full",
    act: async (page) => {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Credits", exact: true }).click();
      await expect(
        page.getByRole("dialog", { name: "Credits", exact: true }),
      ).toBeVisible();
    },
  },
  {
    name: "credits-mobile",
    query: "room=city&view=full",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page) => {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Credits", exact: true }).click();
      await expect(
        page.getByRole("dialog", { name: "Credits", exact: true }),
      ).toBeVisible();
    },
  },
  {
    // the wheel zooms from the overview all the way in on her face
    name: "city-zoom",
    query: "room=city",
    live: true,
    act: async (page) => {
      const canvas = page.locator("canvas");
      await canvas.waitFor();
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.mouse.move(640, 400);
      for (let i = 0; i < 60; i++) await page.mouse.wheel(0, -100);
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.camDistance) < 1,
        null,
        { timeout: 120_000 },
      );
    },
  },
  {
    // the same close-up on the high tier (the hair's soft edges and shine)
    name: "city-zoom-high",
    query: "quality=high&room=city",
    live: true,
    act: async (page) => {
      const canvas = page.locator("canvas");
      await canvas.waitFor();
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.mouse.move(640, 400);
      for (let i = 0; i < 60; i++) await page.mouse.wheel(0, -100);
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.camDistance) < 1,
        null,
        { timeout: 120_000 },
      );
    },
  },
  {
    // the park's street-food stop from the zoomed-out orbit camera: the view the
    // low tier's triangle budget has to hold (src/game/city/budget.ts)
    name: "park-wide",
    query: "room=city&view=full&time=12:00&at=254,-264",
    live: true,
    act: async (page) => {
      await furnitureReady(page);
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.streetFood === "ready",
        null,
        { timeout: 300_000 },
      );
      await page.mouse.move(850, 350);
      await page.mouse.wheel(0, 1400);
      await page.waitForFunction(
        () =>
          Number(document.querySelector("canvas")?.dataset.camDistance) > 20,
        null,
        { timeout: 120_000 },
      );
    },
  },
  {
    // the west end of the avenue, the plan-heaviest spot on the low tier
    name: "w144-wide",
    query: "room=city&view=full&time=12:00&at=-144,0",
    live: true,
  },
  // the dock's contextual actions (ui/ActionDock.tsx) and the close zoom:
  // before and after the HUD declutter, on the same shots
  {
    name: "hud-city",
    query: "room=city&view=full&time=12:00",
    live: true,
    act: cityReady,
  },
  // standing inside the karaoke walk-in (walkIns.ts): the HUD, venue audio
  // and visit rules there differ from the street
  {
    name: "city-walk-in-karaoke",
    live: true,
    query: "room=city&view=full&time=12:00&at=119.8,66",
    act: cityReady,
  },
  {
    name: "hud-el",
    live: true,
    query: "room=city&view=full&time=12:00&at=28,9.5",
    act: async (page: Page) => {
      await expect(
        page.getByRole("button", { name: /^Ride the El to / }).first(),
      ).toBeVisible({ timeout: 300_000 });
    },
  },
  {
    name: "hud-el-more",
    live: true,
    query: "room=city&view=full&time=12:00&at=28,9.5",
    act: async (page: Page) => {
      await expect(
        page.getByRole("button", { name: /^Ride the El to / }).first(),
      ).toBeVisible({ timeout: 300_000 });
      const more = page.getByRole("button", { name: "More actions" });
      // before the HUD declutter there is no menu to open
      if (await more.count()) await more.click();
    },
  },
  {
    name: "hud-mobile",
    live: true,
    query: "room=city&view=full&time=12:00&at=28,9.5",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page: Page) => {
      await expect(
        page.getByRole("button", { name: /^Ride the El to / }).first(),
      ).toBeVisible({ timeout: 300_000 });
      const more = page.getByRole("button", { name: "More actions" });
      if (await more.count()) await more.click();
    },
  },
  {
    // the mood control on the chat bar's left end, and the venue nav chips
    // stacked up the bottom right (the arcade bar's games)
    name: "hud-venue-nav",
    live: true,
    query: "room=arcade-bar&view=full",
    act: async (page: Page) => {
      await expect(
        page.getByRole("navigation", { name: "Games in this room" }),
      ).toBeVisible({ timeout: 300_000 });
      await expect(
        page.getByRole("textbox", { name: "Chat message" }),
      ).toBeVisible();
    },
  },
  {
    // a phone: the chat is a speech button until tapped, then the input
    // covers the action bar
    name: "hud-mobile-chat",
    live: true,
    query: "room=city&view=full&time=12:00&at=28,9.5",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page: Page) => {
      await expect(
        page.getByRole("button", { name: /^Ride the El to / }).first(),
      ).toBeVisible({ timeout: 300_000 });
      await page.getByRole("button", { name: "Chat", exact: true }).click();
      await expect(
        page.getByRole("textbox", { name: "Chat message" }),
      ).toBeFocused();
    },
  },
  {
    // a phone: the Dance mood's picker opens above the mood control
    name: "hud-mobile-dance",
    live: true,
    query: "room=city&view=full&time=12:00",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page.getByRole("radio", { name: "Dance", exact: true }).click();
      await expect(
        page.getByRole("radiogroup", { name: "Dance move" }),
      ).toBeVisible({ timeout: 120_000 });
    },
  },
  // the phone HUD top: the one-line venue card expanded by a tap, and the Menu tiles
  {
    name: "hud-mobile-card",
    live: true,
    query: "room=city&view=full&time=12:00",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page: Page) => {
      await cityReady(page);
      // the 4 s expansion would end before the slow renderer takes the shot
      await page.evaluate(() => {
        const native = window.setTimeout.bind(window);
        Reflect.set(window, "setTimeout", (fn: TimerHandler, ms?: number) =>
          native(
            fn,
            ms !== undefined && ms > 3000 && ms <= 4000 ? 600_000 : ms,
          ),
        );
      });
      await page.getByRole("button", { name: "Venue details" }).click();
      await expect(
        page.getByRole("group", { name: "Your level" }),
      ).toBeVisible();
    },
  },
  {
    name: "hud-mobile-menu",
    live: true,
    query: "room=city&view=full&time=12:00",
    viewport: { width: 390, height: 844 },
    touch: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
    },
  },
  {
    // the Settings pane inside the Menu dialog (desktop)
    name: "hud-menu-settings",
    live: true,
    query: "room=city&view=full&time=12:00",
    act: async (page: Page) => {
      await cityReady(page);
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(
        page.getByRole("region", { name: "Settings" }),
      ).toBeVisible();
    },
  },
  { name: "hud-room", query: "room=lune&view=full", live: true },
  {
    name: "zoom-dressing",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      // not just ten frames: the click times out while the city streams in
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      // the studio replaces the world camera (CameraRig is unmounted), and
      // the open Face tab already frames her face: no wheel zoom to wait on
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.studio === "ready",
        null,
        { timeout: 300_000 },
      );
    },
  },
  // the closet's belt and scarf rows: a western belt and a knit scarf put
  // on, the scarf row in view beside the doll wearing both
  {
    name: "closet-belts-scarves",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Outfit", exact: true }).click();
      await page
        .getByRole("radiogroup", { name: "Belt", exact: true })
        .getByRole("radio", { name: "Western belt", exact: true })
        .click();
      const scarves = page.getByRole("radiogroup", {
        name: "Scarf",
        exact: true,
      });
      await scarves
        .getByRole("radio", { name: "Knit scarf", exact: true })
        .click();
      await scarves.scrollIntoViewIfNeeded();
      // two frames on, the render loop has the new parts, so the marker
      // reads "loading" until they have drawn
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.avatar === "ready",
        null,
        { timeout: 120_000 },
      );
    },
  },
  // the closet's bag row with the carried bags: a straw basket bag put on,
  // hanging in the doll's closed right hand beside the row
  {
    name: "closet-carried-bags",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Outfit", exact: true }).click();
      const bags = page.getByRole("radiogroup", { name: "Bag", exact: true });
      await bags
        .getByRole("radio", { name: "Straw basket bag", exact: true })
        .click();
      await bags.scrollIntoViewIfNeeded();
      // two frames on, the render loop has the new parts, so the marker
      // reads "loading" until they have drawn
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.avatar === "ready",
        null,
        { timeout: 120_000 },
      );
    },
  },
  // the closet's bag row: a shoulder bag put on and dyed, so the doll
  // carries it beside the row's tiles and colors
  {
    name: "closet-bags",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Outfit", exact: true }).click();
      const bags = page.getByRole("radiogroup", { name: "Bag", exact: true });
      await bags
        .getByRole("radio", { name: "Shoulder bag", exact: true })
        .click();
      await bags.scrollIntoViewIfNeeded();
      // two frames on, the render loop has seen the bag, so the avatar marker
      // reads "loading" until it has drawn (not the "ready" from before)
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.avatar === "ready",
        null,
        { timeout: 120_000 },
      );
    },
  },
  // shirt, pencil skirt, puffer and tights put on one slot at a time
  {
    name: "closet-wardrobe",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Outfit", exact: true }).click();
      for (const [slot, item] of [
        ["Top", "Striped shirt"],
        ["Bottom", "Pencil skirt"],
        ["Outerwear", "Puffer jacket"],
        ["Legwear", "Opaque tights"],
      ] as const)
        await page
          .getByRole("radiogroup", { name: slot, exact: true })
          .getByRole("radio", { name: item, exact: true })
          .click();
      await page
        .getByRole("radiogroup", { name: "Outerwear", exact: true })
        .scrollIntoViewIfNeeded();
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.avatar === "ready",
        null,
        { timeout: 120_000 },
      );
    },
  },
  // the closet's search, style filter, favorites and saved outfits
  // (WardrobePicker.tsx): a long Top row with a favorite, a saved outfit, and
  // a search with no match
  {
    name: "closet-find",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await favoriteAndSave(page);
      await page
        .getByRole("searchbox", { name: "Search clothes" })
        .scrollIntoViewIfNeeded();
    },
  },
  {
    name: "closet-saved",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await favoriteAndSave(page);
      await page
        .getByRole("button", { name: "Delete Brunch", exact: true })
        .scrollIntoViewIfNeeded();
    },
  },
  {
    name: "closet-find-empty",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Outfit", exact: true }).click();
      await page
        .getByRole("searchbox", { name: "Search clothes" })
        .fill("zzzz");
      await page.getByRole("status").waitFor();
    },
  },
  // the Makeup tab's search and filters (MirrorPanel.tsx): the Brown color
  // narrows the lipstick and eyeshadow swatches
  {
    name: "closet-makeup-find",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Makeup", exact: true }).click();
      const find = page.getByRole("region", {
        name: "Find makeup and accessories",
      });
      await find
        .getByRole("radiogroup", { name: "Color", exact: true })
        .getByRole("radio", { name: "Brown", exact: true })
        .click();
      await find.scrollIntoViewIfNeeded();
    },
  },
  // the closet's jewelry: large hoops on both ears in rose gold, so the
  // mirror's close-up shows them on the doll
  {
    name: "closet-jewelry",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      // rose gold is a shop metal: own it so the mirror offers it
      await page.evaluate(() => {
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            name: "Dana",
            onboarded: true,
            wardrobe: ["metal-rose-gold"],
          }),
        );
      });
      await page.reload();
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Makeup", exact: true }).click();
      await page
        .getByRole("radiogroup", { name: "Earlobes piece", exact: true })
        .getByRole("radio", { name: "Large hoop", exact: true })
        .click();
      const metal = page.getByRole("radiogroup", {
        name: "Metal",
        exact: true,
      });
      await metal
        .getByRole("radio", { name: "Rose gold", exact: true })
        .click();
      await metal.scrollIntoViewIfNeeded();
    },
  },
  // the closet's Hair tab scrolled to the style tiles for the cuts added
  // last (every one needs its picture, not a blank square)
  {
    name: "closet-hair-tiles",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Hair", exact: true }).click();
      const last = page
        .getByRole("radiogroup", { name: "Hair style", exact: true })
        .getByRole("radio", { name: "Long with curled ends", exact: true });
      await last.scrollIntoViewIfNeeded();
      // a broken tile URL leaves naturalWidth at 0, so `complete` alone is not enough
      await expect
        .poll(() =>
          last
            .locator("img")
            .evaluate((el) =>
              el instanceof HTMLImageElement ? el.naturalWidth : 0,
            ),
        )
        .toBeGreaterThan(0);
    },
  },
  // the closet's hair pieces: a padded headband in sapphire, so the mirror
  // shows it on the doll and the fabric piece's Color swatches
  {
    name: "closet-hair-pieces",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Makeup", exact: true }).click();
      await page
        .getByRole("radiogroup", { name: "Jewelry spot", exact: true })
        .getByRole("radio", { name: "Headband", exact: true })
        .click();
      await page
        .getByRole("radiogroup", { name: "Headband piece", exact: true })
        .getByRole("radio", { name: "Padded headband", exact: true })
        .click();
      const color = page.getByRole("radiogroup", {
        name: "Headband color",
        exact: true,
      });
      await color.getByRole("radio", { name: "Sapphire", exact: true }).click();
      await color.scrollIntoViewIfNeeded();
    },
  },
  // the closet's glasses: aviators in gold with gold mirror lenses, so the
  // mirror shows them on the doll beside the frame and lens swatches
  {
    name: "closet-glasses",
    query: "room=city&view=full",
    live: true,
    act: async (page: Page) => {
      await cityReady(page);
      await page
        .getByRole("button", { name: "Dressing room", exact: true })
        .click();
      await page.getByRole("tab", { name: "Makeup", exact: true }).click();
      await page
        .getByRole("radiogroup", { name: "Glasses", exact: true })
        .getByRole("radio", { name: "Aviator", exact: true })
        .click();
      await page
        .getByRole("radiogroup", { name: "Frame color", exact: true })
        .getByRole("radio", { name: "Gold", exact: true })
        .click();
      const lenses = page.getByRole("radiogroup", {
        name: "Lenses",
        exact: true,
      });
      await lenses
        .getByRole("radio", { name: "Gold mirror", exact: true })
        .click();
      await lenses.scrollIntoViewIfNeeded();
    },
  },
  // Character Lab (?lab=character)
  {
    name: "character-lab",
    query: "lab=character&quality=low",
    live: true,
    act: async (page: Page) => {
      await page.waitForSelector("main.character-lab", { timeout: 60_000 });
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.labReady === "true" ||
          Number(document.querySelector("canvas")?.dataset.frames) >= 10,
        null,
        { timeout: 120_000 },
      );
    },
  },
  {
    name: "zoom-room",
    query: "room=salon&time=12:00&date=2026-12-23",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      await page.mouse.move(640, 400);
      for (let i = 0; i < 60; i++) await page.mouse.wheel(0, -100);
      await page.waitForFunction(
        () =>
          Number(document.querySelector("canvas")?.dataset.camDistance) < 1.1,
        null,
        { timeout: 120_000 },
      );
      console.log(
        "zoom-room elevation (deg):",
        await page.evaluate(
          () => document.querySelector("canvas")?.dataset.camElevation,
        ),
      );
    },
  },
  {
    name: "zoom-keys",
    query: "room=lune&view=full",
    live: true,
    act: async (page: Page) => {
      await page.waitForFunction(
        () => document.querySelector("canvas")?.dataset.frames === "10",
        null,
        { timeout: 300_000 },
      );
      for (let i = 0; i < 9; i++) await page.keyboard.press("+");
      await page.waitForFunction(
        () =>
          Number(document.querySelector("canvas")?.dataset.camDistance) < 1.1,
        null,
        { timeout: 120_000 },
      );
    },
  },
  {
    name: "city-mobile",
    query: "room=city&view=full",
    viewport: { width: 390, height: 844 },
    touch: true,
  },
  { name: "speedway-grid", query: "room=speedway" },
  { name: "cars-lineup", query: "room=speedway&lineup=cars" },
  {
    // the same cars with a wrap, gold rims, smoked windows and underglow
    name: "cars-lineup-mods",
    query:
      "room=speedway&lineup=cars&wrap=stripes&rims=gold&tint=smoke&glow=pink",
  },
  {
    name: "cars-lineup-two-tone",
    query: "room=speedway&lineup=cars&wrap=two-tone&rims=pink",
  },
  {
    name: "speedway-racing",
    query: "room=speedway",
    live: true,
    act: async (page) => {
      const canvas = page.getByRole("img", { name: "3D room view" });
      await page.getByRole("button", { name: "Race the Neon Oval" }).click();
      await expect(canvas).toHaveAttribute("data-race-phase", "racing", {
        timeout: 120_000,
      });
      await page.keyboard.down("KeyW");
    },
  },
  {
    name: "speedway-bumper",
    query: "room=speedway",
    live: true,
    act: async (page) => {
      const canvas = page.getByRole("img", { name: "3D room view" });
      await page.getByRole("button", { name: "Bumper cars" }).click();
      await expect(canvas).toHaveAttribute("data-race-phase", "bumpers");
    },
  },
  {
    name: "speedway-mobile",
    query: "room=speedway",
    viewport: { width: 390, height: 844 },
    touch: true,
    live: true,
    act: async (page) => {
      const canvas = page.getByRole("img", { name: "3D room view" });
      await page.getByRole("button", { name: "Race the Neon Oval" }).click();
      await expect(canvas).toHaveAttribute("data-race-phase", "racing", {
        timeout: 120_000,
      });
    },
  },
  // a 13+ player half an hour in without a bite: the gentle hunger HUD
  {
    name: "hungry-hud",
    query: "room=city",
    act: async (page) => {
      await page.evaluate(async (source) => {
        const mod: unknown = await import(/* @vite-ignore */ source);
        const tick: unknown =
          typeof mod === "object" && mod !== null
            ? Reflect.get(mod, "tickNeeds")
            : undefined;
        if (typeof tick !== "function") throw new Error("Missing tickNeeds");
        Reflect.apply(tick, undefined, [1800]);
      }, "/src/client/food/store.ts");
      await expect(
        page.getByRole("region", { name: "Food and water needs" }),
      ).toBeVisible();
    },
  },
  { name: "point-and-eat-kitchen", query: "room=filipino-joint" },
  {
    name: "jade-whisk-boba-matcha",
    query: "room=boba-matcha&time=12:00&date=2026-12-23",
  },
  { name: "purple-pandesal-ube", query: "room=ube-bakery" },
  {
    name: "ube-bakery-counter",
    query: "room=ube-bakery&cam=0,2.1,3,0,1.1,-0.9",
  },
  { name: "farm", query: "room=farm" },
  ...(["low", "ultra"] as const).map((quality) => ({
    name: `farm-ripe-crops-${quality}`,
    query:
      quality === "low"
        ? "room=farm&quality=low&at=0,4&time=12:00&cam=7,5.5,8,0,0.5,-1.5"
        : "room=farm&quality=ultra&at=0,4&time=12:00&cam=3,3.5,5,0,0.6,-1.5&fov=60",
    act: async (page: Page) => {
      await page.evaluate(() => {
        const plantedAt = Date.now() - 600_000;
        localStorage.setItem(
          "daydaze-save-v1",
          JSON.stringify({
            onboarded: true,
            farm: {
              plots: ["carrot", "tomato", "corn", "wheat"].map((crop) => ({
                crop,
                plantedAt,
                wateredAt: plantedAt,
              })),
            },
          }),
        );
      });
      await page.reload();
      await page.waitForFunction(
        (detail) =>
          ["carrot", "tomato", "corn", "wheat"].every(
            (crop, plot) =>
              document
                .querySelector("canvas")
                ?.getAttribute(`data-farm-crop-${plot}-${crop}-${detail}`) ===
              "true",
          ),
        quality === "low" ? "low" : "high",
        { timeout: 600_000 },
      );
    },
  })),

  { name: "garden", query: "room=garden" },
  {
    name: "farm-harvest-basket",
    query:
      "room=farm&quality=ultra&view=room&at=14,16&cam=14.5,1.4,15.2,12.65,0.25,13.45",
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.harvestBasketDetail ===
          "high",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "farm-harvest-basket-low",
    query:
      "room=farm&quality=low&view=room&at=14,16&cam=14.5,1.4,15.2,12.65,0.25,13.45",
    act: async (page) => {
      await page.waitForFunction(
        () =>
          document.querySelector("canvas")?.dataset.harvestBasketDetail ===
          "medium",
        null,
        { timeout: 600_000 },
      );
    },
  },
  {
    name: "farm-mastery",
    query: "room=farm",
    act: async (page) => {
      await page
        .getByRole("button", { name: "Mastery", exact: true })
        .click({ timeout: 120_000 });
      await expect(
        page.getByRole("list", { name: "Crop mastery" }),
      ).toBeVisible();
    },
  },
  {
    name: "garden-mastery",
    query: "room=garden",
    act: async (page) => {
      await page
        .getByRole("button", { name: "Mastery", exact: true })
        .click({ timeout: 120_000 });
      await expect(
        page.getByRole("list", { name: "Crop mastery" }),
      ).toBeVisible();
    },
  },

  // close on the north pasture's fence rails and the plots
  { name: "farm-fence", query: "room=farm&cam=12,3.5,-1,12,0.6,-12" },
  {
    name: "plate-rush-app",
    query: "room=city",
    act: async (page) => {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page.getByRole("button", { name: "Plate Rush" }).click();
      await expect(
        page.getByRole("dialog", { name: "Plate Rush" }),
      ).toBeVisible();
    },
  },
  // the paired kisses mid-kiss, in profile, at three height pairings
  lineupShot("together-kiss", "emote=kiss", "together"),
  lineupShot("together-cheek-kiss", "emote=cheek-kiss", "together"),
  lineupShot("together-hug", "emote=hug", "together"),
  lineupShot("together-forehead-kiss", "emote=forehead-kiss", "together"),
  // 18+: passing the joint, mid-handoff (4 s into the 8 s loop)
  lineupShot("together-pass-joint", "emote=pass-joint&at=3.6", "together"),
  // hair style rows (women, then men), from the front and from behind
  lineupShot(
    "hair-women-1",
    `styles=rapunzel,long-waves,fishtail,layered-long,sleek-side,high-pony&colors=${HAIR_COLORS}`,
  ),
  lineupShot(
    "hair-women-1-back",
    `styles=rapunzel,long-waves,fishtail,layered-long,sleek-side,high-pony&colors=${HAIR_COLORS}&${BEHIND}`,
  ),
  lineupShot(
    "hair-women-2",
    "styles=twin-tails,lob,blunt-bob,sidebob,side-fringe,messy-bun&colors=1b1014,ff8a3d,4a2a1c,3a6bff,c0c0c8,7ee8a2",
  ),
  lineupShot(
    "hair-men-1",
    `men=1&styles=quiff,side-part,tousled,messy-curls,crew,slick-back&colors=${MEN_COLORS}`,
  ),
  lineupShot(
    "hair-men-1-back",
    `men=1&styles=quiff,side-part,tousled,messy-curls,crew,slick-back&colors=${MEN_COLORS}&${BEHIND}`,
  ),
  lineupShot(
    "hair-men-2",
    "men=1&styles=mop,pompadour,mohawk,spiky-crop,crew,quiff&colors=1b1014,3a6bff,ff4fb3,4a2a1c,b77a3e,7b4dff",
  ),
  // miccall's "Female hairs" (refit_hair.py), front and back
  ...[
    "wavy-fringe,swept-waves,face-frame,curl-updo",
    "side-pony,hime-cut,high-bun-pony,straight-bangs",
  ].flatMap((styles, i) => [
    lineupShot(
      `hair-miccall-${i + 1}`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d,3a6bff`,
    ),
    lineupShot(
      `hair-miccall-${i + 1}-back`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d,3a6bff&${BEHIND}`,
    ),
  ]),
  // Vincent Page's "FREE 21 Realtime man Hairstyles collection" (refit_hair.py),
  // front and back
  ...[
    "tousled-pony,choppy-half-bun,pony-bangs,bangs-bob",
    "braid-tail,layered-bangs,rolled-updo,wavy-bob",
    "bangs-top-knot,choppy-crop,swept-curls,side-tail",
    "center-waves,curled-ends",
  ].flatMap((styles, i) => [
    lineupShot(
      `hair-vp21-${i + 1}`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d,3a6bff`,
    ),
    lineupShot(
      `hair-vp21-${i + 1}-back`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d,3a6bff&${BEHIND}`,
    ),
  ]),
  // Vincent Page's "12 Real-time woman Hairstyles collection 09"
  // (refit_hair.py), front and back
  ...[
    "temple-braids,curl-locks,crown-braid-curls",
    "ringlets,bubble-pigtails",
  ].flatMap((styles, i) => [
    lineupShot(
      `hair-v09-${i + 1}`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d`,
    ),
    lineupShot(
      `hair-v09-${i + 1}-back`,
      `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d&${BEHIND}`,
    ),
  ]),
  // createaccess's "Braided Tied-back Short Hair" (refit_hair.py), front and
  // back, on women and men
  ...["", "men=1&"].flatMap((men) => [
    lineupShot(
      `hair-braided-tieback${men ? "-men" : ""}`,
      `${men}styles=braided-tieback,braided-tieback,braided-tieback&colors=1b1014,4a2a1c,ff4fb3`,
    ),
    lineupShot(
      `hair-braided-tieback${men ? "-men" : ""}-back`,
      `${men}styles=braided-tieback,braided-tieback,braided-tieback&colors=1b1014,4a2a1c,ff4fb3&${BEHIND}`,
    ),
  ]),
  // Vincent Page's "FREE Male Fashion Hair collection 01" (refit_hair.py):
  // the men front and back, the women front
  ...[
    "faux-hawk,mop-fringe,wavy-side-part,middle-part-flow,bowl-cut",
    "center-curtains,slick-half-tail,swept-side-part,fade-crop,undercut-swoop",
    "fade-quiff,textured-fade,tousled-fringe,curly-top",
  ].flatMap((styles, i) => {
    const q = `styles=${styles}&colors=4a2a1c,1b1014,ff8a3d,b77a3e,3a6bff`;
    return [
      lineupShot(`hair-vpm-${i + 1}`, `${q}&men=1`),
      lineupShot(`hair-vpm-${i + 1}-back`, `${q}&men=1&${BEHIND}`),
      lineupShot(`hair-vpm-${i + 1}-women`, q),
    ];
  }),
  // pocolov's Hair 17 and Hair 16 with their own textures (refit_hair.py):
  // front, back, on the man, and on the low tier for the cards' alpha sorting
  ...[
    ["", ""],
    ["-back", `&${BEHIND}`],
    ["-men", "&men=1"],
    ["-low", "&quality=low"],
  ].map(([suffix, extra]) =>
    lineupShot(
      `hair-pocolov${suffix}`,
      `styles=mermaid,wispy-layers,mermaid,wispy-layers&colors=4a2a1c,1b1014,ff8a3d,d8c39a${extra}`,
    ),
  ),
  // the MakeHuman community styles (doll_hair.py COMMUNITY), front and back
  ...[
    "bob,lob,sidebob,pigtails,messy-bun,waves",
    "long-straight,mid-wavy,mid-straight,puffs,cornrows,quiff",
    // the ones that keep their source's texture (SOURCE_TEXTURES, #1156)
    "pigtails,fishtail,messy-french-braid,layered-long,spiky-pony",
  ].flatMap((styles, i) => [
    lineupShot(
      `hair-community-${i + 1}`,
      `styles=${styles}&colors=${HAIR_COLORS}`,
    ),
    lineupShot(
      `hair-community-${i + 1}-back`,
      `styles=${styles}&colors=${HAIR_COLORS}&${BEHIND}`,
    ),
  ]),
  // the styles doll_hair.py sweeps back off the eyes (CLEAR_EYES, #1102),
  // close up from the front and three-quarters, on both builds: both eyes
  // must show
  ...["long-straight", "mid-wavy"].flatMap((style) =>
    [
      ["", 1.53],
      ["-men", 1.65],
    ].flatMap(([men, eye]) => [
      lineupShot(
        `hair-eyes-${style}${men}`,
        `${men ? "men=1&" : ""}styles=${style}&colors=4a2a1c&cam=0,${eye},0.75&target=0,${eye},0`,
      ),
      lineupShot(
        `hair-eyes-${style}${men}-3q`,
        `${men ? "men=1&" : ""}styles=${style}&colors=4a2a1c&cam=0.48,${eye},0.58&target=0,${eye},0`,
      ),
    ]),
  ),
  // Shoulder-length hair's crown in light and dark colors (palette colors only:
  // the lineup rejects others, there is no pure white), from the front and
  // from above (#371): the crown must stay covered, never pale
  lineupShot(
    "hair-crown",
    "styles=mid-straight,mid-straight,mid-straight,mid-straight,mid-straight,mid-straight&colors=f1d78f,ffb3d9,b77a3e,4a2a1c,1b1014,c0c0c8",
  ),
  ...["f1d78f", "ffb3d9", "c0c0c8"].map((c) =>
    lineupShot(
      `hair-crown-close-${c}`,
      `styles=mid-straight&colors=${c}&cam=0,1.95,0.9&target=0,1.62,0`,
    ),
  ),
  // the styles refitted from Sketchfab hair (refit_hair.py STYLES), front and back
  ...[
    "twin-tails,buns,bantu-knots,hijab,turban",
    "pixie,low-pony,mid-curly,mermaid",
  ].flatMap((styles, i) => [
    lineupShot(`hair-refit-${i + 1}`, `styles=${styles}&colors=${HAIR_COLORS}`),
    lineupShot(
      `hair-refit-${i + 1}-back`,
      `styles=${styles}&colors=${HAIR_COLORS}&${BEHIND}`,
    ),
  ]),
  // close-ups of the speckle cases: men's and women's dark hair from behind,
  // and the Quiff's forehead in several colors
  lineupShot(
    "hair-close-men-back",
    "men=1&styles=crew,side-part,slick-back,messy-curls&colors=1b1014,4a2a1c,c0c0c8,1b1014&cam=0,1.62,-1.15",
  ),
  lineupShot(
    "hair-close-women-back",
    "styles=rapunzel,long-waves,layered-long&colors=1b1014,1b1014,4a2a1c&cam=0,1.5,-1.4",
  ),
  lineupShot(
    "hair-close-quiff",
    "men=1&styles=quiff,quiff,quiff,quiff&colors=1b1014,4a2a1c,b77a3e,c0c0c8&cam=0,1.62,1.3",
  ),
  // a man in the suit, up close and in motion: skin must not show through
  // the first-visit starter looks, four to a shot (src/game/avatar/starterLooks.ts)
  ...[0, 4, 8, 12, 16, 20].map((from) =>
    lineupShot(
      `starter-looks-${from / 4 + 1}`,
      `from=${from}&count=4`,
      "starters",
    ),
  ),
  lineupShot("doll-suit-chest", "men=1&styles=crew&cam=0,1.3,1.8"),
  lineupShot("doll-suit-men", "cam=0,1.1,4.2", "men"),
  lineupShot("doll-suit-pose", "men=1&outfit=suit", "pose"),
  lineupShot("doll-suit-sit", "men=1&outfit=suit", "sit"),
  lineupShot("doll-suit-dance", "men=1&outfit=suit", "dance"),
  // women walking in the trouser outfits, side on and from behind the knee
  lineupShot("doll-suit-track-side", "cam=0.6,0.6,3.2", "trackwalk"),
  lineupShot("doll-suit-track-back", "cam=-2.2,0.6,2.2", "trackwalk"),
  // the face shot's doll up close
  // strangers (seeded dolls, no jewelry of their own) wear a few pieces
  lineupShot("strangers-jewelry", "", "starters"),
  lineupShot("strangers-jewelry-men", "", "men"),
  lineupShot("jewelry-sets", "", "jewelry"),
  lineupShot("jewelry-sets-men", "men=1", "jewelry"),
  lineupShot("jewelry-ears", "", "jewel-ears"),
  lineupShot("jewelry-ears-men", "men=1", "jewel-ears"),
  lineupShot("jewelry-necks-men", "men=1", "jewel-necks"),
  lineupShot("jewelry-necks", "", "jewel-necks"),
  lineupShot("jewelry-over-neck", "", "jewel-over-neck"),
  lineupShot("jewelry-over-neck-men", "men=1", "jewel-over-neck"),
  lineupShot("jewelry-over-wrist", "", "jewel-over-wrist"),
  lineupShot("jewelry-over-wrist-men", "men=1", "jewel-over-wrist"),
  lineupShot("jewelry-hands", "", "jewel-hands"),
  lineupShot("jewelry-ankles", "", "jewel-ankles"),
  lineupShot("glasses-1", "", "glasses-1"),
  lineupShot("glasses-2", "", "glasses-2"),
  lineupShot("glasses-men", "men=1", "glasses-1"),
  lineupShot("hair-pieces-1", "", "hair-pieces-1"),
  lineupShot("hair-pieces-1-back", "", "hair-pieces-1-back"),
  lineupShot("hair-pieces-2", "", "hair-pieces-2"),
  lineupShot("hair-pieces-2-back", "", "hair-pieces-2-back"),
  lineupShot("hair-pieces-men", "men=1", "hair-pieces-1"),
  lineupShot("hair-pieces-men-back", "men=1", "hair-pieces-2-back"),
  lineupShot("doll-face", "", "face"),
  // skin and eye shading on deep skin, the masculine face and the eyes up close
  lineupShot("doll-face-deep", "skin=29", "face"),
  lineupShot("doll-face-men", "men=1", "face"),
  lineupShot("doll-eyes", "", "eyetile"),
  lineupShot("doll-eyes-deep", "skin=29", "eyetile"),
  // the iris size and limbal ring sliders at both ends, eyes up close (#1689)
  ...(
    [
      ["irisSize", "iris-size"],
      ["limbalRing", "limbal-ring"],
    ] as const satisfies readonly (readonly [keyof Face, string])[]
  ).flatMap(([id, slug]) =>
    ([-1, 1] as const).map((v) =>
      lineupShot(
        `doll-eyes-${slug}-${v < 0 ? "minus" : "plus"}`,
        `hair=bald&face=${encodeURIComponent(encodeFace({ ...DEFAULT_FACE, [id]: v }))}`,
        "eyetile",
      ),
    ),
  ),
  // the lashes' curl from three-quarters, where a flat card shows
  lineupShot("doll-face-3q", "cam=0.85,1.6,0.3", "face"),
  // each fine face slider at both ends, on the face camera
  ...(
    [
      ["faceWidth", "face-width"],
      ["lipCorners", "lip-corners"],
      ["upperLip", "upper-lip"],
      ["lowerLip", "lower-lip"],
      ["eyeSpacing", "eye-spacing"],
      ["eyeHeight", "eye-height"],
      ["foreheadHeight", "forehead"],
      ["cheekFullness", "cheek-fullness"],
    ] as const satisfies readonly (readonly [keyof Face, string])[]
  ).flatMap(([id, slug]) =>
    ([-1, 1] as const).map((v) =>
      lineupShot(
        `doll-face-${slug}-${v < 0 ? "minus" : "plus"}`,
        `face=${encodeURIComponent(encodeFace({ ...DEFAULT_FACE, [id]: v }))}`,
        "face",
      ),
    ),
  ),
  // mesh eyelash looks (#238, #1193), up close on both bodies: the lashes sit
  // on the lid edge, neither floating nor sunk into the eye, with the eyes at
  // both extremes of the eye-size slider
  ...LASHES.filter((l) => isMeshLash(l.id)).flatMap(({ id }) => {
    const makeup = `makeup=${encodeMakeup({ ...DEFAULT_MAKEUP, lashes: id })}&hair=bald`;
    const big = `face=${encodeURIComponent(encodeFace({ ...DEFAULT_FACE, eyeSize: 1 }))}`;
    const small = `face=${encodeURIComponent(encodeFace({ ...DEFAULT_FACE, eyeSize: -1 }))}`;
    return [
      lineupShot(`lashes-${id}`, makeup, "eyetile"),
      lineupShot(`lashes-${id}-men`, `${makeup}&men=1`, "eyetile"),
      // the painted card on the man, to tell body geometry from lash geometry
      ...(id === "mh-natural"
        ? [
            lineupShot(
              "lashes-natural",
              `makeup=${encodeMakeup(DEFAULT_MAKEUP)}&hair=bald`,
              "eyetile",
            ),
            lineupShot(
              "lashes-natural-men",
              `makeup=${encodeMakeup(DEFAULT_MAKEUP)}&men=1&hair=bald`,
              "eyetile",
            ),
          ]
        : []),
      lineupShot(`lashes-${id}-big`, `${makeup}&${big}`, "eyetile"),
      lineupShot(`lashes-${id}-small`, `${makeup}&${small}`, "eyetile"),
    ];
  }),
  lineupShot("doll-lips", "", "lips"),
  // #304 re-check: jaw, lips, neck, thumbs, forearms and hips up close, one
  // doll centered per frame on the six-doll lineup (porcelain to deep skin; waves,
  // ponytail, buns, bob, braids, afro; flares, mini and fur) and the three men
  ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
    const x = (i - 2.5) * 0.95;
    return [
      lineupShot(
        `doll-closeup-face-${i + 1}`,
        `cam=${x},1.5,1&target=${x},1.45,0`,
        "lineup",
      ),
      lineupShot(
        `doll-closeup-body-${i + 1}`,
        `cam=${x},0.95,1.9&target=${x},0.95,0`,
        "lineup",
      ),
    ];
  }),
  ...[0, 1, 2].flatMap((i) => {
    const x = (i - 1) * 1.4;
    return [
      lineupShot(
        `doll-closeup-face-men-${i + 1}`,
        `cam=${x},1.5,1.2&target=${x},1.45,0`,
        "men",
      ),
      lineupShot(
        `doll-closeup-body-men-${i + 1}`,
        `cam=${x},1.0,2.2&target=${x},1.0,0`,
        "men",
      ),
    ];
  }),
  lineupShot("doll-suit-women", "outfits=blouse,shorts,jeans", "body"),
  // mix and match (wardrobe.ts): separates across old outfits, outerwear
  // over a top, legwear under a skirt; body, then in motion
  lineupShot(
    "doll-fabric-materials",
    `wears=${FABRIC_WEARS}&studio=1&cam=0,0.95,4.2&target=0,0.85,0`,
    "body",
  ),
  lineupShot(
    "doll-fabric-men",
    `wears=${FABRIC_WEARS.replace("~satin", "~silk")}&studio=1&men=1&cam=0,0.95,4.2&target=0,0.85,0`,
    "men",
  ),
  lineupShot(
    "doll-fabric-low",
    `wears=${FABRIC_WEARS}&studio=1&quality=low&cam=0,0.95,4.2&target=0,0.85,0`,
    "body",
  ),
  lineupShot(
    "doll-fabric-walk",
    `wears=${FABRIC_WEARS}&studio=1&cam=0,1.05,4.8&target=0,0.9,0`,
    "trackwalk",
  ),
  lineupShot("doll-fabric-sit", `wears=${FABRIC_WEARS}&studio=1`, "sit"),
  lineupShot("doll-fabric-dance", `wears=${FABRIC_WEARS}&studio=1`, "dance"),
  lineupShot("doll-wear-mix", `wears=${WEAR_MIX}`, "body"),
  lineupShot("doll-wear-pose", `wears=${WEAR_MIX}`, "pose"),
  lineupShot("doll-wear-sit", `wears=${WEAR_MIX}`, "sit"),
  lineupShot("doll-wear-dance", `wears=${WEAR_MIX}`, "dance"),
  lineupShot("doll-wear-men", `men=1&wears=${WEAR_MIX}`, "pose"),
  // the downloaded tops and outerwear (#235): every one, then jackets over
  // roomy tops in motion and on the masculine body
  ...TOP_WEARS.map((wears, i) =>
    lineupShot(`doll-tops-${i + 1}`, `wears=${wears}&${TORSOS}`, "body"),
  ),
  ...OUTER_WEARS.map((wears, i) =>
    lineupShot(`doll-outer-${i + 1}`, `wears=${wears}&${TORSOS}`, "body"),
  ),
  lineupShot("doll-outer-dance", `wears=${OUTER_WEARS[0] ?? ""}`, "dance"),
  lineupShot("doll-outer-sit", `wears=${OUTER_WEARS[1] ?? ""}`, "sit"),
  lineupShot("doll-outer-men", `men=1&wears=${OUTER_WEARS[2] ?? ""}`, "pose"),
  lineupShot(
    "courier-jacket",
    "wears=classic-tee~141018.cargo-pants~141018.courier-jacket~e8e2ff&studio=1&cam=0,1.15,2.5&target=0,1.1,0",
    "body",
  ),
  lineupShot(
    "courier-jacket-men",
    "men=1&wears=classic-tee~141018.cargo-pants~141018.courier-jacket~e8e2ff&studio=1&cam=0,1.23,-2.5&target=0,1.18,0",
    "men",
  ),
  lineupShot("doll-tops-men", `men=1&wears=${TOP_WEARS[1] ?? ""}`, "pose"),
  ...BOTTOM_WEARS.map((wears, i) =>
    lineupShot(`doll-bottoms-${i + 1}`, `wears=${wears}`, "body"),
  ),
  ...DRESS_WEARS.map((wears, i) =>
    lineupShot(`doll-dresses-${i + 1}`, `wears=${wears}`, "body"),
  ),
  lineupShot("doll-dresses-pose", `wears=${DRESS_WEARS[0] ?? ""}`, "pose"),
  lineupShot("doll-dresses-sit", `wears=${DRESS_WEARS[3] ?? ""}`, "sit"),
  lineupShot("doll-skirts-dance", `wears=${BOTTOM_WEARS[6] ?? ""}`, "dance"),
  // Close seated fits for the three lengthened helper skirts (#236).
  // Single held poses keep the garment large enough to see skin intersections.
  lineupShot(
    "wardrobe-maxi-feminine",
    "holds=sit-crossed&wears=tee~f0e5d6.maxi-skirt~447d9a.fur-jacket~e8e2ff&studio=1&cam=1.8,.85,.75&target=0,.65,0",
    "sit",
  ),
  lineupShot(
    "wardrobe-gown-feminine",
    "holds=sit-crossed&wears=sequin-gown~eab76f&studio=1&cam=.5,.85,2.15&target=0,.65,0",
    "sit",
  ),
  lineupShot(
    "wardrobe-sundress-feminine",
    "holds=sit-hug-knee&wears=sundress~b766d6&weight=100&studio=1&cam=.5,.85,2.2&target=0,.65,0",
    "sit",
  ),
  lineupShot(
    "wardrobe-maxi-masculine",
    "holds=sit-crossed&wears=tee~f0e5d6.maxi-skirt~447d9a.fur-jacket~e8e2ff&studio=1&cam=1.8,.85,.75&target=0,.65,0&men=1",
    "sit",
  ),
  lineupShot(
    "wardrobe-gown-masculine",
    "holds=sit-crossed&wears=sequin-gown~eab76f&studio=1&cam=.5,.85,2.15&target=0,.65,0&men=1",
    "sit",
  ),
  lineupShot(
    "wardrobe-sundress-masculine",
    "holds=sit-hug-knee&wears=sundress~b766d6&weight=100&studio=1&cam=.5,.85,2.2&target=0,.65,0&men=1",
    "sit",
  ),
  lineupShot(
    "doll-bottoms-men",
    `men=1&wears=${BOTTOM_WEARS[0] ?? ""}`,
    "pose",
  ),
  // hems, necklines and arm holes up close: the jacket, the halter top over a
  // mini skirt, white boots in jeans (body scene, one doll each), then the
  // pose lineup's middle and one side (#395)
  lineupShot(
    "doll-wear-close-jacket",
    `wears=${WEAR_MIX}&cam=-1.4,0.95,2.2&target=-1.4,0.95,0`,
    "body",
  ),
  lineupShot(
    "doll-wear-close-halter",
    `wears=${WEAR_MIX}&cam=0,1.05,2.2&target=0,1.05,0`,
    "body",
  ),
  lineupShot(
    "doll-wear-close-boots",
    `wears=${WEAR_MIX}&cam=1.4,0.7,2.2&target=1.4,0.7,0`,
    "body",
  ),
  lineupShot(
    "doll-straight-jeans-boots",
    "wears=tee~e8e2ff.straight-jeans~141018&shoes=boots,knee-high-boots,sneakers&weight=100&studio=1&cam=-0.7,0.36,2.9&target=-0.7,0.36,0",
    "body",
  ),
  lineupShot(
    "doll-straight-jeans-boots-pose",
    "men=1&wears=tee~e8e2ff.straight-jeans~141018&shoes=boots,knee-high-boots&holds=pose-legs-crossed,pose-legs-crossed&weight=100&studio=1&cam=0.35,0.44,2.6&target=0,0.44,0",
    "pose",
  ),
  lineupShot(
    "doll-wear-close-pose",
    `wears=${WEAR_MIX}&cam=0,0.95,3.4&target=0,0.95,0`,
    "pose",
  ),
  lineupShot(
    "doll-wear-close-pose-side",
    `wears=${WEAR_MIX}&cam=-3,0.95,3.4&target=-3,0.95,0`,
    "pose",
  ),
  lineupShot(
    "doll-wear-close-skirt",
    `wears=${WEAR_MIX}&cam=3,0.95,2.4&target=3,0.95,0`,
    "pose",
  ),
  lineupShot(
    "doll-wear-close-crossed",
    `wears=${WEAR_MIX}&cam=1,0.55,2.4&target=1,0.55,0`,
    "pose",
  ),
  lineupShot(
    "doll-wear-close-dance",
    `wears=${WEAR_MIX}&cam=0,0.95,5&target=0,0.95,0`,
    "dance",
  ),
  // one look on every doll, three poses at a time, to judge it in motion:
  // the pleated mini over tights, the puffer over cargos, white boots
  lineupShot(
    "doll-wear-skirt-poses",
    "wears=baby-tee~ff2f9a.pleated-mini~9b5cff.tights~141018&holds=pose-foot-up,pose-legs-crossed,pose-lean-back&cam=0,0.8,3.2&target=0,0.8,0",
    "pose",
  ),
  lineupShot(
    "doll-wear-jacket-poses",
    "wears=corset~141018.cargos~6b7a2a.puffer~e8e2ff&holds=pose-foot-up,pose-legs-crossed,pose-lean-back&cam=0,0.8,3.2&target=0,0.8,0",
    "pose",
  ),
  lineupShot(
    "doll-footwear-walk",
    `shoes=slingback-heels,gladiator-sandals,chunky-sneakers&wears=${WEAR_FEET}&cam=0,0.55,3.8&target=0,0.45,0`,
    "trackwalk",
  ),
  lineupShot(
    "doll-footwear-sit",
    "holds=sit-crossed,sit-at-table,sit-hug-knee,sit-reclined&shoes=slingback-heels,flip-flops,knee-high-boots,go-go-platforms&cam=0,0.55,4.8&target=0,0.45,0",
    "sit",
  ),
  lineupShot(
    "doll-footwear-dance",
    "shoes=running-shoes,slingback-heels,biker-boots,gladiator-sandals,flip-flops&cam=0,0.6,5.5&target=0,0.48,0",
    "dance",
  ),
  // the rub-arm emote (Molly's come-up tic) on the feminine and masculine bodies
  lineupShot(
    "doll-rub-arm",
    "moves=rub-arm&cam=0,1.1,3.2&target=0,1,0",
    "dance",
  ),
  lineupShot(
    "doll-rub-arm-men",
    "men=1&moves=rub-arm&cam=0,1.1,3.2&target=0,1,0",
    "dance",
  ),
  // the shiver emote (Molly's come-up tic) on the feminine and masculine bodies
  lineupShot("doll-shiver", "moves=shiver&cam=0,1.1,3.2&target=0,1,0", "dance"),
  lineupShot(
    "doll-shiver-men",
    "men=1&moves=shiver&cam=0,1.1,3.2&target=0,1,0",
    "dance",
  ),
  lineupShot(
    "doll-footwear-men",
    "men=1&shoes=biker-boots,monk-straps,high-top-sneakers&cam=0,0.65,3.7&target=0,0.55,0",
    "men",
  ),
  lineupShot(
    "doll-brimmed-hats",
    "wears=tee~eea8be.denim-shorts~202538.beret~81264c,tee~dde2ec.denim-shorts~253653.sun-hat~d3ac68,tee~f3ccd8.denim-shorts~202538.cowboy-hat~573880&cam=0,1.48,3.8&target=0,1.47,0",
    "body",
  ),
  // belts over shorts and scarves over a tee, every one in its own color
  lineupShot(
    "doll-belts-1",
    "wears=tee~f3ccd8.denim-shorts~202538.classic~5a3018,tee~f3ccd8.denim-shorts~202538.western~3a2416,tee~f3ccd8.denim-shorts~202538.studded~141414,tee~f3ccd8.denim-shorts~202538.o-ring~7a4a2a&cam=0,0.95,4.2&target=0,0.95,0",
    "body",
  ),
  lineupShot(
    "doll-belts-2",
    "wears=tee~f3ccd8.denim-shorts~202538.braided~9a6a3a,tee~f3ccd8.denim-shorts~202538.chain~d4af37,tee~f3ccd8.denim-shorts~202538.sash~b02a4a,tee~f3ccd8.denim-shorts~202538.skinny~e8e0d8&cam=0,0.95,4.2&target=0,0.95,0",
    "body",
  ),
  lineupShot(
    "doll-scarves",
    "wears=tee~f3ccd8.denim-shorts~202538.knit-scarf~c83a3a,tee~f3ccd8.denim-shorts~202538.infinity-scarf~3a5a8a,tee~f3ccd8.denim-shorts~202538.neckerchief~e0a020,tee~f3ccd8.denim-shorts~202538.skinny-scarf~5a2a6a,tee~f3ccd8.denim-shorts~202538.wrap-scarf~c8b8a0&cam=0,1.3,4.6&target=0,1.25,0",
    "body",
  ),
  lineupShot(
    "doll-belts-scarves-men",
    "wears=tee~f3ccd8.denim-shorts~202538.classic~5a3018,tee~f3ccd8.denim-shorts~202538.knit-scarf~c83a3a,tee~f3ccd8.denim-shorts~202538.studded~141414&cam=0,1.15,4.6&target=0,1.05,0",
    "men",
  ),
  // the carried bags (carried.py) from her right, where each hangs in the
  // closed hand, three to a shot so none hides another
  lineupShot(
    "doll-carried-1",
    "wears=tee~f3ccd8.denim-shorts~202538.clutch~c8a878,tee~f3ccd8.denim-shorts~202538.tote~2a4a7a,tee~f3ccd8.denim-shorts~202538.top-handle~141414&cam=-3.4,1.0,2.6&target=-0.3,0.8,0",
    "body",
  ),
  lineupShot(
    "doll-carried-2",
    "wears=tee~f3ccd8.denim-shorts~202538.bowl-bag~b03050,tee~f3ccd8.denim-shorts~202538.hobo~7a4a2a,tee~f3ccd8.denim-shorts~202538.box-bag~d8c090&cam=-3.4,1.0,2.6&target=-0.3,0.8,0",
    "body",
  ),
  lineupShot(
    "doll-carried-3",
    "wears=tee~f3ccd8.denim-shorts~202538.basket-bag~e0c890,tee~f3ccd8.denim-shorts~202538.briefcase~3a2416,tee~f3ccd8.denim-shorts~202538.duffel~4a5a3a&cam=-3.4,1.0,2.6&target=-0.3,0.8,0",
    "body",
  ),
  lineupShot(
    "doll-carried-men",
    "wears=tee~f3ccd8.denim-shorts~202538.briefcase~141414,tee~f3ccd8.denim-shorts~202538.duffel~2a3a5a,tee~f3ccd8.denim-shorts~202538.tote~c8b8a0&cam=-3.6,1.15,2.8&target=-0.3,0.9,0",
    "men",
  ),
  // the bags, front and back, so the straps show over each shoulder
  lineupShot(
    "doll-bags",
    "wears=tee~eea8be.denim-shorts~202538.shoulder-bag~6b2e22,tee~dde2ec.denim-shorts~253653.handbag~1c1c24,tee~f3ccd8.denim-shorts~202538.shopping-bag~c8324a&cam=0,1.1,3.6&target=0,1.0,0",
    "body",
  ),
  lineupShot(
    "doll-bags-back",
    "wears=tee~eea8be.denim-shorts~202538.shoulder-bag~6b2e22,tee~dde2ec.denim-shorts~253653.handbag~1c1c24,tee~f3ccd8.denim-shorts~202538.shopping-bag~c8324a&cam=0,1.1,-3.6&target=0,1.0,0",
    "body",
  ),
  lineupShot(
    "doll-bags-men",
    "wears=tee~eea8be.cargos~202538.shoulder-bag~6b2e22,tee~dde2ec.cargos~253653.handbag~1c1c24,tee~f3ccd8.cargos~202538.shopping-bag~c8324a&cam=0,1.15,4.6&target=0,1.05,0",
    "men",
  ),
  lineupShot(
    "doll-tights",
    "shoes=ballet-flats,mary-janes,loafers&wears=tee~eea8be.denim-shorts~202538.tights~33283b,tee~dde2ec.denim-shorts~253653.sheer-tights~33283b,tee~f3ccd8.denim-shorts~202538.fishnet-tights~33283b&cam=0,0.55,3.7&target=0,0.5,0",
    "body",
  ),
  lineupShot(
    "doll-headwear",
    "wears=tee~eea8be.denim-shorts~202538.beanie~81264c,tee~dde2ec.denim-shorts~253653.bucket-hat~405840,tee~f3ccd8.denim-shorts~202538.headscarf~573880&cam=0,1.48,3.6&target=0,1.47,0",
    "body",
  ),
  // the far twin: a three-layer look merged into one draw (mergeGarments)
  lineupShot("doll-wear-far", `wears=${WEAR_MIX}`, "far"),
  // the same three past the LOD distance: the merged, atlas-textured twins
  lineupShot("doll-wear-lo", `wears=${WEAR_MIX}&cam=0,1.1,10.5`, "body"),
  lineupShot(
    "doll-wear-lo-men",
    `men=1&wears=${WEAR_MIX}&cam=0,1.1,10.5`,
    "pose",
  ),
];

/** Names of every registered shot, for token validation. */
const registry = new Set(SHOTS.map((s) => s.name));
const isRegistered = (n: string) => registry.has(n);
/** Room folders that group venues by kind (same list as pr-shots.ts). */
const ROOM_DOMAINS = new Set([
  "shops",
  "nightlife",
  "activities",
  "water",
  "home",
  "civic",
]);

/** Folder and single-component names under src/client/rooms/, flattening the domain folders. */
function roomShotEntries(dir: string): string[] {
  const entries: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) {
      if (ROOM_DOMAINS.has(d.name)) {
        for (const sub of readdirSync(join(dir, d.name), {
          withFileTypes: true,
        })) {
          if (sub.isDirectory() || /^[A-Z].*\.tsx$/.test(sub.name))
            entries.push(sub.name);
        }
      } else {
        entries.push(d.name);
      }
    } else if (/^[A-Z].*\.tsx$/.test(d.name)) {
      entries.push(d.name);
    }
  }
  return entries;
}

// the tour also shoots every name pr-shots.ts can attach, so merged PRs find a "before"
const tourExtra = pickableShots(
  [...registry],
  roomShotEntries("src/client/rooms"),
);

if (process.argv[2] === "--list-spots") {
  // valid `spot=<id>` values, so callers can check ids before dispatching the workflow
  console.log(spotIds().join("\n"));
} else if (process.argv[2] === "--matrix") {
  // the workflow's plan: `--matrix "<tokens>" <shards>` prints
  // [{"shard":0,"shots":"<tokens>"}, ...]; a bad token fails here, before a browser starts
  const tokens = (process.argv[3] ?? "").split(/\s+/).filter(Boolean);
  const chunks = shard(
    expandShots(tokens, isRegistered, tourExtra),
    Number(process.argv[4]),
  );
  console.log(
    JSON.stringify(chunks.map((c, i) => ({ shard: i, shots: c.join(" ") }))),
  );
} else {
  const planned = expandShots(process.argv.slice(2), isRegistered, tourExtra);
  const only = planned.map((p) => p.name);
  // registry shots in SHOTS order (all of them when no tokens), then the queries
  const run: (typeof SHOTS)[number][] = [
    ...SHOTS.filter((s) => !only.length || only.includes(s.name)),
    ...planned.flatMap(({ name, query, viewport, lineup }) =>
      query === undefined
        ? []
        : [
            {
              name,
              query,
              ...(viewport ? { viewport } : {}),
              ...(lineup ? { lineup: true } : {}),
            },
          ],
    ),
  ];
  const { chromium, expect: playwrightExpect } =
    await import("@playwright/test");
  // SwiftShader can hold the main thread for tens of seconds on a full city
  // frame, past Playwright's 5 s expect and 30 s action defaults
  expect = playwrightExpect.configure({ timeout: 120_000 });
  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const failed: string[] = [];
  try {
    for (const shot of run) {
      // a fresh context per shot keeps cookies, storage and permissions isolated;
      // a phone shot needs touch on, so the stick shows and pointer:coarse matches
      const context = await browser.newContext({
        viewport: shot.viewport ?? { width: 1280, height: 800 },
        isMobile: shot.touch ?? false,
        hasTouch: shot.touch ?? false,
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(120_000);
        page.on("pageerror", (e) => console.error("page error:", e.message));
        // a fresh save would show the first-visit walkthrough in every shot
        await page.addInitScript(() => {
          const key = "daydaze-save-v1";
          const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
          const save: Record<string, unknown> =
            typeof parsed === "object" && parsed !== null
              ? Object.fromEntries(Object.entries(parsed))
              : {};
          if (!("onboarded" in save))
            localStorage.setItem(
              key,
              JSON.stringify({ ...save, onboarded: true }),
            );
        });
        const started = Date.now();
        await page.setViewportSize(
          shot.viewport ?? { width: 1280, height: 800 },
        );
        const still = shot.live ? "" : "&still=1";
        // the low tier unless the shot picks its own (quality=high)
        const tier = shot.query.includes("quality=") ? "" : "quality=low";
        // Keep city captures repeatable across calendar days: pin the weather.
        const params = new URLSearchParams(shot.query);
        // (a held storm event brings its own weather, so it is left unpinned)
        const weather =
          params.get("room") === "city" &&
          !params.has("weather") &&
          !params.has("storm")
            ? "&weather=clear"
            : "";
        // the lineup page renders its still frames on its own: no tier flag
        const url = shot.lineup
          ? `${BASE}/src/client/avatar/lineup.html?human=1&still=1&${shot.query}`
          : `${BASE}/?${tier}${still}&${shot.query}${weather}`;
        if (shot.before) await shot.before(page);
        await page.goto(url, { timeout: 300_000 });
        if (shot.act) await shot.act(page);
        const canvas = page.getByRole("img", { name: "3D room view" });
        let last = "";
        let calls: number;
        let triangles: number;
        if (shot.lineup) {
          // models load lazily; the page flags itself once every doll is drawn
          await page.waitForFunction(
            () => document.body.dataset.ready === "true",
            null,
            { timeout: 600_000 },
          );
          last = await page.evaluate(() => document.body.dataset.frames ?? "");
          const scene = sceneStats(
            await page.evaluate(() => document.body.dataset.stats ?? ""),
          );
          calls = scene.calls;
          triangles = scene.tris;
        } else {
          await expect(canvas).toHaveAttribute("data-frames", /\d+/, {
            timeout: 600_000,
          });
          if (await page.locator("canvas[data-avatar]").count()) {
            await expect(page.locator("canvas")).toHaveAttribute(
              "data-avatar",
              "ready",
              { timeout: 300_000 },
            );
          }
          // wait until the demand loop has rendered and then gone quiet for 8 s
          let quietSince = Date.now();
          while (Date.now() - quietSince < 8000) {
            await page.waitForTimeout(1000);
            const frames =
              (await page
                .locator("canvas")
                .getAttribute("data-frames")
                .catch(() => null)) ?? "";
            if (frames !== last) {
              last = frames;
              quietSince = Date.now();
            }
            if (Date.now() - started > 600_000) break;
          }
          // renderer stats for the first frames: draw calls and triangles
          calls = Number(await canvas.getAttribute("data-calls"));
          triangles = Number(await canvas.getAttribute("data-triangles"));
        }
        if (shot.name.startsWith("closet-")) {
          // Native lazy loading follows the drawer's scroll position. Give the
          // visible tiles time to load before capturing the final pose.
          await page.waitForFunction(
            () => {
              const drawer = document.querySelector(".dressing");
              if (!drawer) return true;
              const { top, bottom } = drawer.getBoundingClientRect();
              return Array.from(
                drawer.querySelectorAll<HTMLImageElement>(
                  '[data-tiles="garment"] img',
                ),
              ).every((img) => {
                const tile = img.closest("button")?.getBoundingClientRect();
                return (
                  !tile ||
                  tile.height === 0 ||
                  tile.bottom <= top ||
                  tile.top >= bottom ||
                  (img.complete && img.naturalWidth > 0)
                );
              });
            },
            null,
            { timeout: 120_000 },
          );
        }
        // a live frame loop can make the capture wait a long time on SwiftShader
        await page.screenshot({
          path: `docs/screenshots/${shot.name}.png`,
          timeout:
            shot.name.startsWith("street-food-") &&
            shot.query.includes("quality=high")
              ? 360_000
              : 180_000,
        });
        const seconds = Math.round((Date.now() - started) / 1000);
        console.log(
          `${shot.name}: ${last} frames, ${calls} draw calls, ${triangles} triangles, ${seconds} s`,
        );
        if (process.env.SHOT_STATS) {
          const stats = {
            quality: new URL(url).searchParams.get("quality") ?? "low",
            name: shot.name,
            frames: Number(last),
            calls,
            triangles,
            seconds,
          };
          appendFileSync(process.env.SHOT_STATS, `${JSON.stringify(stats)}\n`);
        }
      } catch (err) {
        failed.push(shot.name);
        const msg = err instanceof Error ? err.message : String(err);
        if (process.env.GITHUB_ACTIONS) {
          console.error(`::error::shot failed: ${shot.name}: ${msg}`);
        } else {
          console.error(`shot failed: ${shot.name}: ${msg}`);
        }
      } finally {
        await context.close().catch(() => {});
      }
    }
  } finally {
    await browser.close();
  }
  if (failed.length > 0) {
    console.error(`${failed.length} shot(s) failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}
