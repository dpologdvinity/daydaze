// Street vegetation: the families are data tables with variants, every plant
// stands on the pavement it was made for, and none blocks a door, a crossing
// or the walking lane down the sidewalk.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS, GALLERY_Z, PROPS } from "../layout.ts";
import { FURNITURE, nearCross } from "./dressing.ts";
import { CLUTTER } from "../buildings/clutter.ts";
import { FURNITURE_KINDS, FURNITURE_RANGE } from "./furniture.ts";
import { GROWTH_MODELS } from "../park/park.ts";
import {
  BASE_BAND,
  BASE_FAMILIES,
  CURB_BAND,
  CURB_FAMILIES,
  DOOR_FAMILIES,
  PLANTINGS,
  SOLID_KINDS,
  STREET_FURNITURE,
  STREET_GROWTH,
  WINDOW_FAMILIES,
} from "./vegetation.ts";

const SIDEWALK_TOP = 0.14;
const families = [
  ...BASE_FAMILIES,
  ...CURB_FAMILIES,
  ...DOOR_FAMILIES,
  ...WINDOW_FAMILIES,
];

test("each placement is a data table of about eight variants", () => {
  assert.ok(BASE_FAMILIES.length >= 8);
  assert.ok(CURB_FAMILIES.length >= 8);
  assert.ok(DOOR_FAMILIES.length >= 6);
  assert.ok(WINDOW_FAMILIES.length >= 8);
  assert.equal(
    new Set(families.map((f) => f.name)).size,
    families.length,
    "family names are unique",
  );
  for (const f of families) assert.ok(f.weight > 0 && f.pieces.length > 0);
});

test("wall-creeper uses real climbing ivy instead of the fern stand-in", () => {
  const creeper = BASE_FAMILIES.find((f) => f.name === "wall-creeper");
  assert.ok(creeper);
  assert.ok(
    creeper.pieces.some((p) => p.kind.startsWith("ivy")),
    "wall-creeper must place real ivy",
  );
  for (const p of creeper.pieces)
    assert.ok(
      p.kind !== "fern" && p.kind !== "flowers3" && p.kind !== "wispy",
      `wall-creeper still uses stand-in ${p.kind}`,
    );
});

test("window boxes are placed above sidewalk height on facade windows", () => {
  const elevated = STREET_FURNITURE.filter((f) => (f.y ?? SIDEWALK_TOP) > 0.5);
  assert.ok(elevated.length > 100, `only ${elevated.length} elevated items`);
  assert.ok(
    elevated.some((f) => f.kind === "flower-box"),
    "no elevated flower-box placements",
  );
});

test("every family is used somewhere in the city", () => {
  const used = new Set(PLANTINGS.map((p) => p.family));
  for (const f of families) assert.ok(used.has(f.name), `${f.name} unused`);
});

test("every plant is a furniture kind with a draw range or a growth kind", () => {
  assert.ok(STREET_FURNITURE.length > 100);
  assert.ok(STREET_GROWTH.length > 300);
  for (const f of STREET_FURNITURE) {
    assert.ok(FURNITURE_KINDS.includes(f.kind), `${f.kind} is not a kind`);
    assert.ok(FURNITURE_RANGE[f.kind], `${f.kind} has no range`);
  }
  for (const g of STREET_GROWTH) assert.ok(g.kind in GROWTH_MODELS, g.kind);
});

test("the furniture and the growth are the plantings, split by kind", () => {
  assert.equal(
    STREET_FURNITURE.length + STREET_GROWTH.length,
    PLANTINGS.length,
  );
});

test("no plant blocks a door: the way from each door to the street stays open", () => {
  for (const b of BUILDINGS) {
    if (!b.door) continue;
    const [dx, dz] = b.door.position;
    for (const p of PLANTINGS)
      if ((p.y ?? SIDEWALK_TOP) < 2.8)
        assert.ok(
          Math.abs(p.x - dx) >= 1.4 || Math.abs(p.z - dz) > 4,
          `${p.family} ${p.kind} at ${p.x},${p.z} is in front of ${b.id}'s door`,
        );
  }
});

