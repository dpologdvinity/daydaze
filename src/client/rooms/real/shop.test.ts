// The pure parts of the shop helpers: a filled row stays inside its run and
// under its height, is the same every load, and shelf units hold their rows.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { isMesh } from "../../world/guards.ts";
import { installFakeCanvas } from "../../testing/fakeCanvas.test.ts";
import { BOX, Kit, seeded } from "../shops/food/real/kit.ts";
import {
  BOOK_COLORS,
  COLD,
  GARMENT_COLORS,
  GARMENT_GEO,
  HANGER_GEO,
  PANTS_GEO,
  SPOT_WARM,
  STICK,
  TUBE,
  atlas,
  bigPlant,
  buildSpineGeometry,
  cellQuad,
  chalkboard,
  fabricTexture,
  fillRow,
  fit,
  flyer,
  frame,
  paperSign,
  shelfUnit,
  sleeveTexture,
  spineMesh,
  spineTexture,
  trackLight,
  unitBooks,
  type Spine,
  type Unit,
} from "./shop.ts";

test("a filled row stays inside its run and under its height", () => {
  const row = {
    a: [0, 0],
    b: [2, 0],
    y: 1,
    yaw: 0,
    maxH: 0.3,
    d: 0.2,
  } as const;
  const spines = fillRow(row, seeded(5));
  assert.ok(spines.length > 40, "a 2 m board holds dozens of books");
  for (const s of spines) {
    assert.ok(s.x >= 0 && s.x <= 2, `x ${s.x} inside the run`);
    assert.ok(s.h <= row.maxH + 1e-9, "no taller than the shelf");
    assert.equal(s.y, 1);
  }
});

test("a row is the same on every load", () => {
  const row = {
    a: [0, 0],
    b: [1, 1],
    y: 0,
    yaw: 0,
    maxH: 0.3,
    d: 0.2,
  } as const;
  assert.deepEqual(fillRow(row, seeded(9)), fillRow(row, seeded(9)));
});

test("a unit gets books on every board, facing out", () => {
  const u: Unit = {
    cx: 0,
    cz: 0,
    yaw: Math.PI / 2,
    len: 3,
    depth: 0.36,
    height: 2,
    boards: [0.1, 0.5, 0.9],
  };
  const spines = unitBooks(u, seeded(3));
  for (const y of u.boards) assert.ok(spines.some((s) => s.y === y));
  // yaw PI / 2 faces +x: the books stand in front of the back edge (x > 0)
  assert.ok(spines.every((s) => s.x > 0 && s.yaw === Math.PI / 2));
});

const unit: Unit = {
  cx: 2,
  cz: 3,
  yaw: 0,
  len: 2,
  depth: 0.4,
  height: 2,
  boards: [0.2, 0.9, 1.5],
};

/** The meshes of a built kit with their world boxes. */
function built(kit: Kit) {
  const group = kit.build();
  group.updateMatrixWorld(true);
  return group.children.flatMap((c) =>
    isMesh(c) ? [{ mesh: c, box: new THREE.Box3().setFromObject(c) }] : [],
  );
}

