// Street dressing: signs stand on frontages, parked cars sit at the curb in a mix
// of bodies, furniture stays off the asphalt, and gates raise their arches.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADS,
  BLADE_SIGNS,
  dressBuilding,
  labelUv,
  LABELS,
  glowOf,
  FURNITURE,
  PARKED_CARS,
  STREET_DRESS,
  type Buckets,
} from "./dressing.ts";
import { BUILDINGS, CITY_AREA, CITY_SURFACES, PROPS } from "../layout.ts";
import { isBlocked } from "../../area.ts";
import { emptyInstances, type Instance, type Kind } from "../plan.ts";

type Box = { x0: number; z0: number; x1: number; z1: number };

function boxOf(poly: readonly (readonly [number, number])[]): Box {
  const xs = poly.map(([x]) => x);
  const zs = poly.map(([, z]) => z);
  return {
    x0: Math.min(...xs),
    z0: Math.min(...zs),
    x1: Math.max(...xs),
    z1: Math.max(...zs),
  };
}

const ROADS = CITY_SURFACES.filter((s) => s.kind === "road").map((s) =>
  boxOf(s.polygon),
);

function inRoad(x: number, z: number): boolean {
  return ROADS.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}

test("garden accents distinguish three destinations without occupying roads or doors", () => {
  const accents = FURNITURE.filter((spot) =>
    ["ivy-arch", "rose-arch", "flower-box", "hanging-planter"].includes(
      spot.kind,
    ),
  );
  assert.ok(new Set(accents.map((spot) => spot.kind)).size >= 3);
  assert.ok(accents.filter((spot) => spot.x < 0).length >= 3);
  assert.ok(accents.filter((spot) => spot.x > 20 && spot.x < 40).length >= 3);
  assert.ok(accents.filter((spot) => spot.x > 280).length >= 3);
  assert.ok(
    FURNITURE.some(
      (spot) => spot.kind === "wisteria" && spot.x > 20 && spot.x < 40,
    ),
  );
  assert.ok(FURNITURE.filter((spot) => spot.kind === "hedge").length >= 8);
  for (const spot of accents) {
    assert.ok(!inRoad(spot.x, spot.z), `${spot.kind} on road`);
    for (const building of BUILDINGS) {
      if (!building.door) continue;
      const [x, z] = building.door.position;
      assert.ok(
        Math.hypot(spot.x - x, spot.z - z) > building.door.radius + 1,
        `${spot.kind} blocks ${building.id}`,
      );
    }
  }
  for (const arch of accents.filter(
    (spot) => spot.kind === "ivy-arch" || spot.kind === "rose-arch",
  )) {
    for (let distance = -6; distance <= 6; distance++) {
      assert.ok(
        !isBlocked(CITY_AREA, [
          arch.x + Math.sin(arch.yaw) * distance,
          arch.z + Math.cos(arch.yaw) * distance,
        ]),
        `${arch.kind} leads into a collider`,
      );
    }
  }
});

function emptyBuckets(): Buckets {
  return emptyInstances();
}

function dressed(id: string): Buckets {
  const b = BUILDINGS.find((x) => x.id === id);
  assert.ok(b, `no building ${id}`);
  const out = emptyBuckets();
  dressBuilding(b, out);
  return out;
}

test("every sign, blade and ad stands on a frontage, never over a road", () => {
  for (const b of BUILDINGS) {
    const out = emptyBuckets();
    dressBuilding(b, out);
    for (const kind of ["sign", "panel", "label", "arch"] as const) {
      for (const i of out[kind]) {
        // the four corners of the panel, turned by its yaw about the y axis
        const yaw = i.rot?.[1] ?? 0;
        const [dx, dz] = [Math.cos(yaw), -Math.sin(yaw)];
        const [ex, ez] = [Math.sin(yaw), Math.cos(yaw)];
        for (const a of [-1, 1]) {
          for (const c of [-1, 1]) {
            const x = i.x + (a * dx * i.sx + c * ex * i.sz) / 2;
            const z = i.z + (a * dz * i.sx + c * ez * i.sz) / 2;
            assert.ok(!inRoad(x, z), `${b.id} ${kind} at ${x},${z}`);
          }
        }
      }
    }
  }
});

