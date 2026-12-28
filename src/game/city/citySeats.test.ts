// Tests for generated city bench, boardwalk bench, picnic-table, and chaise
// seats, plus city solid approach filtering and seat-slot uniqueness.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY_RADIUS, type WalkArea } from "../core/areaTypes.ts";
import { CITY_AREA } from "./layout.ts";
import { CITY_SOLIDS } from "./citySolids.ts";
import { FURNITURE } from "./street/dressing.ts";
import {
  CITY_ALL_SEATS,
  CITY_FURNITURE_SEATS,
  seatBackingSolidOf,
  withCityOpenApproach,
} from "./citySeats.ts";
import { groundHeightAt } from "./buildings/ground.ts";
import { seatsIn, type Seat } from "../seats.ts";
import { seatSolidsOf } from "../seatSolids.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  type SolidVolume,
} from "../core/solids.ts";
import { createWalker, SIM_STEP } from "../walker.ts";
import { stepWalker3D } from "../walker3d.ts";
import { SQUARE_BENCHES } from "./layout.ts";
import { WALK_IN_SEATS } from "./buildings/walkInSeats.ts";

test("every city bench and boardbench yields >= 2 distinct seat slots facing outward along yaw", () => {
  const benches = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) =>
      (spot.kind === "bench" || spot.kind === "boardbench") &&
      (spot.y ?? 0) < 1.5,
  );
  assert.ok(benches.length > 0);
  for (const { spot, index } of benches) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.ok(
      slots.length >= 2,
      `${spot.kind} #${index} yielded ${slots.length} seat slots`,
    );
    const fx = Math.sin(spot.yaw);
    const fz = Math.cos(spot.yaw);
    for (const slot of slots) {
      assert.equal(slot.room, "city");
      assert.ok(slot.height > 0.3 && slot.height < 1.0);
      assert.ok(
        Math.abs(Math.sin(slot.yaw) - fx) < 1e-6 &&
          Math.abs(Math.cos(slot.yaw) - fz) < 1e-6,
        `${slot.id} yaw does not match rendered bench yaw`,
      );
      const ax = slot.approach[0] - slot.at[0];
      const az = slot.approach[1] - slot.at[1];
      assert.ok(
        ax * fx + az * fz > 0.4,
        `${slot.id} approach is not in front of bench`,
      );
    }
    const dist = Math.hypot(
      slots[0].at[0] - slots[1].at[0],
      slots[0].at[1] - slots[1].at[1],
    );
    assert.ok(dist >= 0.8, `${spot.kind} #${index} slots too close: ${dist}`);
  }
});

test("every picnic-table yields 2 opposing bench sides facing inward toward table center", () => {
  const tables = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) => spot.kind === "picnic-table" && (spot.y ?? 0) < 1.5,
  );
  assert.ok(tables.length > 0);
  for (const { spot, index } of tables) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.equal(slots.length, 4, `picnic-table #${index} should have 4 seats`);
    for (const slot of slots) {
      const toCenterX = spot.x - slot.at[0];
      const toCenterZ = spot.z - slot.at[1];
      const dot =
        toCenterX * Math.sin(slot.yaw) + toCenterZ * Math.cos(slot.yaw);
      assert.ok(dot > 0.5, `${slot.id} should face toward table center`);
    }
  }
});

test("every chaise seat has lie: true", () => {
  const chaises = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) => spot.kind === "chaise" && (spot.y ?? 0) < 1.5,
  );
  assert.ok(chaises.length > 0);
  for (const { index } of chaises) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.equal(slots.length, 1, `chaise #${index} should yield 1 seat`);
    assert.equal(slots[0].lie, true, `${slots[0].id} must have lie: true`);
  }
});

test("CITY_ALL_SEATS ids are unique across square, park, furniture, and walk-in seats", () => {
  const squareSeats = seatsIn("city").filter((s) =>
    s.id.startsWith("square-bench-"),
  );
  assert.equal(squareSeats.length, SQUARE_BENCHES.length * 2 - 2);
  const allIds = CITY_ALL_SEATS.map((s) => s.id);
  assert.equal(new Set(allIds).size, allIds.length);
  for (const s of WALK_IN_SEATS) {
    assert.ok(allIds.includes(s.id), `missing walk-in seat ${s.id}`);
  }
});

