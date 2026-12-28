// Tests for static city solids: arch openings, elevated props skipped,
// hedge offset, clear spawns/doorways/bus stops, and unchanged CITY_AREA.blockers.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  type SolidVolume,
} from "../core/solids.ts";
import { BODY_RADIUS } from "../core/areaTypes.ts";
import { FURNITURE } from "./street/dressing.ts";
import {
  CITY_AREA,
  CITY_SPAWN,
  SQUARE_BENCHES,
  SQUARE_BENCH_HEIGHT,
} from "./layout.ts";
import { WALK_INS } from "./buildings/walkIns.ts";
import { BUS_STOPS } from "./traffic/transit.ts";
import { HOME_PARKING } from "./traffic/drive.ts";
import { groundHeightAt } from "./buildings/ground.ts";
import { CITY_SOLIDS } from "./citySolids.ts";

function hitsAny(
  solids: readonly SolidVolume[],
  x: number,
  z: number,
  r: number,
  feetY: number,
): SolidVolume[] {
  const mtv = { x: 0, z: 0, depth: 0 };
  const bandMin = feetY + KNEE_HEIGHT;
  const bandMax = feetY + BODY_HEIGHT;
  const hits: SolidVolume[] = [];
  for (const s of solids) {
    if (s.topY <= bandMin || s.baseY >= bandMax) continue;
    if (circleVsSolidMtv(x, z, r, s, mtv)) hits.push(s);
  }
  return hits;
}

test("every archway has an open walkable center and two side-pillar cylinders", () => {
  const arches = FURNITURE.filter(
    (s) => s.kind === "ivy-arch" || s.kind === "rose-arch",
  );
  assert.ok(arches.length > 0);
  for (const arch of arches) {
    const feetY = arch.y ?? groundHeightAt(arch.x, arch.z);
    const hits = hitsAny(CITY_SOLIDS, arch.x, arch.z, BODY_RADIUS, feetY);
    assert.deepEqual(
      hits.map((h) => h.id),
      [],
      `arch ${arch.kind} at (${arch.x}, ${arch.z}) center is blocked`,
    );

    const pillars = CITY_SOLIDS.filter(
      (s) =>
        s.id.includes(`-${arch.kind}-`) &&
        s.shape.kind === "cylinder" &&
        Math.hypot(s.shape.cx - arch.x, s.shape.cz - arch.z) < 2,
    );
    assert.equal(pillars.length, 2, `expected 2 pillars for ${arch.kind}`);
  }
});

test("elevated florist boxes, wisteria, hanging planters, AC units, and fire escapes emit no ground solids", () => {
  const skipKinds = [
    "wisteria",
    "hanging-planter",
    "acunit",
    "acunit-2",
    "fireescape",
    "fireescape-r",
  ];
  for (const kind of skipKinds) {
    const found = CITY_SOLIDS.filter((s) => s.id.includes(`-${kind}`));
    assert.equal(found.length, 0, `expected zero solids for ${kind}`);
  }

  // Florist elevated flower boxes at y: 1.5 (x=284..296, z=-244).
  const florist = FURNITURE.filter(
    (f) => f.kind === "flower-box" && (f.y ?? 0) >= 1.5,
  );
  assert.ok(florist.length > 0);
  for (const box of florist) {
    const found = CITY_SOLIDS.filter(
      (s) =>
        s.id.includes("-flower-box") &&
        s.shape.kind === "obb" &&
        Math.hypot(s.shape.cx - box.x, s.shape.cz - box.z) < 0.1,
    );
    assert.equal(
      found.length,
      0,
      `elevated flower-box at (${box.x}, ${box.z}, y=${box.y}) emitted a solid`,
    );
  }
});

