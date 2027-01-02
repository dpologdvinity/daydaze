// Browser acceptance of the Lantern Loop through ordinary map travel, doors,
// walking, the clue journal and persistent hobby rewards. The read-only
// camera probe makes keyboard directions deterministic without moving the doll.
import { expect, test, type Page } from "@playwright/test";
import { recordTestMap } from "./test-map.ts";
import {
  canvasOf,
  collectErrors,
  fromMenu,
  LOW,
  roomTitle,
  SAVE,
  skipOnboarding,
} from "./client-helpers.ts";
import { WALK_INS, cityPoint } from "../src/game/city/buildings/walkIns.ts";
import { VENUE_PLACES } from "../src/game/city/places.ts";
import { ROOMS, type RoomId } from "../src/game/rooms.ts";
import { SECRET_CHAINS } from "../src/game/hobbies/secretChains.ts";
import type { Vec2 } from "../src/game/core/walk.ts";
import { NEIGHBORHOOD_NAMES } from "../src/client/city/here.ts";
import { loadSave } from "../src/game/save.ts";

recordTestMap(test);

const chain = SECRET_CHAINS.lantern;
const ledgerId = "secret:lantern";
const journal = (page: Page) =>
  page.getByLabel("Clue journal", { exact: true });
const inspect = (page: Page) =>
  journal(page).getByRole("button", { name: "Inspect clue" });

async function saved(page: Page) {
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  return loadSave(raw, "Mango");
}

/** Only the canvas telemetry is used to observe the result of actual walking. */
async function position(page: Page): Promise<Vec2> {
  return canvasOf(page).evaluate((element): Vec2 => {
    const x = Number(element.getAttribute("data-player-x"));
    const z = Number(element.getAttribute("data-player-z"));
    if (
      !element.hasAttribute("data-player-x") ||
      !element.hasAttribute("data-player-z") ||
      !Number.isFinite(x) ||
      !Number.isFinite(z)
    )
      throw new Error("Player position is not available");
    return [x, z];
  });
}

/** Camera-relative WASD, with short observed movement segments. The probe
 * reads the camera basis only; all motion is through held keyboard keys. */
async function walk(page: Page, destination: Vec2, arrivedTitle?: string) {
  const view = canvasOf(page);
  await expect(view).toHaveAttribute("data-player-x", /^-?\d/, {
    timeout: 150_000,
  });
  for (let segment = 0; segment < 45; segment++) {
    if (arrivedTitle && (await roomTitle(page).innerText()) === arrivedTitle)
      return;
    const [x, z] = await position(page);
    const dx = destination[0] - x;
    const dz = destination[1] - z;
    const distance = Math.hypot(dx, dz);
    if (distance <= 0.25) return;
    const [forwardX, forwardZ] = await page.evaluate(() => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (
        !probe ||
        typeof probe !== "object" ||
        !("get" in probe) ||
        typeof probe.get !== "function"
      )
        throw new Error("Camera probe is unavailable");
      const state: unknown = Reflect.apply(probe.get, probe, []);
      if (!state || typeof state !== "object" || !("camera" in state))
        throw new Error("Camera unavailable");
      const camera = state.camera;
      if (!camera || typeof camera !== "object" || !("matrixWorld" in camera))
        throw new Error("Camera matrix unavailable");
      const matrix = camera.matrixWorld;
      if (
        !matrix ||
        typeof matrix !== "object" ||
        !("elements" in matrix) ||
        !Array.isArray(matrix.elements)
      )
        throw new Error("Camera basis unavailable");
      const x: unknown = matrix.elements[8];
      const z: unknown = matrix.elements[10];
      if (typeof x !== "number" || typeof z !== "number")
        throw new Error("Invalid camera basis");
      return [-x, -z];
    });
    const right = -forwardZ * dx + forwardX * dz;
    const forward = forwardX * dx + forwardZ * dz;
    const keys: string[] = [];
    // The nearest of the eight normalized keyboard directions.
    if (Math.abs(right) >= Math.abs(forward) * 0.414)
      keys.push(right > 0 ? "KeyD" : "KeyA");
    if (Math.abs(forward) >= Math.abs(right) * 0.414)
      keys.push(forward > 0 ? "KeyW" : "KeyS");
    const step = Math.min(1, distance * 0.75);
    for (const key of keys) await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ x, z, destination, step, arrivedTitle }) => {
          if (
            arrivedTitle &&
            document.querySelector("h1")?.textContent === arrivedTitle
          )
            return true;
          const canvas = document.querySelector(
            "canvas[aria-label='3D room view']",
          );
          if (!canvas?.hasAttribute("data-player-x")) return false;
          const px = Number(canvas.getAttribute("data-player-x"));
          const pz = Number(canvas.getAttribute("data-player-z"));
          return (
            Math.hypot(px - x, pz - z) >= step ||
            Math.hypot(px - destination[0], pz - destination[1]) <= 0.25
          );
        },
        { x, z, destination, step, arrivedTitle },
        { timeout: 60_000 },
      );
    } finally {
      for (const key of keys) await page.keyboard.up(key);
    }
  }
  throw new Error(
    `Could not reach ${destination.join(",")} from ${(await position(page)).join(",")}`,
  );
}

