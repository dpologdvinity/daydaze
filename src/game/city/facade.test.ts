// Facade detail: window, shop and cornice bays hung on the flat street faces
// of the dream bodies. They sit on the face plane, in the gaps the authored
// windows leave, clear of the doors, and the same on every load.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { walkInFor } from "./walkIn.ts";
import { BUILDINGS } from "./layout.ts";
import { dreamBuilding, dreamKindOf } from "./dream.ts";
import {
  BAYS,
  BAY_FAMILIES,
  BAY_RANGE,
  BAY_VARIANTS,
  BAY_WIDTH,
  CORNICE_ROOM,
  FACADE_WINDOWS,
  OCCUPIED,
  STOREY,
  STYLES,
  TRIMS,
  baysWithin,
  facadeBays,
  facadeWindows,
  wallOf,
} from "./facade.ts";
import { FLAT_FACE } from "./clutter.ts";

/** A family's variants as plain strings, so any name can be looked up. */
const rows = (family: keyof typeof BAY_FAMILIES): readonly string[] =>
  BAY_FAMILIES[family];

const flat = BUILDINGS.filter(
  (b) =>
    !walkInFor(b.id) &&
    b.style !== "gate" &&
    FLAT_FACE[dreamKindOf(b)] !== undefined,
);

test("each family is a data table of eight variants, all different", () => {
  for (const [family, rows] of Object.entries(BAY_FAMILIES)) {
    assert.equal(rows.length, 8, family);
    assert.equal(new Set(rows).size, rows.length, family);
  }
  assert.equal(BAY_VARIANTS.length, 32);
  assert.equal(TRIMS.length, 8);
  assert.ok(STYLES.length >= 8);
  for (const s of STYLES) {
    assert.ok(s.windows.every((v) => rows("window").includes(v)));
    assert.ok(s.shops.every((v) => rows("shop").includes(v)));
    assert.ok(rows("cornice").includes(s.cornice));
    assert.ok(s.doors.every((v) => rows("door").includes(v)));
    assert.ok(s.trim >= 0 && s.trim < TRIMS.length);
  }
});

test("every flat-faced building gets a cornice and the plan is deterministic", () => {
  assert.ok(flat.length > 200);
  for (const b of flat) {
    if (dreamBuilding(b, [0, 0], 0).every((m) => m.landmark)) continue;
    const bays = facadeBays(b);
    assert.ok(
      bays.some((s) => s.family === "cornice"),
      `${b.id} has no cornice`,
    );
  }
  assert.deepEqual(facadeBays(flat[7]), facadeBays(flat[7]));
});

test("bays hang only on the five flat-faced kinds, never on a gate or a landmark hall", () => {
  const ids = new Set(BAYS.map((s) => s.building));
  for (const b of BUILDINGS) {
    if (b.style === "gate") assert.ok(!ids.has(b.id), b.id);
    if (FLAT_FACE[dreamKindOf(b)] === undefined)
      assert.ok(!ids.has(b.id), `${b.id} is round`);
  }
  for (const b of flat)
    for (const m of dreamBuilding(b, [0, 0], 0))
      if (m.landmark)
        assert.ok(
          !BAYS.some((s) => s.module === m.id),
          `${m.id} is a landmark hall`,
        );
});

test("every bay stands on its module's face plane, inside its width and under its wall top", () => {
  for (const b of flat)
    for (const bay of facadeBays(b)) {
      const wall = wallOf(b, bay.module);
      const dx = bay.x - wall.x;
      const dz = bay.z - wall.z;
      // along the wall, and out of it
      const along = dx * Math.cos(bay.yaw) - dz * Math.sin(bay.yaw);
      const out = dx * Math.sin(bay.yaw) + dz * Math.cos(bay.yaw);
      assert.ok(
        Math.abs(along) <= wall.width / 2 - (BAY_WIDTH * bay.scaleX) / 2 + 1e-6,
        `${bay.module} ${bay.variant} is off the wall (${along.toFixed(2)})`,
      );
      assert.ok(out > 0 && out < 1, `${bay.module} stands ${out} out`);
      assert.ok(bay.y >= 0.14, "below the sidewalk");
      assert.ok(bay.y <= wall.top, `${bay.module} ${bay.variant} above top`);
    }
});

test("window and shop bays leave the authored windows, balconies and doors alone", () => {
  let checked = 0;
  for (const b of flat) {
    const kind = dreamKindOf(b);
    for (const bay of facadeBays(b)) {
      if (bay.family !== "window" && bay.family !== "shop") continue;
      const wall = wallOf(b, bay.module);
      const along =
        (bay.x - wall.x) * Math.cos(bay.yaw) -
        (bay.z - wall.z) * Math.sin(bay.yaw);
      for (const o of OCCUPIED[kind] ?? []) {
        const x0 = o.x0 * wall.sx;
        const x1 = o.x1 * wall.sx;
        const y0 = 0.14 + o.y0 * wall.sy;
        const y1 = 0.14 + o.y1 * wall.sy;
        const overlapX =
          along + BAY_WIDTH / 2 > x0 && along - BAY_WIDTH / 2 < x1;
        const overlapY = bay.y + STOREY > y0 && bay.y < y1;
        assert.ok(
          !(overlapX && overlapY),
          `${bay.module} ${bay.variant} overlaps a feature of ${kind}`,
        );
      }
      checked++;
    }
  }
  assert.ok(checked > 20, `only ${checked} window or shop bays`);
});