test("hedge OBB center is offset by -0.50 * scale along local +z facing direction", () => {
  const hedgeIndex = FURNITURE.findIndex((s) => s.kind === "hedge");
  assert.ok(hedgeIndex >= 0);
  const spot = FURNITURE[hedgeIndex];
  const solid = CITY_SOLIDS.find((s) => s.id === `furn-${hedgeIndex}-hedge`);
  assert.ok(solid && solid.shape.kind === "obb");
  const expectedX = spot.x + Math.sin(spot.yaw) * -0.5 * spot.scale;
  const expectedZ = spot.z + Math.cos(spot.yaw) * -0.5 * spot.scale;
  assert.ok(Math.abs(solid.shape.cx - expectedX) < 1e-6);
  assert.ok(Math.abs(solid.shape.cz - expectedZ) < 1e-6);
});

test("city spawn, HOME_PARKING exit spots, bus stop pads, and walk-in doorways are clear of CITY_SOLIDS", () => {
  const spawnY = groundHeightAt(CITY_SPAWN.position[0], CITY_SPAWN.position[1]);
  assert.deepEqual(
    hitsAny(
      CITY_SOLIDS,
      CITY_SPAWN.position[0],
      CITY_SPAWN.position[1],
      BODY_RADIUS,
      spawnY,
    ).map((h) => h.id),
    [],
    "CITY_SPAWN is blocked",
  );

  for (const dz of [-1.8, 1.8]) {
    const ex = HOME_PARKING.at[0];
    const ez = HOME_PARKING.at[1] + dz;
    assert.deepEqual(
      hitsAny(CITY_SOLIDS, ex, ez, BODY_RADIUS, groundHeightAt(ex, ez)).map(
        (h) => h.id,
      ),
      [],
      `HOME_PARKING exit (${ex}, ${ez}) is blocked`,
    );
  }

  for (const stop of BUS_STOPS) {
    const [bx, bz] = stop.at;
    assert.deepEqual(
      hitsAny(CITY_SOLIDS, bx, bz, BODY_RADIUS, groundHeightAt(bx, bz)).map(
        (h) => h.id,
      ),
      [],
      `bus stop ${stop.name} is blocked`,
    );
  }

  for (const w of WALK_INS) {
    const [cx, cz] = w.aperture.center;
    const [nx, nz] = w.aperture.normal;
    for (const d of [-1, 0, 1, 2]) {
      const px = cx + nx * d;
      const pz = cz + nz * d;
      assert.deepEqual(
        hitsAny(CITY_SOLIDS, px, pz, BODY_RADIUS, groundHeightAt(px, pz)).map(
          (h) => h.id,
        ),
        [],
        `walk-in ${w.venue} doorway at d=${d} (${px}, ${pz}) is blocked`,
      );
    }
  }
});

test("CITY_AREA.blockers is included intact and unchanged", () => {
  const polySolids = CITY_SOLIDS.filter((s) => s.shape.kind === "poly");
  assert.equal(polySolids.length, CITY_AREA.blockers.length);
  for (let i = 0; i < CITY_AREA.blockers.length; i++) {
    const solid = polySolids[i];
    assert.equal(solid.shape.kind, "poly");
    assert.equal(solid.shape.points, CITY_AREA.blockers[i]);
    assert.equal(solid.topY, Infinity);
  }
});

test("the plaza benches have solid seats and backs at their rendered heights", () => {
  for (const [
    i,
    {
      at: [x, z],
      yaw,
    },
  ] of SQUARE_BENCHES.entries()) {
    const floor = groundHeightAt(x, z);
    const plank = CITY_SOLIDS.find((s) => s.id === `square-bench-plank-${i}`);
    const back = CITY_SOLIDS.find((s) => s.id === `square-bench-back-${i}`);
    assert.ok(plank && back);
    assert.equal(plank.baseY, floor);
    assert.equal(plank.topY, floor + SQUARE_BENCH_HEIGHT);
    assert.equal(back.baseY, plank.topY);
    assert.equal(back.topY, floor + 0.92);
    assert.ok(
      circleVsSolidMtv(x, z, BODY_RADIUS, plank, { x: 0, z: 0, depth: 0 }),
    );
    const backX = x - Math.sin(yaw) * 0.22;
    const backZ = z - Math.cos(yaw) * 0.22;
    assert.ok(
      circleVsSolidMtv(backX, backZ, BODY_RADIUS, back, {
        x: 0,
        z: 0,
        depth: 0,
      }),
    );
  }
});