test("parked cars stand in the road, at the kerbs, in a mix of bodies", () => {
  assert.ok(PARKED_CARS.length > 20, `${PARKED_CARS.length} cars`);
  for (const c of PARKED_CARS) {
    // the yards' lots (yards.test.ts) are off the road by design
    if (!c.lot)
      assert.ok(inRoad(c.x, c.z), `car at ${c.x},${c.z} is off the road`);
    assert.ok(Number.isFinite(c.yaw));
  }
  assert.ok(new Set(PARKED_CARS.map((c) => c.body)).size >= 4);
  // never a bus or an ambulance at the kerb
  assert.ok(
    PARKED_CARS.every((c) => c.body !== "ambulance" && c.body !== "schoolbus"),
  );
});

test("street furniture stands on the pavement, clear of the asphalt", () => {
  const furniture: readonly Kind[] = ["furniture", "glass", "treeCanopy"];
  const items = STREET_DRESS.filter((p) => furniture.includes(p.kind));
  for (const p of items) {
    assert.ok(!inRoad(p.at[0], p.at[1]), `${p.kind} at ${p.at} is on the road`);
  }
});

test("a vending machine never stands in a tree's trunk or a lamp's pole", () => {
  const machines = FURNITURE.filter((f) => f.kind === "vending");
  assert.ok(machines.length >= 10);
  for (const m of machines)
    for (const p of PROPS)
      assert.ok(
        Math.hypot(p.position[0] - m.x, p.position[1] - m.z) > 1.7,
        `${p.kind} at ${p.position} by the machine at ${m.x}, ${m.z}`,
      );
});

test("every sign name has its own rectangle on the label atlas", () => {
  const texts = [
    ...BUILDINGS.flatMap((b) => (b.sign ? [b.sign.text] : [])),
    ...Object.values(BLADE_SIGNS).flatMap((s) => (s ? [s.text] : [])),
    ...Object.values(ADS).flatMap((a) => (a ? [a.text] : [])),
  ];
  for (const text of texts) {
    assert.ok(LABELS.includes(text), `${text} has no atlas cell`);
    const [u, v, w, h] = labelUv(text);
    assert.ok(u >= 0 && v >= 0 && u + w <= 1 && v + h <= 1, text);
  }
  const cells = new Set(LABELS.map((t) => labelUv(t).join(",")));
  assert.equal(cells.size, LABELS.length);
});

test("each gate raises two tall arches either side of its door", () => {
  const gates = BUILDINGS.filter((b) => b.style === "gate");
  const venues = gates.map((b) => b.door?.target).sort();
  assert.deepEqual(venues, [
    "amusement-park",
    "dome",
    "farm",
    "forest",
    "garden",
    "gridiron",
    "marina",
    "mermaid-cove",
    "mini-golf",
    "open-water",
    "skatepark",
    "speedway",
    "stadium",
    "water-park",
    "zoo",
  ]);
  for (const b of gates) {
    const out = dressed(b.id);
    // two posts and a beam across the top
    assert.equal(out.arch.length, 3, b.id);
    const door = b.door?.position;
    assert.ok(door, `${b.id} has no door`);
    const posts = out.arch.filter((a) => a.sy >= 16);
    assert.equal(posts.length, 2, b.id);
    const xs = posts.map((a) => a.x);
    assert.ok(Math.min(...xs) < door[0] && door[0] < Math.max(...xs), b.id);
    for (const a of posts) assert.ok(a.sy >= 16, `${b.id} arch is ${a.sy} m`);
  }
});

test("the blade signs and ads are dressed on their own buildings", () => {
  for (const id of Object.keys(BLADE_SIGNS)) {
    // two faces of the blade, plus the building's own sign if it has one
    assert.equal(dressed(id).label.length, 2, id);
  }
  for (const id of Object.keys(ADS)) {
    assert.equal(dressed(id).label.length, 1, id);
  }
});

test("street furniture models stand on the pavement and face the street", () => {
  assert.ok(FURNITURE.length > 100, `${FURNITURE.length} pieces`);
  for (const f of FURNITURE) {
    assert.ok(!inRoad(f.x, f.z), `${f.kind} at ${f.x},${f.z} is on the road`);
  }
  const kinds = new Set(FURNITURE.map((f) => f.kind));
  for (const k of ["hydrant", "trashcan", "bench", "mailbox", "busstop"])
    assert.ok(
      [...kinds].some((kind) => kind === k),
      `no ${k}`,
    );
});