test("seatSolidsOf with groundHeightAt sets city baseY and topY = baseY + height", () => {
  const sample = CITY_FURNITURE_SEATS.find(
    (s) => groundHeightAt(s.at[0], s.at[1]) > 0,
  );
  assert.ok(sample, "expected at least one city seat on raised ground");
  const [solid] = seatSolidsOf([sample], groundHeightAt);
  assert.ok(solid);
  const expectedBase = groundHeightAt(sample.at[0], sample.at[1]);
  assert.equal(solid.role, "seat");
  assert.equal(solid.climbable, true);
  assert.equal(solid.seatId, sample.id);
  assert.ok(Math.abs(solid.baseY - expectedBase) < 1e-6);
  assert.ok(Math.abs(solid.topY - (expectedBase + sample.height)) < 1e-6);
});

test("every picnic-table seat approach is outside the solid stop distance", () => {
  const tables = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) => spot.kind === "picnic-table" && (spot.y ?? 0) < 1.5,
  );
  assert.ok(tables.length > 0);
  const tableHalfZ = 0.887;
  const minStopDist = tableHalfZ + BODY_RADIUS;
  for (const { spot, index } of tables) {
    const fx = Math.sin(spot.yaw);
    const fz = Math.cos(spot.yaw);
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    for (const slot of slots) {
      const distZ = Math.abs(
        (slot.approach[0] - spot.x) * fx + (slot.approach[1] - spot.z) * fz,
      );
      assert.ok(
        distZ >= minStopDist * spot.scale,
        `${slot.id} approach distZ ${distZ.toFixed(3)} < stop dist ${minStopDist.toFixed(3)}`,
      );
    }
  }
});

test("bench backing solid preserves back/side collision while front approach auto-sits", () => {
  const benchIndex = FURNITURE.findIndex(
    (s) => s.kind === "bench" && s.yaw === 0 && (s.y ?? 0) < 1.5,
  );
  assert.ok(benchIndex >= 0);
  const bench = FURNITURE[benchIndex];
  const rawSolid = CITY_SOLIDS.find((s) => s.id === `furn-${benchIndex}-bench`);
  assert.ok(rawSolid && rawSolid.role === "seat");
  const backing = seatBackingSolidOf(rawSolid);
  assert.equal(backing.role, "solid");
  assert.equal(backing.topY, rawSolid.topY);
  const slots = CITY_FURNITURE_SEATS.filter((s) =>
    s.id.startsWith(`furn-seat-${benchIndex}-`),
  );
  const statics: SolidVolume[] = [
    backing,
    ...seatSolidsOf(slots, groundHeightAt),
  ];
  const openArea: WalkArea = {
    surfaces: [
      [
        [bench.x - 10, bench.z - 10],
        [bench.x + 10, bench.z - 10],
        [bench.x + 10, bench.z + 10],
        [bench.x - 10, bench.z + 10],
      ],
    ],
    blockers: [],
    portals: [],
  };
  const baseY = groundHeightAt(bench.x, bench.z);

  // Front slot approach auto-sits before hitting the backrest.
  const front = createWalker({
    position: [bench.x - 0.5, bench.z + 1.4],
    yaw: Math.PI,
  });
  front.y = baseY;
  let satId: string | null = null;
  for (let i = 0; i < 40 && !satId; i++) {
    satId = stepWalker3D(front, openArea, [0, -1], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    }).autoSit;
  }
  assert.equal(satId, `furn-seat-${benchIndex}-0`);

  // Front dead-center approach (across the gap between slots) also auto-sits.
  const center = createWalker({
    position: [bench.x, bench.z + 1.4],
    yaw: Math.PI,
  });
  center.y = baseY;
  let centerSatId: string | null = null;
  for (let i = 0; i < 40 && !centerSatId; i++) {
    centerSatId = stepWalker3D(center, openArea, [0, -1], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    }).autoSit;
  }
  assert.ok(centerSatId?.startsWith(`furn-seat-${benchIndex}-`));

  // Back approach is blocked by the backrest without passing through or sitting.
  const back = createWalker({
    position: [bench.x, bench.z - 1.4],
    yaw: 0,
  });
  back.y = baseY;
  for (let i = 0; i < 50; i++) {
    const r = stepWalker3D(back, openArea, [0, 1], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    });
    assert.equal(r.autoSit, null);
  }
  assert.ok(
    back.pos[1] < bench.z - 0.3,
    `walked through bench backrest: z=${back.pos[1]} vs bench.z=${bench.z}`,
  );

  // Side approach is blocked at the bench end without passing through or sitting.
  const side = createWalker({
    position: [bench.x + 1.8, bench.z],
    yaw: -Math.PI / 2,
  });
  side.y = baseY;
  for (let i = 0; i < 50; i++) {
    const r = stepWalker3D(side, openArea, [-1, 0], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    });
    assert.equal(r.autoSit, null);
  }
  assert.ok(
    side.pos[0] > bench.x + 0.9,
    `walked through bench side: x=${side.pos[0]} vs bench.x=${bench.x}`,
  );
});

