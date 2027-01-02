// Night looks: each belongs to a real night within sane ranges, the mall rave and
// UV night get signatures, and lasers, cannons and confetti behave.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLUB_NIGHTS, NIGHT_DECORS } from "../../events/events.ts";
import { WALK_INS } from "../../city/buildings/walkIns.ts";
import {
  activeWalkInDecorVenue,
  CANNON_PERIOD,
  cannonAge,
  clampAxis,
  confettiAt,
  DEFAULT_DECOR_AIR,
  decorBox,
  embeddedCloudBounds,
  embeddedDecorAllowed,
  laserAim,
  NIGHT_LOOKS,
  nightView,
} from "./nightLook.ts";

test("every look belongs to a real night and stays within sane ranges", () => {
  const ids = new Set<string>([
    ...CLUB_NIGHTS.map((n) => n.id),
    "halloween-night",
  ]);
  for (const [id, look] of Object.entries(NIGHT_LOOKS)) {
    assert.ok(ids.has(id), id);
    for (const k of [look.lights, look.key]) {
      assert.ok(k >= 0 && k <= 1, `${id} scale ${k}`);
    }
    assert.ok(look.tint >= 0 && look.tint <= 2, `${id} tint`);
  }
});

test("the mall rave and UV night each get a signature and a dark room", () => {
  assert.equal(NIGHT_LOOKS["mall-rave"]?.signature, "lasers");
  assert.equal(NIGHT_LOOKS["uv-night"]?.signature, "blacklight");
  for (const id of ["mall-rave", "uv-night"] as const) {
    assert.ok((NIGHT_LOOKS[id]?.lights ?? 1) <= 0.3, `${id} dims the room`);
  }
});