test("every body's entry arch gets a door that fits it", () => {
  let doors = 0;
  for (const b of flat)
    for (const m of dreamBuilding(b, [0, 0], 0)) {
      if (m.landmark) continue;
      const door = facadeBays(b).find(
        (s) => s.module === m.id && s.family === "door",
      );
      assert.ok(door, `${m.id} has no door`);
      const wall = wallOf(b, m.id);
      const along =
        (door.x - wall.x) * Math.cos(door.yaw) -
        (door.z - wall.z) * Math.sin(door.yaw);
      assert.ok(Math.abs(along) < 1e-6, `${m.id}'s door is off the arch`);
      assert.ok(door.scaleX >= 0.35 && door.scaleX <= 1);
      assert.ok(door.scaleY > 0 && door.scaleY <= 1);
      // never wider than the arch it stands in
      assert.ok(
        2 * door.scaleX <= 3.2 * wall.sx + 1e-6 || door.scaleX === 0.35,
      );
      doors++;
    }
  assert.ok(doors > 250, `${doors} doors`);
});

test("the door's passage stays clear on the ground storey", () => {
  for (const b of flat) {
    if (!b.door) continue;
    const bays = facadeBays(b).filter(
      (s) => (s.family === "window" || s.family === "shop") && s.y < 4,
    );
    const [dx, dz] = b.door.position;
    for (const s of bays)
      assert.ok(
        Math.hypot(s.x - dx, s.z - dz) > BAY_WIDTH / 2 + 1,
        `${b.id}: a bay stands at its door`,
      );
  }
});

test("variety: most variants and trims are used somewhere in the city", () => {
  const used = new Set(BAYS.map((s) => s.variant));
  assert.ok(used.size >= 18, `${used.size} of 24 variants used`);
  assert.ok(new Set(BAYS.map((s) => s.trim)).size >= 6);
});

test("baysWithin draws a range around the player and respects the overview scale", () => {
  const from = BAYS.find((s) => s.family === "cornice");
  assert.ok(from);
  const near = baysWithin([from.x, from.z], false);
  assert.ok(near.includes(from));
  assert.ok(near.every((s) => Math.hypot(s.x - from.x, s.z - from.z) <= 90));
  const far = baysWithin([from.x + 5000, from.z], false);
  assert.equal(far.length, 0);
  assert.ok(baysWithin([from.x, from.z], true).length <= near.length);
  assert.ok(BAY_RANGE.cornice > BAY_RANGE.window);
});

test("the worst place in the city stays inside each variant's instance capacity", () => {
  let worst = 0;
  for (const s of BAYS.filter((b) => b.family === "cornice")) {
    const per = new Map<string, number>();
    for (const n of baysWithin([s.x, s.z], false))
      per.set(n.variant, (per.get(n.variant) ?? 0) + 1);
    worst = Math.max(worst, ...per.values());
  }
  assert.ok(worst <= 256, `${worst} of one variant in range`);
});

type Gltf = {
  nodes: {
    name: string;
    mesh?: number;
    translation?: number[];
    scale?: number[];
  }[];
  meshes: {
    primitives: {
      material?: number;
      indices?: number;
      attributes: { POSITION: number };
    }[];
  }[];
  materials: { name: string }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
};
const isGltf = (v: unknown): v is Gltf =>
  typeof v === "object" &&
  v !== null &&
  "nodes" in v &&
  Array.isArray(v.nodes) &&
  "meshes" in v &&
  Array.isArray(v.meshes) &&
  "materials" in v &&
  Array.isArray(v.materials) &&
  "accessors" in v &&
  Array.isArray(v.accessors);

/** The shipped GLB's JSON chunk. */
function glbJson(): Gltf {
  const bytes = readFileSync(
    new URL("../../../public/models/city-dream/facade.glb", import.meta.url),
  );
  const length = bytes.readUInt32LE(12);
  const gltf: unknown = JSON.parse(bytes.subarray(20, 20 + length).toString());
  assert.ok(isGltf(gltf));
  return gltf;
}