test("chaise backing solid blocks back and side approaches while front auto-sits", () => {
  const chaiseIndex = FURNITURE.findIndex(
    (s) => s.kind === "chaise" && (s.y ?? 0) < 1.5,
  );
  assert.ok(chaiseIndex >= 0);
  const chaise = FURNITURE[chaiseIndex];
  const rawSolid = CITY_SOLIDS.find(
    (s) => s.id === `furn-${chaiseIndex}-chaise`,
  );
  assert.ok(rawSolid && rawSolid.role === "seat");
  const backing = seatBackingSolidOf(rawSolid);
  assert.equal(backing.role, "solid");
  assert.equal(backing.topY, rawSolid.topY);
  const slot = CITY_FURNITURE_SEATS.find(
    (s) => s.id === `furn-seat-${chaiseIndex}-0`,
  );
  assert.ok(slot);
  const fx = Math.sin(chaise.yaw);
  const fz = Math.cos(chaise.yaw);
  const rx = Math.cos(chaise.yaw);
  const rz = -Math.sin(chaise.yaw);
  const statics: SolidVolume[] = [
    backing,
    ...seatSolidsOf([slot], groundHeightAt),
  ];
  const openArea: WalkArea = {
    surfaces: [
      [
        [chaise.x - 10, chaise.z - 10],
        [chaise.x + 10, chaise.z - 10],
        [chaise.x + 10, chaise.z + 10],
        [chaise.x - 10, chaise.z + 10],
      ],
    ],
    blockers: [],
    portals: [],
  };
  const baseY = groundHeightAt(chaise.x, chaise.z);

  const front = createWalker({
    position: [chaise.x + fx * 1.4, chaise.z + fz * 1.4],
    yaw: chaise.yaw + Math.PI,
  });
  front.y = baseY;
  let satId: string | null = null;
  for (let i = 0; i < 40 && !satId; i++) {
    satId = stepWalker3D(front, openArea, [-fx, -fz], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    }).autoSit;
  }
  assert.equal(satId, slot.id);

  const back = createWalker({
    position: [chaise.x - fx * 1.4, chaise.z - fz * 1.4],
    yaw: chaise.yaw,
  });
  back.y = baseY;
  for (let i = 0; i < 50; i++) {
    const r = stepWalker3D(back, openArea, [fx, fz], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    });
    assert.equal(r.autoSit, null);
  }
  const backDist =
    (back.pos[0] - chaise.x) * -fx + (back.pos[1] - chaise.z) * -fz;
  assert.ok(backDist > 0.45, `walked through chaise back: dist=${backDist}`);

  const side = createWalker({
    position: [chaise.x + rx * 1.8, chaise.z + rz * 1.8],
    yaw: chaise.yaw - Math.PI / 2,
  });
  side.y = baseY;
  for (let i = 0; i < 50; i++) {
    const r = stepWalker3D(side, openArea, [-rx, -rz], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    });
    assert.equal(r.autoSit, null);
  }
  const sideDist =
    (side.pos[0] - chaise.x) * rx + (side.pos[1] - chaise.z) * rz;
  assert.ok(sideDist > 0.95, `walked through chaise side: dist=${sideDist}`);
});

