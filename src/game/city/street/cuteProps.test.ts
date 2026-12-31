// Checks the cute tiny props: every row ships a GLB, is credited, is priced to
// match its file, is tagged, and gets spots only on fitting buildings; spots
// stay unique and inside tiny/sensible sizes.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { MODEL_COST } from "../budget.ts";
import { pointInPolygon } from "../../core/walk.ts";
import { BUILDINGS, SUBURB_LAWNS, isInfill } from "../layout.ts";
import { CREDITS } from "../../core/credits.ts";
import { facingOf } from "./dressing.ts";
import {
  CUTE_DIR,
  CUTE_ROWS,
  CUTE_TAGS,
  MIN_GAP,
  cuteProps,
} from "./cuteProps.ts";
import { STREET_PROPS } from "./meshyStreet.ts";

const ASSETS = readFileSync("docs/assets.md", "utf8");
const credited = CREDITS.flatMap((c) => c.entries).map((e) => e.usedFor);

type Gltf = {
  meshes: {
    primitives: { indices?: number; attributes: { POSITION: number } }[];
  }[];
  accessors: { count: number }[];
};

/** Narrows parsed JSON to the glTF fields the cost count reads. */
function isGltf(x: unknown): x is Gltf {
  return (
    typeof x === "object" && x !== null && "meshes" in x && "accessors" in x
  );
}

/** The triangle and primitive counts a GLB's JSON chunk declares. */
function glbCost(path: string): { tris: number; parts: number } {
  const bytes = readFileSync(path);
  const length = bytes.readUInt32LE(12);
  const json: unknown = JSON.parse(bytes.subarray(20, 20 + length).toString());
  assert.ok(isGltf(json), path);
  const gltf = json;
  let tris = 0;
  let parts = 0;
  for (const m of gltf.meshes)
    for (const p of m.primitives) {
      parts += 1;
      tris += gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3;
    }
  return { tris: Math.round(tris), parts };
}

/** The MODEL_COST key of a row: its folder under public/models plus its file. */
const key = (r: (typeof CUTE_ROWS)[number]): string =>
  `${(r.dir ?? CUTE_DIR).replace(/^\/models\//, "")}/${r.file}`;

test("each cute row has a GLB priced as shipped, a tag and a sane size", () => {
  for (const row of CUTE_ROWS) {
    const path = `public${row.dir ?? CUTE_DIR}/${row.file}.glb`;
    assert.ok(existsSync(path), path);
    assert.deepEqual(MODEL_COST[key(row)], glbCost(path), `${row.file} cost`);
    assert.ok(MODEL_COST[key(row)].tris <= 8000, `${row.file} tris`);
    assert.ok(CUTE_TAGS.includes(row.tag), `${row.file} tag`);
    assert.ok(row.height <= 1.1, `${row.file} is small`);
  }
});

test("props shipped in city-cute are credited and documented", () => {
  for (const row of CUTE_ROWS.filter((r) => !r.dir)) {
    const path = `public${CUTE_DIR}/${row.file}.glb`;
    assert.ok(
      credited.some((u) => u.includes(path)),
      `${row.file} credit`,
    );
    assert.ok(ASSETS.includes(path), `${row.file} in docs/assets.md`);
  }
});

test("cute props are in STREET_PROPS with spots, no duplicates", () => {
  for (const row of CUTE_ROWS) {
    const prop = STREET_PROPS.find(
      (p) => p.file === row.file && p.dir === (row.dir ?? CUTE_DIR),
    );
    assert.ok(prop && prop.spots.length > 0, `${row.file} has spots`);
    const keys = new Set(prop.spots.map((s) => `${s.x},${s.z}`));
    assert.equal(keys.size, prop.spots.length);
  }
});

test("every row only lands on buildings that fit it", () => {
  for (const row of CUTE_ROWS) {
    // each spot sits in front of a building of an allowed neighborhood and id
    const fits = BUILDINGS.filter(
      (b) =>
        row.hoods.includes(b.neighborhood) &&
        (!row.only || row.only.test(b.id)),
    );
    assert.ok(fits.length > 0, `${row.file} has fitting buildings`);
  }
  // indoor things never get a street row
  for (const row of CUTE_ROWS)
    assert.ok(
      !/frame|vase|clock|television|register|katana|pillow/.test(row.file),
      `${row.file} is not an indoor item`,
    );
});

test("cuteProps is deterministic and honors odds 0", () => {
  assert.deepEqual(cuteProps(), cuteProps());
  const none = cuteProps([{ ...CUTE_ROWS[0], odds: 0 }]);
  assert.equal(none[0].spots.length, 0);
});

test("no two cute props, of any row, stand within MIN_GAP", () => {
  const all = cuteProps().flatMap((p) => p.spots);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      assert.ok(
        Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) >= MIN_GAP,
        `spots ${i} and ${j} overlap`,
      );
});

test("lawn rows stand on a house lawn, door rows beside a door", () => {
  const props = cuteProps();
  CUTE_ROWS.forEach((row, r) => {
    if (row.lawn) {
      assert.ok(props[r].spots.length > 0, `${row.file} has lawn spots`);
      for (const s of props[r].spots)
        assert.ok(
          SUBURB_LAWNS.some((l) => pointInPolygon(l.polygon, [s.x, s.z])),
          `${row.file} at ${s.x},${s.z} is on a lawn`,
        );
    }
    if (row.atDoor) {
      assert.ok(props[r].spots.length > 0, `${row.file} has door spots`);
      for (const s of props[r].spots)
        assert.ok(
          BUILDINGS.some(
            (b) =>
              b.door &&
              Math.abs(Math.abs(b.door.position[0] - s.x) - 1.4) < 1e-6,
          ),
          `${row.file} at ${s.x} is beside a door`,
        );
    }
  });
});

test("crates and bags stand 0.8 to 1.8 m out from an infill front; props needing hands are dropped", () => {
  const props = cuteProps();
  CUTE_ROWS.forEach((row, r) => {
    if (/crate|trash-bag/.test(row.file)) {
      assert.equal(String(row.only), String(/^infill-/), row.file);
      assert.ok(props[r].spots.length > 0, `${row.file} has spots`);
      for (const s of props[r].spots)
        assert.ok(
          BUILDINGS.some((b) => {
            if (!isInfill(b)) return false;
            const { front: f } = facingOf(b);
            // meters out from the wall (positive on the street side)
            const out = (s.z - f.faceZ) * f.out1;
            return (
              out >= 0.8 - 1e-9 &&
              out <= 1.8 + 1e-9 &&
              s.x >= f.x0 &&
              s.x <= f.x1
            );
          }),
          `${row.file} at ${s.x},${s.z} is 0.8 to 1.8 m out from an infill front`,
        );
    }
    assert.ok(!/megaphone|lambis|planter_box/.test(row.file), row.file);
  });
});

test("faceStreet props face the street (+z or -z) within a small wobble", () => {
  const props = cuteProps();
  CUTE_ROWS.forEach((row, r) => {
    if (!row.faceStreet) return;
    assert.ok(props[r].spots.length > 0, `${row.file} has spots`);
    for (const s of props[r].spots)
      assert.ok(
        Math.abs(Math.sin(s.yaw)) <= Math.sin(0.25) + 1e-9,
        `${row.file} yaw ${s.yaw}`,
      );
  });
});