test("facade.glb holds every variant as a node of frame and glass parts", () => {
  const json = glbJson();
  const nodes = new Map(json.nodes.map((n) => [n.name, n]));
  assert.equal(nodes.size, BAY_VARIANTS.length);
  for (const v of BAY_VARIANTS) {
    const node = nodes.get(v);
    assert.ok(node?.mesh !== undefined, `${v} is not in facade.glb`);
    const parts = json.meshes[node.mesh].primitives.map(
      (p) => json.materials[p.material ?? -1]?.name,
    );
    assert.ok(parts.length > 0, v);
    // the client builds a frame mesh and a glass mesh from these names; a
    // variant may lack one (a cornice has no glass), never carry another
    for (const name of parts)
      assert.ok(name === "frame" || name === "glass", v);
  }
});

test("the busiest place in the city draws under 30k bay triangles on the higher tiers", () => {
  const json = glbJson();
  const trisOf = new Map<string, number>();
  for (const n of json.nodes) {
    let tris = 0;
    for (const p of json.meshes[n.mesh ?? -1]?.primitives ?? [])
      tris +=
        (json.accessors[p.indices ?? p.attributes.POSITION]?.count ?? 0) / 3;
    trisOf.set(n.name, tris);
  }
  let worst = 0;
  for (const s of BAYS) {
    let tris = 0;
    for (const n of baysWithin([s.x, s.z], false))
      tris += trisOf.get(n.variant) ?? 0;
    worst = Math.max(worst, tris);
  }
  assert.ok(worst > 0 && worst < 30_000, `${worst} triangles`);
});

test("every cornice tops out at the wall cap, one cornice height above its origin", () => {
  const json = glbJson();
  const cornices = json.nodes.filter((n) => n.name.startsWith("c-"));
  assert.equal(cornices.length, BAY_FAMILIES.cornice.length);
  for (const n of cornices) {
    const prims = json.meshes[n.mesh ?? -1]?.primitives ?? [];
    // meshopt quantizes positions to normalized int16 under the node's
    // translation and scale: world top = translation + scale * max / 32767
    const max = Math.max(
      ...prims.map(
        (p) => json.accessors[p.attributes.POSITION]?.max?.[1] ?? NaN,
      ),
    );
    const top = (n.translation?.[1] ?? 0) + ((n.scale?.[1] ?? 1) * max) / 32767;
    // facade.ts places a cornice CORNICE_HEIGHT (1 m) under the wall's cap
    assert.ok(Math.abs(top - 1) < 0.01, `${n.name} tops out at ${top} m`);
  }
});

test("every cornice fits inside its CORNICE_ROOM clearance below the wall cap", () => {
  const json = glbJson();
  for (const v of BAY_FAMILIES.cornice) {
    const n = json.nodes.find((node) => node.name === v);
    assert.ok(n, `${v} missing from facade.glb`);
    const prims = json.meshes[n.mesh ?? -1]?.primitives ?? [];
    const min = Math.min(
      ...prims.map(
        (p) => json.accessors[p.attributes.POSITION]?.min?.[1] ?? NaN,
      ),
    );
    const max = Math.max(
      ...prims.map(
        (p) => json.accessors[p.attributes.POSITION]?.max?.[1] ?? NaN,
      ),
    );
    const depth = ((n.scale?.[1] ?? 1) * (max - min)) / 32767;
    assert.ok(
      depth <= CORNICE_ROOM[v] - 0.05,
      `${v} hangs ${depth.toFixed(3)} m below cap, needs > ${(depth + 0.05).toFixed(2)} (got ${CORNICE_ROOM[v]})`,
    );
  }
});

test("facadeWindows lists ground- and first-floor window sills on flat-faced walls", () => {
  assert.ok(FACADE_WINDOWS.length > 500, `${FACADE_WINDOWS.length} windows`);
  assert.ok(
    FACADE_WINDOWS.some((w) => w.floor === 0),
    "no ground-floor windows",
  );
  assert.ok(
    FACADE_WINDOWS.some((w) => w.floor === 1),
    "no first-floor windows",
  );
  assert.ok(
    FACADE_WINDOWS.some((w) => w.source === "authored"),
    "no authored windows",
  );
  assert.ok(
    FACADE_WINDOWS.some((w) => w.source !== "authored"),
    "no hung bay windows",
  );
  for (const b of flat) {
    for (const w of facadeWindows(b)) {
      const wall = wallOf(b, w.module);
      const dx = w.x - wall.x;
      const dz = w.z - wall.z;
      const along = dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw);
      const out = dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw);
      assert.ok(
        Math.abs(along) <= wall.width / 2 - w.width / 2 + 1e-6,
        `${w.module} window outside wall width (${along.toFixed(2)})`,
      );
      assert.ok(Math.abs(out) < 1e-4, `${w.module} window off wall plane`);
      assert.ok(w.y >= 0.14 && w.y < wall.top, `${w.module} y=${w.y}`);
      assert.ok(w.sillReach > 0.2 && w.sillReach < 1);
      if (b.door && w.floor === 0) {
        const [rx, rz] = b.door.position;
        assert.ok(
          Math.hypot(w.x - rx, w.z - rz) > 2,
          `${b.id} ground window too close to door`,
        );
      }
    }
  }
});