test("cellQuad maps cell i of the atlas, top-left first, left to right", () => {
  const uvs = (g: THREE.BufferGeometry) => {
    const uv = g.getAttribute("uv");
    const xs = Array.from({ length: uv.count }, (_, k) => uv.getX(k));
    const ys = Array.from({ length: uv.count }, (_, k) => uv.getY(k));
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  const first = cellQuad(4, 2, 0, 1, 1);
  assert.deepEqual(uvs(first), [0, 0.25, 0.5, 1]);
  // cell 5 is column 1 of the bottom row
  assert.deepEqual(uvs(cellQuad(4, 2, 5, 2, 3)), [0.25, 0.5, 0, 0.5]);
  // an index past the last row wraps rather than leaving the atlas
  assert.deepEqual(uvs(cellQuad(4, 2, 8, 1, 1)), uvs(first));
  const sized = cellQuad(4, 2, 0, 2, 3);
  assert.deepEqual(
    new THREE.Box3()
      .setFromObject(new THREE.Mesh(sized))
      .getSize(new THREE.Vector3())
      .toArray(),
    [2, 3, 0],
  );
});

test("fit shrinks the font in steps of 2 until the line fits, never below 8", (t) => {
  const canvases = installFakeCanvas(t);
  atlas("shop-test-fit", 1, 1, 8, 8, (ctx) => {
    // the fake measures 6 px per character: 10 chars is 60 px at any size
    assert.equal(fit(ctx, "short", "serif", 40, 100), 40);
    assert.equal(fit(ctx, "ten chars!", "serif", 40, 100), 40);
    assert.equal(fit(ctx, "ten chars!", "serif", 40, 30), 8);
    assert.equal(fit(ctx, "x", "serif", 5, 1), 5);
    assert.equal(fit(ctx, "ab", "serif", 20, 100, "bold"), 20);
    assert.match(String(canvases[0]?.props.get("font")), /bold 20px serif/);
  });
});

test("an atlas draws each cell clipped to its own box, once, and is cached", (t) => {
  const canvases = installFakeCanvas(t);
  const cells: number[][] = [];
  const material = atlas(
    "shop-test-atlas",
    3,
    2,
    10,
    20,
    (_ctx, i, x, y, w, h) => cells.push([i, x, y, w, h]),
    0.8,
  );
  assert.deepEqual(cells, [
    [0, 0, 0, 10, 20],
    [1, 10, 0, 10, 20],
    [2, 20, 0, 10, 20],
    [3, 0, 20, 10, 20],
    [4, 10, 20, 10, 20],
    [5, 20, 20, 10, 20],
  ]);
  assert.deepEqual([canvases[0]?.width, canvases[0]?.height], [30, 40]);
  assert.equal(canvases[0]?.calls.filter(([n]) => n === "clip").length, 6);
  assert.equal(material.emissiveIntensity, 0.8);
  assert.equal(
    atlas("shop-test-atlas", 3, 2, 10, 20, () => assert.fail("cached")),
    material,
  );
});

test("a chalkboard writes its title and every line, shrinking to fit", (t) => {
  const canvases = installFakeCanvas(t);
  chalkboard("shop-test-chalk", 400, 300, "Today's Specials", [
    "Peonies  $4",
    "Tulips  $3",
    "Ranunculus  $5",
    "A very very long line of chalk writing that cannot fit",
  ]);
  const texts = canvases[0]?.calls
    .filter(([n]) => n === "fillText")
    .map(([, s]) => s);
  assert.equal(texts?.length, 5);
  assert.equal(texts?.[0], "Today's Specials");
  chalkboard("shop-test-chalk-empty", 100, 100, "Closed", []);
  assert.equal(
    canvases.at(-1)?.calls.filter(([n]) => n === "fillText").length,
    1,
  );
});

test("a paper sign draws its lines, with a border only when asked", (t) => {
  const canvases = installFakeCanvas(t);
  paperSign("shop-test-paper", 200, 100, "#fff", "#000", [
    "NO REFUNDS",
    "ask at the counter",
  ]);
  paperSign("shop-test-paper-border", 200, 100, "#fff", "#000", ["HOURS"], {
    font: "serif",
    border: true,
  });
  paperSign("shop-test-paper-empty", 200, 100, "#fff", "#000", []);
  const [plain, bordered, empty] = canvases;
  assert.equal(
    plain?.calls.some(([n]) => n === "strokeRect"),
    false,
  );
  assert.equal(
    bordered?.calls.some(([n]) => n === "strokeRect"),
    true,
  );
  assert.equal(bordered?.props.get("lineWidth"), 4);
  assert.equal(plain?.calls.filter(([n]) => n === "fillText").length, 2);
  assert.equal(empty?.calls.filter(([n]) => n === "fillText").length, 0);
});

test("a flyer draws one of three layouts by seed and prints the headline", (t) => {
  const canvases = installFakeCanvas(t);
  const palette = ["#eee", "#111", "#c33"] as const;
  atlas("shop-test-flyer", 3, 1, 90, 120, (ctx, i, x, y, w, h) =>
    flyer(ctx, x, y, w, h, `GIG ${i}`, "doors at 8", i, palette),
  );
  const calls = canvases[0]?.calls ?? [];
  assert.equal(
    calls.filter(([n]) => n === "arc").length,
    1,
    "seed 0: the circle",
  );
  assert.equal(
    calls.filter(([n]) => n === "moveTo").length,
    1,
    "seed 2: the triangle",
  );
  const heads = calls
    .filter(([n, s]) => n === "fillText" && String(s).startsWith("GIG"))
    .map(([, s]) => s);
  assert.deepEqual(heads, ["GIG 0", "GIG 1", "GIG 2"]);
});

test("the spine strip, sleeve and fabric details are small sRGB canvases", (t) => {
  const canvases = installFakeCanvas(t);
  const textures = [spineTexture(), sleeveTexture(), fabricTexture()];
  assert.deepEqual(
    canvases.map((c) => [c.width, c.height]),
    [
      [32, 128],
      [64, 64],
      [32, 32],
    ],
  );
  for (const tex of textures)
    assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
  // the weave: a 1 px line every 4 px, both ways
  assert.equal(
    canvases[2]?.calls.filter(([n]) => n === "fillRect").length,
    1 + 16,
  );
});

test("spineMesh instances one book per slot with its own size, color and lean", (t) => {
  installFakeCanvas(t);
  const slots: Spine[] = [
    { x: 0, y: 1, z: 0, yaw: 0, w: 0.04, h: 0.3, d: 0.2, lean: 0, color: 0 },
    {
      x: 1,
      y: 1,
      z: 0,
      yaw: Math.PI / 2,
      w: 0.02,
      h: 0.2,
      d: 0.1,
      lean: 0.3,
      color: BOOK_COLORS.length + 1,
    },
  ];
  const mesh = spineMesh(slots);
  assert.equal(mesh.count, 2);
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  mesh.getMatrixAt(1, m);
  m.decompose(pos, new THREE.Quaternion(), scale);
  assert.deepEqual(pos.toArray(), [1, 1, 0]);
  assert.ok(Math.abs(scale.y - 0.2) < 1e-6);
  const c = new THREE.Color();
  mesh.getColorAt(0, c);
  assert.equal(
    c.getHexString(),
    new THREE.Color(BOOK_COLORS[0]).getHexString(),
  );
  // the color index wraps around a short palette
  mesh.getColorAt(1, c);
  assert.equal(
    c.getHexString(),
    new THREE.Color(BOOK_COLORS[1]).getHexString(),
  );
  // spines are never picked: raycasting them finds nothing
  const hits: THREE.Intersection[] = [];
  mesh.raycast(
    new THREE.Raycaster(
      new THREE.Vector3(1, 5, 0),
      new THREE.Vector3(0, -1, 0),
    ),
    hits,
  );
  assert.deepEqual(hits, []);
  // a book keeps four of the box's six faces: 8 triangles
  assert.equal((mesh.geometry.getIndex()?.count ?? 0) / 3, 8);
});

test("spineMesh jitters lightness only when asked, and falls back to gray for an empty palette", (t) => {
  installFakeCanvas(t);
  const slot = (color: number): Spine => ({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    w: 0.03,
    h: 0.2,
    d: 0.1,
    lean: 0,
    color,
  });
  const slots = [slot(0), slot(0), slot(0)];
  const flat = spineMesh(slots, ["#808080"], 0.5, new THREE.Texture(), 0);
  const noisy = spineMesh(slots, ["#808080"], 0.5, new THREE.Texture(), 0.4);
  const read = (m: THREE.InstancedMesh) =>
    [0, 1, 2].map((i) => {
      const c = new THREE.Color();
      m.getColorAt(i, c);
      return c.getHex();
    });
  assert.equal(new Set(read(flat)).size, 1);
  assert.ok(new Set(read(noisy)).size > 1);
  const none = spineMesh([slot(3)], [], 0.5, new THREE.Texture());
  const c = new THREE.Color();
  none.getColorAt(0, c);
  assert.equal(c.getHexString(), "444444");
});

test("fillRow fills a longer board with gaps, leaning books and bounded widths", () => {
  const row = {
    a: [0, 0],
    b: [0, 3],
    y: 0.5,
    yaw: Math.PI,
    maxH: 0.34,
    d: 0.25,
  } as const;
  let sawLean = false;
  for (let seed = 1; seed < 40 && !sawLean; seed++) {
    const spines = fillRow(row, seeded(seed), 4, {
      minH: 0.2,
      wMin: 0.02,
      wMax: 0.03,
    });
    for (const s of spines) {
      assert.ok(s.w >= 0.02 && s.w <= 0.03);
      assert.ok(s.h >= 0.2 - 1e-9 && s.h <= 0.34 + 1e-9);
      assert.ok(s.color >= 0 && s.color < 4);
      assert.ok(s.d <= 0.25 && s.d >= 0.25 * 0.82);
      assert.ok(s.z >= 0 && s.z <= 3 && s.x === 0);
    }
    sawLean = spines.some((s) => s.lean > 0);
  }
  assert.ok(sawLean, "a taken-out book leaves a gap with a leaner");
});

test("frame maps a unit's own axes into the room for any facing", () => {
  const at = frame(5, 7, 0);
  assert.deepEqual(at(1, 2, 3), [6, 2, 10]);
  const east = frame(5, 7, Math.PI / 2)(1, 2, 3);
  assert.ok(
    Math.abs(east[0] - 8) < 1e-9 &&
      east[1] === 2 &&
      Math.abs(east[2] - 6) < 1e-9,
  );
});

test("a shelf unit builds boards, end panels, back and cornice and returns its frame", () => {
  const kit = new Kit();
  const wood = new THREE.MeshStandardMaterial();
  const back = new THREE.MeshStandardMaterial();
  const at = shelfUnit(kit, wood, back, unit);
  assert.deepEqual(at(0, 0, 0), [2, 0, 3]);
  const meshes = built(kit);
  assert.equal(meshes.length, 2);
  const woodMesh = meshes.find((m) => m.mesh.material === wood);
  const backMesh = meshes.find((m) => m.mesh.material === back);
  assert.ok(woodMesh && backMesh);
  // 2 end panels + 3 boards + toe kick + cornice = 7 boxes of 12 triangles
  assert.equal(
    woodMesh.mesh.geometry.getAttribute("position").count / 3,
    7 * 12,
  );
  assert.equal(backMesh.mesh.geometry.getAttribute("position").count / 3, 12);
  // the cornice stands a little proud of the unit's length and above its height
  assert.ok(woodMesh.box.max.y > unit.height);
  assert.ok(woodMesh.box.max.x - woodMesh.box.min.x >= unit.len);
});

test("unitBooks keeps each board's books under the next board", () => {
  const spines = unitBooks({ ...unit, boards: [0.2, 0.5] }, seeded(11), 6, {
    minH: 0.1,
  });
  const lower = spines.filter((s) => s.y === 0.2);
  assert.ok(lower.length > 0);
  // the gap above the lower board is 0.3 - 0.03 = 0.27 m
  assert.ok(lower.every((s) => s.h <= 0.27 + 1e-9));
  // the top board may use the tall 0.36 cap at most
  assert.ok(spines.filter((s) => s.y === 0.5).every((s) => s.h <= 0.36 + 1e-9));
  assert.ok(spines.every((s) => s.color < 6));
});

test("track lights hang spots along the rail, along x or z, and one centers on it", () => {
  const along = (alongZ: boolean, n: number) => {
    const kit = new Kit();
    trackLight(kit, [1, 3, 2], 2, n, { alongZ, lean: 0.2, glow: COLD });
    return built(kit);
  };
  const xRail = along(false, 3);
  const box = new THREE.Box3();
  for (const m of xRail) box.union(m.box);
  assert.ok(box.max.x - box.min.x >= 2 - 1e-6 && box.max.z - box.min.z < 0.5);
  const zRail = new THREE.Box3();
  for (const m of along(true, 3)) zRail.union(m.box);
  assert.ok(
    zRail.max.z - zRail.min.z >= 2 - 1e-6 && zRail.max.x - zRail.min.x < 0.5,
  );
  // a single can sits at the rail's middle
  const single = new THREE.Box3();
  for (const m of along(false, 1)) single.union(m.box);
  assert.ok(Math.abs((single.max.x + single.min.x) / 2 - 1) < 1e-6);
  const cans = (n: number) =>
    along(false, n).reduce(
      (tris, m) => tris + m.mesh.geometry.getAttribute("position").count / 3,
      0,
    );
  assert.ok(cans(4) > cans(1));
});

test("the fixture colors are bloom-bright and the cold light is bluest", () => {
  for (const c of [SPOT_WARM, TUBE, COLD])
    assert.ok(Math.max(c.r, c.g, c.b) > 1);
  assert.ok(COLD.b > COLD.r);
  assert.ok(SPOT_WARM.r > SPOT_WARM.b);
  assert.equal(STICK.parameters.radialSegments, 5);
});

test("a big plant is a pot, a trunk and twelve leaves, about as tall as asked", () => {
  const kit = new Kit();
  bigPlant(kit, [1, 2], 1.6);
  bigPlant(kit, [3, 2], 1.0, "#334455");
  const meshes = built(kit);
  const box = new THREE.Box3();
  for (const m of meshes) box.union(m.box);
  assert.ok(box.min.y > -0.01 && box.max.y <= 1.7);
  assert.ok(Math.abs(box.min.x - (1 - 0.35)) < 0.3);
  const tris = meshes.reduce(
    (n, m) => n + m.mesh.geometry.getAttribute("position").count / 3,
    0,
  );
  assert.ok(tris < 1500, "a few dozen triangles per leaf, not thousands");
});

test("buildSpineGeometry strips hidden faces when indexed and keeps non-indexed input", () => {
  const indexed = buildSpineGeometry(BOX);
  assert.equal((indexed.getIndex()?.count ?? 0) / 3, 8);
  assert.equal(indexed.groups.length, 0);
  const nonIndexed = BOX.toNonIndexed();
  const kept = buildSpineGeometry(nonIndexed);
  assert.equal(kept.getIndex(), null);
  assert.equal(
    kept.getAttribute("position").count,
    nonIndexed.getAttribute("position").count,
  );
  kept.computeBoundingBox();
  assert.ok(Math.abs((kept.boundingBox?.min.y ?? -1) - 0) < 1e-6);
});

test("garment, hanger and pants silhouettes are closed solids a unit tall", () => {
  for (const g of [GARMENT_GEO, HANGER_GEO, PANTS_GEO]) {
    g.computeBoundingBox();
    const box = g.boundingBox;
    assert.ok(box);
    assert.ok(box.max.y <= 1 + 1e-6 && box.min.y >= -1e-6);
    // one unit along x, centered on the origin after the shift
    assert.ok(Math.abs(box.max.x - box.min.x - 1) < 1e-6);
    assert.ok(g.getAttribute("position").count > 12);
  }
  assert.equal(GARMENT_COLORS.length, 15);
  assert.ok(GARMENT_COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c)));
});