test("no plant stands on a crossing", () => {
  for (const p of PLANTINGS)
    if ((p.y ?? SIDEWALK_TOP) <= 0.5)
      assert.ok(!nearCross(p.x, 7), `${p.kind} at ${p.x} is on a crossing`);
});

/** A wall-mounted plant on a recessed facade may sit this far inside the footprint's edge. */
const WALL_INSET = 0.05;

/** Whether a point is outside a building footprint (give or take WALL_INSET), within `reach` of its edges. */
function nearWall(x: number, z: number, reach: number): boolean {
  return BUILDINGS.some((b) => {
    const xs = b.footprint.map(([fx]) => fx);
    const zs = b.footprint.map(([, fz]) => fz);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const nearNS =
      x >= x0 &&
      x <= x1 &&
      ((z < z0 + WALL_INSET && z0 - z <= reach) ||
        (z > z1 - WALL_INSET && z - z1 <= reach));
    const nearEW =
      z >= z0 &&
      z <= z1 &&
      ((x < x0 + WALL_INSET && x0 - x <= reach) ||
        (x > x1 - WALL_INSET && x - x1 <= reach));
    return nearNS || nearEW;
  });
}

test("nearWall counts the pavement beside a wall, not the building's inside", () => {
  const pulse = BUILDINGS.find((b) => b.id === "pulse");
  assert.ok(pulse);
  const [cx, cz] = pulse.door?.position ?? [0, 0];
  // the door stands 1.5 m off the wall (z 14), the middle of the building is inside it
  assert.equal(nearWall(cx, 13.5, BASE_BAND), true);
  assert.equal(nearWall(cx, 27, BASE_BAND), false);
  assert.equal(nearWall(cx, cz, 0.5), false);
});

test("solid plants hug a wall or the curb, so the sidewalk's middle stays a lane", () => {
  const solid = PLANTINGS.filter((p) => SOLID_KINDS.has(p.kind));
  assert.ok(solid.length > 100);
  for (const p of solid) {
    // Window ivy can hang below 0.5 m and slightly inside a recessed facade.
    // It still belongs at its wall, rather than in the ground planting lane.
    if ((p.y ?? SIDEWALK_TOP) > 0.5 || p.family.startsWith("window-")) {
      assert.ok(
        nearWall(p.x, p.z, BASE_BAND) ||
          BUILDINGS.some((b) => {
            const xs = b.footprint.map(([fx]) => fx);
            const zs = b.footprint.map(([, fz]) => fz);
            const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
            const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
            return (
              p.x >= x0 &&
              p.x <= x1 &&
              p.z >= z0 &&
              p.z <= z1 &&
              Math.min(p.x - x0, x1 - p.x, p.z - z0, z1 - p.z) <= 1.0
            );
          }),
        `${p.family} ${p.kind} at ${p.x},${p.z} is away from any building wall`,
      );
      continue;
    }
    const fromCurb = Math.min(
      ...[0, GALLERY_Z].map((c) => Math.abs(Math.abs(p.z - c) - (c ? 6 : 7))),
    );
    assert.ok(
      nearWall(p.x, p.z, BASE_BAND) || fromCurb <= CURB_BAND,
      `${p.family} ${p.kind} at ${p.x},${p.z} stands mid-sidewalk`,
    );
  }
});

test("every window plant or herb has a flower-box beside it (no floating orphans)", () => {
  const boxes = PLANTINGS.filter(
    (p) => p.kind === "flower-box" && (p.y ?? SIDEWALK_TOP) > 0.5,
  );
  const windowDependents = PLANTINGS.filter(
    (p) => p.family.startsWith("window-") && p.kind !== "flower-box",
  );
  assert.ok(windowDependents.length > 50);
  for (const p of windowDependents) {
    const py = p.y ?? SIDEWALK_TOP;
    assert.ok(
      boxes.some(
        (b) =>
          b.family === p.family &&
          Math.hypot(b.x - p.x, b.z - p.z) < 2.2 &&
          Math.abs((b.y ?? SIDEWALK_TOP) - py) < 1.6,
      ),
      `orphaned ${p.family} ${p.kind} at ${p.x.toFixed(2)},${py.toFixed(2)},${p.z.toFixed(2)}`,
    );
  }
});

