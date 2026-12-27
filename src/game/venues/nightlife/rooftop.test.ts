// Rooftop lounge armchairs stand on the deck, block it alone, and can be walked
// up to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pointInPolygon, type Vec2 } from "../../world/walk.ts";
import { BLOCKERS, FLOOR, LOUNGE_CHAIRS, STOOL_XS } from "./rooftop.ts";

test("each lounge armchair stands on the deck, blocks it alone, and can be walked up to from behind", () => {
  for (const { at, yaw } of LOUNGE_CHAIRS) {
    assert.ok(pointInPolygon(FLOOR, at));
    // only its own blocker covers its center
    assert.equal(
      BLOCKERS.filter((b) => pointInPolygon(b, at)).length,
      1,
      `${at}`,
    );
    // they face the fire, so the way in is from behind: a body's width there is walkable
    const back: Vec2 = [
      at[0] - Math.sin(yaw) * 1.1,
      at[1] - Math.cos(yaw) * 1.1,
    ];
    assert.ok(pointInPolygon(FLOOR, back), "behind is on the deck");
    assert.ok(
      !BLOCKERS.some((b) => pointInPolygon(b, back)),
      "behind is clear",
    );
  }
  // clear of the bar stools
  assert.ok(STOOL_XS.every((x) => x > -4.5));
});

// The Meshy feather bar and star pergola: their footprints are blockers, and
// every walk on the deck (lift to the stools, sofa, bar front, DJ, tables and
// the picnic table under the pergola) stays open for a body-width walker.
import { areaOf, isBlocked } from "../../world/area.ts";
import { reachableFrom } from "../../world/reachFill.ts";
import {
  DJ_BOOTH,
  FEATHER_FOOTPRINT,
  FEATHER_BAR,
  HIGH_TABLES,
  LIFT,
  PERGOLA_COLUMN_AT,
  PICNIC_AT,
  SOFA,
} from "./rooftop.ts";
import { ROOMS } from "../../core/rooms.ts";

const area = areaOf(ROOMS["rooftop-bar"]);

test("the feather bar and each pergola column block the player at their centers", () => {
  assert.ok(isBlocked(area, FEATHER_BAR.at));
  for (const at of PERGOLA_COLUMN_AT) assert.ok(isBlocked(area, at), `${at}`);
});

test("the feather bar's footprint stays clear of the DJ booth and the wooden bar", () => {
  for (const [x, z] of FEATHER_FOOTPRINT) {
    const inBooth =
      x > DJ_BOOTH.x0 && x < DJ_BOOTH.x1 && z > DJ_BOOTH.z0 && z < DJ_BOOTH.z1;
    assert.ok(!inBooth, `${x},${z} is inside the DJ booth`);
    assert.ok(x > 1.9, `${x},${z} reaches the wooden bar's pergola post`);
  }
});

test("the picnic table sits clear of every pergola column", () => {
  for (const [x, z] of PERGOLA_COLUMN_AT)
    assert.ok(
      Math.abs(x - PICNIC_AT[0]) > 0.9 + 0.15 ||
        Math.abs(z - PICNIC_AT[1]) > 0.8 + 0.15,
      `${x},${z}`,
    );
});

test("from the lift a walker reaches the bar front, stools, sofa, DJ, tables, picnic table and the lift back", () => {
  const canReach = reachableFrom(area, LIFT.spawn);
  const targets: Vec2[] = [
    // the lift door itself is inside the kiosk: stand within its portal radius
    [LIFT.door[0], LIFT.door[1] - 0.6],
    [FEATHER_BAR.at[0], -3.6],
    ...STOOL_XS.map((x): Vec2 => [x, -3.3]),
    // the sofa's cushions sit inside its blocker: stand a body's width in front
    ...SOFA.cushions.map(([x, z]): Vec2 => [x + 1, z]),
    [DJ_BOOTH.x0 - 0.7, -3.3],
    ...HIGH_TABLES.map(([x, z]): Vec2 => [x, z - 0.8]),
    [PICNIC_AT[0] - 1.9, PICNIC_AT[1]],
    [PICNIC_AT[0] + 1.9, PICNIC_AT[1]],
    [PICNIC_AT[0], PICNIC_AT[1] + 1.2],
  ];
  for (const at of targets) assert.ok(canReach(at), `${at}`);
});