async function openJournal(page: Page, keyboard = false) {
  if (await journal(page).isVisible()) return;
  const launcher = page.getByRole("button", { name: "Open clue journal" });
  if (keyboard) {
    await launcher.focus();
    await page.keyboard.press("Enter");
  } else await launcher.click();
  await expect(journal(page)).toBeVisible();
}

/** Fast travel from the public directory lands outside the actual doorway. */
async function travelToDoor(page: Page, room: RoomId) {
  const place = VENUE_PLACES.find((p) => p.room === room);
  if (!place) throw new Error(`Missing map entry for ${room}`);
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  const district = map.locator("details").filter({
    has: page
      .locator("summary")
      .filter({ hasText: NEIGHBORHOOD_NAMES[place.neighborhood] }),
  });
  if ((await district.getAttribute("open")) === null)
    await district.locator("summary").click();
  await map.getByRole("button", { name: place.label, exact: true }).click();
  await expect(map).toBeHidden();
  await expect(canvasOf(page)).toHaveAttribute("data-player-x", /^-?\d/, {
    timeout: 150_000,
  });
  await expect
    .poll(
      async () => {
        return canvasOf(page).evaluate((element, spawn) => {
          if (
            !element.hasAttribute("data-player-x") ||
            !element.hasAttribute("data-player-z")
          )
            return Infinity;
          return Math.hypot(
            Number(element.getAttribute("data-player-x")) - spawn[0],
            Number(element.getAttribute("data-player-z")) - spawn[1],
          );
        }, place.spawn.position);
      },
      { timeout: 150_000 },
    )
    .toBeLessThan(0.75);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
}

async function enter(page: Page, room: RoomId) {
  await travelToDoor(page, room);
  const walkIn = WALK_INS.find((w) => w.venue === room);
  if (walkIn) {
    const center = walkIn.aperture.center;
    const [nx, nz] = walkIn.aperture.normal;
    // Align with the narrow opening before crossing its physical threshold.
    await walk(page, [center[0] + nx, center[1] + nz]);
    await walk(page, cityPoint(walkIn.floor, ROOMS[room].spawn.position));
    await expect(canvasOf(page)).toHaveAttribute("data-walk-in", room);
    return (point: Vec2) => cityPoint(walkIn.floor, point);
  }
  const door = ROOMS.city.portals.find((portal) => portal.target === room);
  if (!door) throw new Error(`Missing physical door for ${room}`);
  await walk(page, door.position, ROOMS[room].name);
  await expect(roomTitle(page)).toHaveText(ROOMS[room].name);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  return (point: Vec2) => point;
}

/** The two standalone venues must be walked out of before opening the map. */
async function exitStandalone(page: Page, room: RoomId) {
  const portal = ROOMS[room].portals.find((p) => p.target === "city");
  if (!portal) throw new Error(`Missing return door for ${room}`);
  // The return door fires before its center. The city title is the district,
  // so derive it from the actual landing rather than hardcoding local coordinates.
  const place = VENUE_PLACES.find((p) => p.room === room);
  if (!place) throw new Error(`Missing map entry for ${room}`);
  const title = NEIGHBORHOOD_NAMES[place.neighborhood];
  await walk(page, portal.position, title);
  await expect(roomTitle(page)).toHaveText(title);
}

/** Read the live marker geometry and capture the actual clue scene for review. */
async function captureClue(page: Page, name: string, geometry: string[]) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const probe: unknown = Reflect.get(window, "__dd");
          if (!probe || typeof probe !== "object" || !("scene" in probe))
            return [];
          const scene = probe.scene;
          if (
            !scene ||
            typeof scene !== "object" ||
            !("getObjectByName" in scene) ||
            typeof scene.getObjectByName !== "function"
          )
            return [];
          const clue: unknown = Reflect.apply(scene.getObjectByName, scene, [
            "secret-clue-lantern",
          ]);
          if (
            !clue ||
            typeof clue !== "object" ||
            !("children" in clue) ||
            !Array.isArray(clue.children)
          )
            return [];
          return clue.children.flatMap((mesh: unknown) => {
            if (!mesh || typeof mesh !== "object" || !("geometry" in mesh))
              return [];
            const value = mesh.geometry;
            return value &&
              typeof value === "object" &&
              "type" in value &&
              typeof value.type === "string"
              ? [value.type]
              : [];
          });
        }),
      { timeout: 60_000 },
    )
    .toEqual(geometry);
  const canvas = canvasOf(page);
  const calls = Number(await canvas.getAttribute("data-calls"));
  const triangles = Number(await canvas.getAttribute("data-triangles"));
  expect(calls).toBeGreaterThan(0);
  expect(triangles).toBeGreaterThan(0);
  console.log(`${name} low tier: ${calls} draw calls, ${triangles} triangles`);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