test("laser beams fan out evenly and sweep without ever pointing up", () => {
  const n = 6;
  const gaps: number[] = [];
  for (let i = 0; i < n; i++) {
    const [yaw] = laserAim(i, n, 0);
    const [next] = laserAim((i + 1) % n, n, 0);
    gaps.push((((next - yaw) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  }
  for (const g of gaps) assert.ok(Math.abs(g - (2 * Math.PI) / n) < 1e-9);
  for (let t = 0; t < 30; t += 0.37) {
    for (let i = 0; i < n; i++) {
      const [, tilt] = laserAim(i, n, t);
      assert.ok(tilt > 0.15 && tilt < Math.PI / 2, `tilt ${tilt}`);
    }
  }
  // the fan turns
  assert.notEqual(laserAim(0, n, 0)[0], laserAim(0, n, 1)[0]);
});

test("a cannon fires on its own beat, offset from its neighbors", () => {
  assert.equal(cannonAge(0, 0), 0);
  // the next cannon is a quarter beat into its cycle when the first fires
  assert.equal(cannonAge(1, 0), CANNON_PERIOD / 4);
  assert.equal(cannonAge(1, (CANNON_PERIOD * 3) / 4), 0);
  for (let t = 0; t < 40; t += 0.5)
    for (let k = 0; k < 4; k++) {
      const a = cannonAge(k, t);
      assert.ok(a >= 0 && a < CANNON_PERIOD, `age ${a}`);
    }
});

test("confetti shoots up, slows, flutters down and is gone by landing", () => {
  const out: [number, number, number] = [0, 0, 0];
  confettiAt(0.2, 0.5, 0.5, 9, out);
  const early = out[1];
  assert.ok(early > 0.5, "airborne right after the shot");
  confettiAt(1.2, 0.5, 0.5, 9, out);
  const peak = out[1];
  assert.ok(peak > early, "still climbing");
  confettiAt(4.5, 0.5, 0.5, 9, out);
  assert.ok(out[1] < peak, "drifting down");
  confettiAt(4.5, 0.5, 0.5, 9, out);
  assert.ok(out[1] > 0, "not underground while falling");
  // past its life it is parked out of sight, never at floor height
  confettiAt(CANNON_PERIOD, 0.5, 0.5, 9, out);
  assert.ok(out[1] < -50);
});

test("stargazing darkens a picture sky that no light can reach", () => {
  const look = NIGHT_LOOKS.stargazing;
  assert.ok(look && look.shade !== undefined && look.shade < 0.5);
  assert.ok(look.backdrop);
});

test("stargazing tilts each rooftop's camera up so the sky is in the frame", () => {
  for (const room of ["hotel-rooftop", "rooftop-bar"] as const) {
    const v = nightView("stargazing", room);
    assert.ok(v, room);
    const run = Math.hypot(v.eye[0] - v.look[0], v.eye[2] - v.look[2]);
    const pitch = (Math.atan2(v.eye[1] - v.look[1], run) * 180) / Math.PI;
    // the vertical field of view is 38 degrees: under 19 degrees down puts
    // the horizon in the frame, and the deck stays in it past 5
    assert.ok(pitch > 5 && pitch < 15, `${room} pitch ${pitch}`);
  }
  // other nights and rooms keep the room's own camera
  assert.equal(nightView("mall-rave", "galleria"), undefined);
  assert.equal(nightView("stargazing", "galleria"), undefined);
});

test("stargazing sinks the skyline below the deck so it stops covering the sky", () => {
  const k = NIGHT_LOOKS.stargazing?.skyline;
  assert.ok(k !== undefined && k > 0 && k < 0.5);
});

test("decorBox matches standalone default air and clamps walk-ins under the shell ceiling", () => {
  const floor = [
    [-4, -2],
    [4, -2],
    [4, 6],
    [-4, 6],
  ] as const;
  assert.deepEqual(decorBox(floor), {
    x0: -4,
    x1: 4,
    z0: -2,
    z1: 6,
    air: DEFAULT_DECOR_AIR,
  });
  // short walk-in shell stays 15 cm below the ceiling
  assert.equal(decorBox(floor, 2.8).air, 2.65);
  assert.equal(decorBox(floor, 3.4).air, 3.25);
  // taller walk-in shells cap at the standalone air band
  assert.equal(decorBox(floor, 5).air, DEFAULT_DECOR_AIR);
  // unusually low ceiling keeps a minimum readable air height
  assert.equal(decorBox(floor, 1.5).air, 1.8);
});

test("every walk-in venue's decor box fits beneath its shell ceiling", () => {
  for (const w of WALK_INS) {
    const box = decorBox(w.floor.walk, w.shell.height);
    assert.ok(box.x1 > box.x0 && box.z1 > box.z0, w.venue);
    assert.ok(
      box.air >= 1.8 && box.air < w.shell.height,
      `${w.venue} air ${box.air} >= shell ${w.shell.height}`,
    );
  }
});

test("embeddedDecorAllowed skips missing decor and outdoor star domes", () => {
  assert.equal(embeddedDecorAllowed(undefined), false);
  assert.equal(embeddedDecorAllowed("stars"), false);
  for (const kind of NIGHT_DECORS) {
    if (kind === "stars") continue;
    assert.equal(embeddedDecorAllowed(kind), true, kind);
  }
});

test("activeWalkInDecorVenue requires standing inside the mounted venue with allowed decor", () => {
  assert.equal(
    activeWalkInDecorVenue("karaoke", "karaoke", "spotlights"),
    "karaoke",
  );
  // outside (sidewalk or doorway)
  assert.equal(activeWalkInDecorVenue("karaoke", null, "spotlights"), null);
  // inside a different walk-in
  assert.equal(
    activeWalkInDecorVenue("karaoke", "boba-matcha", "spotlights"),
    null,
  );
  // active night without decor
  assert.equal(activeWalkInDecorVenue("karaoke", "karaoke", undefined), null);
  // outdoor star dome stays out of walk-ins
  assert.equal(activeWalkInDecorVenue("karaoke", "karaoke", "stars"), null);
});

test("embeddedCloudBounds keeps sprite dimensions and vertical band inside the walk-in box", () => {
  const boba = WALK_INS.find((w) => w.venue === "boba-matcha");
  assert.ok(boba);
  const box = decorBox(boba.floor.walk, boba.shell.height);
  // petals (baseSize 0.17 * 1.6 = 0.272, no twinkle, y: [0.1, 1])
  const petals = embeddedCloudBounds(box, 0.17 * 1.6, 0, [0.1, 1]);
  assert.ok(Math.abs(petals.size - 0.272) < 1e-9);
  const pHalf = petals.size / 2;
  assert.ok(petals.x0 >= box.x0 + pHalf - 1e-9);
  assert.ok(petals.x1 <= box.x1 - pHalf + 1e-9);
  assert.ok(petals.z0 >= box.z0 + pHalf - 1e-9);
  assert.ok(petals.z1 <= box.z1 - pHalf + 1e-9);
  assert.ok(petals.y0 >= pHalf - 1e-9);
  assert.ok(petals.y1 <= box.air - pHalf + 1e-9);

  // fireflies with twinkle (0.2 * 1.6 = 0.32, twinkle 0.7) keep peak radius inside
  const fireflies = embeddedCloudBounds(box, 0.2 * 1.6, 0.7, [0.1, 0.7]);
  const fHalf = (fireflies.size * 1.7) / 2;
  assert.ok(fireflies.x0 >= box.x0 + fHalf - 1e-9);
  assert.ok(fireflies.x1 <= box.x1 - fHalf + 1e-9);
  assert.ok(fireflies.y0 >= fHalf - 1e-9);
  assert.ok(fireflies.y1 <= box.air - fHalf + 1e-9);

  // oversized fog sprites (3.2 * 1.6 = 5.12) shrink to fit inside the 2.65m air height
  const fog = embeddedCloudBounds(box, 3.2 * 1.6, 0, [0, 0.14]);
  assert.equal(fog.size, box.air);
  assert.equal(fog.y0, box.air / 2);
  assert.equal(fog.y1, box.air / 2);
  assert.ok(fog.x0 >= box.x0 + fog.size / 2 - 1e-9);
  assert.ok(fog.x1 <= box.x1 - fog.size / 2 + 1e-9);
});

test("clampAxis constrains drifted particle coordinates to bounds", () => {
  assert.equal(clampAxis(-5, -3.5, 3.5), -3.5);
  assert.equal(clampAxis(5, -3.5, 3.5), 3.5);
  assert.equal(clampAxis(1.2, -3.5, 3.5), 1.2);
});