test("trailing window ivy never clamps onto the sidewalk and poke up through its box", () => {
  const trailing = PLANTINGS.filter(
    (p) => p.family === "window-trailing-ivy" && p.kind === "ivy-3",
  );
  assert.ok(trailing.length > 10);
  for (const p of trailing) {
    assert.ok(
      (p.y ?? SIDEWALK_TOP) > SIDEWALK_TOP + 0.05,
      `trailing ivy clamped to sidewalk at ${p.x},${p.z}`,
    );
  }
});

test("solid plants of different families never stand on each other", () => {
  const solid = PLANTINGS.filter((p) => SOLID_KINDS.has(p.kind));
  for (const [i, a] of solid.entries())
    for (const b of solid.slice(i + 1))
      if (
        a.family !== b.family &&
        Math.abs((a.y ?? SIDEWALK_TOP) - (b.y ?? SIDEWALK_TOP)) < 1.0
      )
        assert.ok(
          Math.hypot(a.x - b.x, a.z - b.z) >= 1.4,
          `${a.family} and ${b.family} overlap at ${a.x},${a.z}`,
        );
});

test("plants keep clear of the furniture, clutter and trees already there", () => {
  const others = [
    ...FURNITURE.map((f) => [f.x, f.z, f.y ?? SIDEWALK_TOP] as const),
    ...CLUTTER.map((f) => [f.x, f.z, f.y ?? SIDEWALK_TOP] as const),
    ...PROPS.filter((p) => p.kind !== "palm").map(
      (p) => [p.position[0], p.position[1], SIDEWALK_TOP] as const,
    ),
  ];
  for (const p of PLANTINGS) {
    const py = p.y ?? SIDEWALK_TOP;
    const reach = SOLID_KINDS.has(p.kind) ? 0.9 : 0.35;
    for (const [ox, oz, oy] of others)
      if (Math.abs(oy - py) < 1.0)
        assert.ok(
          Math.hypot(ox - p.x, oz - p.z) >= reach,
          `${p.family} ${p.kind} at ${p.x},${p.z} overlaps something at ${ox},${oz}`,
        );
  }
});

test("a draw range of any one kind holds fewer pieces than an instance buffer", () => {
  for (const kind of new Set(STREET_FURNITURE.map((f) => f.kind))) {
    const xs = STREET_FURNITURE.filter((f) => f.kind === kind).map((f) => f.x);
    for (let x = -450; x <= 450; x += 25) {
      const n = xs.filter((fx) => Math.abs(fx - x) < 80).length;
      assert.ok(n < 128, `${n} ${kind} within 80 m of x ${x}`);
    }
    const all = [...FURNITURE, ...STREET_FURNITURE].filter(
      (f) => f.kind === kind,
    );
    const range = FURNITURE_RANGE[kind][1];
    for (const spot of all) {
      const n = all.filter(
        (other) => Math.hypot(other.x - spot.x, other.z - spot.z) <= range,
      ).length;
      assert.ok(
        n <= 256,
        `${n} ${kind} within ${range} m of ${spot.x},${spot.z}`,
      );
    }
  }
});

test("the low tier keeps only grass; the rest is high-tier detail", () => {
  const plain = [...STREET_FURNITURE, ...STREET_GROWTH].filter(
    (p) => !p.detail,
  );
  assert.ok(plain.length > 100);
  for (const p of plain) assert.ok(["grass"].includes(p.kind), p.kind);
  for (const p of [...STREET_FURNITURE, ...STREET_GROWTH])
    if (
      [
        "planter",
        "hedge",
        "flower-box",
        "herb-3",
        "ivy",
        "ivy-2",
        "ivy-3",
        "fern",
        "flowers3",
        "wispy",
      ].includes(p.kind)
    )
      assert.equal(p.detail, true, p.kind);
});