test("Lantern Loop: walk all clue venues, reload and reward once", async ({
  page,
}) => {
  test.setTimeout(1_200_000);
  const errors = collectErrors(page);
  await skipOnboarding(page);
  // Fresh, offline, default age tier. Crossing New Year exercises the
  // permanent trail's availability without setting its journal or position.
  const startUrl = `${LOW}&view=full&time=12:00&date=2027-12-31`;
  await page.clock.setFixedTime(new Date("2027-12-31T12:00:00Z"));
  await page.goto(startUrl);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await expect(
    page.getByRole("button", { name: "Open clue journal" }),
  ).toHaveCount(0);

  const museum = await enter(page, "museum");
  await openJournal(page, true);
  await expect(journal(page)).toContainText("0/4");
  await expect(inspect(page)).toBeDisabled();
  await walk(page, museum(chain.stops[0].at));
  await expect(inspect(page)).toBeEnabled();
  await captureClue(page, "museum-clue", [
    "CylinderGeometry",
    "BoxGeometry",
    "BoxGeometry",
  ]);
  await inspect(page).click();
  await expect(journal(page)).toContainText("1/4");
  await expect(journal(page)).toContainText("Next: Community Garden");
  await expect(inspect(page)).toBeDisabled();
  await expect
    .poll(async () => (await saved(page)).secretChains?.steps.lantern)
    .toBe(1);

  const garden = await enter(page, "garden");
  await openJournal(page);
  await expect(inspect(page)).toBeDisabled();
  await walk(page, garden([0, 8]));
  await walk(page, garden(chain.stops[1].at));
  await expect(inspect(page)).toBeEnabled();
  await inspect(page).click();
  await expect(journal(page)).toContainText("2/4");
  await expect(journal(page)).toContainText("Next: Starboard Marina");
  await expect
    .poll(async () => (await saved(page)).secretChains?.steps.lantern)
    .toBe(2);
  await walk(page, garden([0, 10]));
  await exitStandalone(page, "garden");

  await page.reload();
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await openJournal(page);
  await expect(journal(page)).toContainText("2/4");
  await expect(inspect(page)).toBeDisabled();
  // Revisit the first marker after reload; the next stop remains Marina.
  const previous = await enter(page, "museum");
  await walk(page, previous(chain.stops[0].at));
  await openJournal(page);
  await expect(inspect(page)).toBeDisabled();
  await expect(journal(page)).toContainText("2/4");

  const marina = await enter(page, "marina");
  await openJournal(page);
  await expect(inspect(page)).toBeDisabled();
  await walk(page, marina([0, 0]));
  // Approach the ribbon from the landing side of the yacht boarding portal.
  await walk(page, marina([0, -1.8]));
  await walk(page, marina([1.05, -2.45]));
  await expect(inspect(page)).toBeEnabled();
  await inspect(page).click();
  await expect(journal(page)).toContainText("3/4");
  await expect(journal(page)).toContainText("Next: Uptown Aquarium");
  await walk(page, marina([0, -1.8]));
  await walk(page, marina([0, 1]));
  await walk(page, marina([0, 7]));
  await exitStandalone(page, "marina");

  const aquarium = await enter(page, "aquarium");
  await openJournal(page);
  await expect(inspect(page)).toBeDisabled();
  // Stay west of the pool, then cross the clear back gallery.
  await walk(page, aquarium([0, -3.5]));
  await walk(page, aquarium(chain.stops[3].at));
  await expect(inspect(page)).toBeEnabled();
  await captureClue(page, "aquarium-lantern", [
    "CylinderGeometry",
    "BoxGeometry",
    "CylinderGeometry",
    "ConeGeometry",
  ]);
  const fameBefore = (await saved(page)).progression.xp.fame;
  await inspect(page).click();
  await expect(journal(page)).toContainText("4/4");
  await expect(journal(page)).toContainText(chain.reward);
  await expect(inspect(page)).toHaveCount(0);
  await expect
    .poll(async () =>
      (await saved(page)).progression.hobbies.filter((id) => id === ledgerId),
    )
    .toEqual([ledgerId]);
  const completed = await saved(page);
  expect(completed.secretChains?.keepsakes).toEqual([chain.reward]);
  expect(completed.progression.xp.fame).toBe(fameBefore + 50);

  // A normal new-year city visit must still expose the completed journal in
  // the museum and aquarium and never pay or expose a second inspection.
  await page.clock.setFixedTime(new Date("2028-01-01T12:00:00Z"));
  await page.goto(`${LOW}&view=full&time=12:00&date=2028-01-01`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  const replay = await enter(page, "aquarium");
  await walk(page, replay([0, -3.5]));
  await walk(page, replay(chain.stops[3].at));
  await openJournal(page);
  await expect(journal(page)).toContainText(chain.reward);
  await expect(inspect(page)).toHaveCount(0);
  expect((await saved(page)).secretChains?.keepsakes).toEqual([chain.reward]);
  expect(
    (await saved(page)).progression.hobbies.filter((id) => id === ledgerId),
  ).toEqual([ledgerId]);
  expect((await saved(page)).progression.xp.fame).toBe(
    completed.progression.xp.fame,
  );
  expect(errors).toEqual([]);
});