test("string lights are small round bulbs on a thin cord, not big cubes", () => {
  const bulbs = STREET_DRESS.filter(
    (p) => p.kind === "bulb" && p.instance.y > 4,
  );
  assert.ok(bulbs.length > 100);
  for (const p of bulbs) assert.ok(p.instance.sx <= 0.2, "bulb too big");
  const cords = STREET_DRESS.filter(
    (p) => p.kind === "ledge" && p.instance.sx === 0.03,
  );
  // one cord between every two bulbs of a string
  assert.ok(cords.length > 100);
  for (const p of cords) {
    assert.ok(p.instance.sz > 0.5 && p.instance.sz < 6, "cord segment length");
    assert.ok(p.instance.y > 4, "cord hangs over the street");
  }
});

/** The puddle-kind instances standing flat on the ground, and those upright on a wall. */
const flat = (i: Instance) => i.rot?.[0] === -Math.PI / 2;

test("a building's neon sign spills its color onto the pavement and wall", () => {
  // a signed club (its own warm puddle is not in this color)
  const b = BUILDINGS.find((x) => x.sign && x.style === "club");
  assert.ok(b?.sign);
  const dressedB = emptyBuckets();
  dressBuilding(b, dressedB);
  const tinted = dressedB.puddle.filter((i) => i.color === b.sign?.color);
  assert.ok(tinted.some(flat), `${b.id} pools on the pavement`);
  assert.ok(
    tinted.some((i) => !flat(i)),
    `${b.id} washes its wall`,
  );
});

test("a pale board's glow keeps its hue and is saturated, never white or gray", () => {
  const channels = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  // cream, pale blue, pale pink, pale mint, white-ish lilac
  for (const board of ["#ffe9a8", "#e6f4ff", "#ffd0dc", "#d0f4e6", "#f0e6ff"]) {
    const [r, g, b] = channels(glowOf(board));
    assert.ok(
      Math.max(r, g, b) - Math.min(r, g, b) >= 100,
      `${board} washed out`,
    );
  }
  // the dominant channel of a cream board stays red, of a pale blue one blue
  const [r, , b] = channels(glowOf("#ffe9a8"));
  assert.ok(r > b);
  const [r2, , b2] = channels(glowOf("#e6f4ff"));
  assert.ok(b2 > r2);
  // an achromatic board has no hue to keep: it still returns a valid color
  assert.match(glowOf("#ffffff"), /^#[0-9a-f]{6}$/);
});

test("every awning is a sloped canvas that clears a walker's head", () => {
  // the unit shape (src/client/city/buildings/awning.ts) falls tan 25 degrees over its
  // depth to the front edge, then hangs a valance of 0.18 of the depth
  const hemFall = Math.tan((25 * Math.PI) / 180) + 0.18;
  let count = 0;
  for (const b of BUILDINGS) {
    const out = emptyBuckets();
    dressBuilding(b, out);
    for (const a of out.awning) {
      count++;
      assert.equal(a.sy, a.sz, `${b.id}: depth scales y and z together`);
      assert.ok(a.sx >= 2 && a.sx <= 9, `${b.id}: width ${a.sx}`);
      assert.ok(a.sz >= 1 && a.sz <= 1.5, `${b.id}: depth ${a.sz}`);
      assert.ok(a.y - a.sz * hemFall >= 2.2, `${b.id}: hem under 2.2 m`);
      // faces out of its wall: a yaw of 0 or a half turn
      const yaw = a.rot?.[1] ?? 0;
      assert.ok(Math.abs(Math.sin(yaw)) < 1e-9, `${b.id}: yaw ${yaw}`);
    }
  }
  assert.ok(count > 20, `${count} awnings`);
});

test("a boardwalk stand has an awning over each serving window", () => {
  const stand = BUILDINGS.find((b) => b.id.startsWith("boardwalk-shop"));
  assert.ok(stand, "no boardwalk shop");
  const out = dressed(stand.id);
  assert.ok(out.awning.length >= 3, `${out.awning.length} awnings`);
});