test("withCityOpenApproach shifts an obstructed approach to an unblocked point", () => {
  const obstacle = CITY_SOLIDS.find(
    (s) =>
      s.role === "solid" &&
      s.shape.kind === "cylinder" &&
      s.topY > groundHeightAt(s.shape.cx, s.shape.cz) + BODY_HEIGHT,
  );
  assert.ok(obstacle && obstacle.shape.kind === "cylinder");
  const ox = obstacle.shape.cx;
  const oz = obstacle.shape.cz;
  const obstructedSeat: Seat = {
    id: "test-obstructed",
    room: "city",
    at: [ox, oz - 0.5],
    height: 0.46,
    yaw: 0,
    approach: [ox, oz],
  };
  const [adjusted] = withCityOpenApproach([obstructedSeat]);
  assert.ok(
    Math.hypot(
      adjusted.approach[0] - obstructedSeat.approach[0],
      adjusted.approach[1] - obstructedSeat.approach[1],
    ) > 0.1,
    "expected obstructed approach to shift away from obstacle",
  );
  const fy = groundHeightAt(adjusted.approach[0], adjusted.approach[1]);
  const mtv = { x: 0, z: 0, depth: 0 };
  const hitsObstacle =
    obstacle.topY > fy + KNEE_HEIGHT &&
    obstacle.baseY < fy + BODY_HEIGHT &&
    circleVsSolidMtv(
      adjusted.approach[0],
      adjusted.approach[1],
      BODY_RADIUS,
      obstacle,
      mtv,
    );
  assert.equal(hitsObstacle, false);
  assert.ok(CITY_AREA.surfaces.length > 0);
});

test("picnic-table outside approach auto-sits before hitting table solid", () => {
  const tableIndex = FURNITURE.findIndex(
    (s) => s.kind === "picnic-table" && (s.y ?? 0) < 1.5,
  );
  assert.ok(tableIndex >= 0);
  const table = FURNITURE[tableIndex];
  const tableSolid = CITY_SOLIDS.find(
    (s) => s.id === `furn-${tableIndex}-picnic-table`,
  );
  assert.ok(tableSolid);
  const slots = CITY_FURNITURE_SEATS.filter((s) =>
    s.id.startsWith(`furn-seat-${tableIndex}-`),
  );
  assert.equal(slots.length, 4);
  const slot = slots[0];
  const dx = slot.approach[0] - slot.at[0];
  const dz = slot.approach[1] - slot.at[1];
  const len = Math.hypot(dx, dz);
  const ox = dx / len;
  const oz = dz / len;
  const baseY = groundHeightAt(slot.at[0], slot.at[1]);
  const statics: SolidVolume[] = [
    tableSolid,
    ...seatSolidsOf(slots, groundHeightAt),
  ];
  const openArea: WalkArea = {
    surfaces: [
      [
        [table.x - 10, table.z - 10],
        [table.x + 10, table.z - 10],
        [table.x + 10, table.z + 10],
        [table.x - 10, table.z + 10],
      ],
    ],
    blockers: [],
    portals: [],
  };
  const walker = createWalker({
    position: [slot.approach[0] + ox * 0.4, slot.approach[1] + oz * 0.4],
    yaw: Math.atan2(-ox, -oz),
  });
  walker.y = baseY;
  let satId: string | null = null;
  for (let i = 0; i < 40 && !satId; i++) {
    satId = stepWalker3D(walker, openArea, [-ox, -oz], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => baseY,
    }).autoSit;
  }
  assert.equal(satId, slot.id);
});

test("seatBackingSolidOf converts non-OBB or seat solids without a facing without moving shape", () => {
  const cylSeat: SolidVolume = {
    id: "stool-1",
    shape: { kind: "cylinder", cx: 2, cz: 3, r: 0.25 },
    baseY: 0,
    topY: 0.75,
    role: "seat",
    climbable: true,
    seatId: "stool-seat-1",
    seatFacing: [0, 1],
  };
  const backed = seatBackingSolidOf(cylSeat);
  assert.equal(backed.id, "stool-1");
  assert.equal(backed.role, "solid");
  assert.deepEqual(backed.shape, cylSeat.shape);
  assert.equal(backed.seatId, undefined);
});
