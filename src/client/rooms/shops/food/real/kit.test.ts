// The real food interiors' kit: shared unit geometry, the posed-piece Kit that
// merges per material, painted signs, decals and the small fixtures.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { isMesh } from "../../../../world/guards.ts";
import { installFakeCanvas } from "../../../../testing/fakeCanvas.test.ts";
import {
  BOX,
  CYL,
  GLASS,
  HAND,
  Kit,
  UP,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  paragraph,
  seeded,
  sign,
  steelShelf,
  troffer,
  wallClock,
  wearMaterial,
} from "./kit.ts";

/** Meshes of a built group with their triangle counts and world-space box. */
function summarize(group: THREE.Group) {
  group.updateMatrixWorld(true);
  return group.children.flatMap((c) =>
    isMesh(c)
      ? [
          {
            mesh: c,
            tris: c.geometry.getAttribute("position").count / 3,
            box: new THREE.Box3().setFromObject(c),
          },
        ]
      : [],
  );
}

test("the unit geometries are unit sized and face the way their names say", () => {
  const size = new THREE.Vector3();
  BOX.computeBoundingBox();
  BOX.boundingBox?.getSize(size);
  assert.deepEqual(size.toArray(), [1, 1, 1]);
  const normalY = (g: THREE.BufferGeometry) => g.getAttribute("normal").getY(0);
  assert.ok(normalY(UP) > 0.99);
  assert.ok(Math.abs(CYL.parameters.radiusTop - 0.5) < 1e-9);
});

test("a piece may use geometry that is already non-indexed", () => {
  const kit = new Kit();
  kit.piece("matte", BOX.toNonIndexed(), "#ff0000", [0, 0, 0], [1, 1, 1]);
  assert.equal(summarize(kit.build())[0]?.tris, 12);
});

test("pieces of one finish merge into one mesh, in their own colors and places", () => {
  const kit = new Kit();
  kit
    .box("matte", "#ff0000", [1, 0, 0], [2, 2, 2])
    .box("matte", "#00ff00", [5, 0, 0], [1, 1, 1])
    .cyl("gloss", "#0000ff", [0, 1, 0], 0.5, 2)
    .sphere("metal", "#ffffff", [0, 0, 3], [1, 1, 1])
    .piece(
      "glow",
      UP,
      new THREE.Color(3, 3, 3),
      [0, 2, 0],
      [1, 1, 1],
      [0, 1, 0],
    );
  const built = summarize(kit.build());
  // one mesh per finish used
  assert.equal(built.length, 4);
  const matte = built.find((b) => b.tris === 24);
  assert.ok(matte, "two boxes: 12 triangles each");
  assert.ok(
    Math.abs(matte.box.min.x - 0) < 1e-6 &&
      Math.abs(matte.box.max.x - 5.5) < 1e-6,
  );
  const colors = matte.mesh.geometry.getAttribute("color");
  assert.deepEqual([colors.getX(0), colors.getY(0), colors.getZ(0)], [1, 0, 0]);
  // an HDR color stays past 1 for bloom
  const glow = built.find((b) => b.tris === 2);
  assert.ok(glow);
  assert.ok(glow.mesh.geometry.getAttribute("color").getX(0) > 1);
});

test("a piece in any material keeps that material, glass included", () => {
  const kit = new Kit();
  kit.mat(GLASS, BOX, [0, 1, 0], [1, 2, 1]);
  const [only] = summarize(kit.build());
  assert.equal(only?.mesh.material, GLASS);
  assert.equal(GLASS.transparent, true);
});

test("signs are drawn once and cached by key", (t) => {
  const canvases = installFakeCanvas(t);
  const draws: [number, number][] = [];
  const draw = (_ctx: CanvasRenderingContext2D, w: number, h: number) =>
    draws.push([w, h]);
  const plain = sign("kit-test-plain", 64, 32, draw);
  assert.equal(sign("kit-test-plain", 64, 32, draw), plain);
  assert.deepEqual(draws, [[64, 32]]);
  assert.equal(canvases.length, 1);
  assert.deepEqual([canvases[0]?.width, canvases[0]?.height], [64, 32]);
  assert.equal(plain.emissiveMap, null);
  const lit = sign("kit-test-lit", 16, 16, draw, 1.5);
  assert.equal(lit.emissiveMap, lit.map);
  assert.equal(lit.emissiveIntensity, 1.5);
  assert.ok(HAND.includes("cursive"));
});

test("paragraph wraps on words at the width and returns the next free y", (t) => {
  const canvases = installFakeCanvas(t);
  sign("kit-test-paragraph", 8, 8, (ctx) => {
    // 6 px per character: "alpha beta" is 60 px, so 40 px wraps after "alpha"
    const end = paragraph(ctx, "alpha beta gamma", 10, 20, 40, 14);
    assert.equal(end, 20 + 14 * 3);
    assert.equal(paragraph(ctx, "", 0, 5, 40, 10), 15);
    assert.equal(
      paragraph(ctx, "unbreakable_word_that_is_long", 0, 0, 10, 8),
      8,
    );
  });
  const texts = canvases[0]?.calls
    .filter(([n]) => n === "fillText")
    .map(([, s]) => s);
  assert.deepEqual(texts, [
    "alpha",
    "beta",
    "gamma",
    "unbreakable_word_that_is_long",
  ]);
});

test("contact shadows lay one decal per spot just above the floor", (t) => {
  installFakeCanvas(t);
  const kit = new Kit();
  contactShadows(kit, [
    [1, 2, 3, 4],
    [-1, -2, 1, 1],
  ]);
  const [shadows] = summarize(kit.build());
  assert.ok(shadows);
  assert.equal(shadows.tris, 4);
  assert.ok(Math.abs(shadows.box.min.y - 0.006) < 1e-6);
  assert.ok(Math.abs(shadows.box.max.x - 2.5) < 1e-6);
  const material = shadows.mesh.material;
  assert.ok(material instanceof THREE.MeshBasicMaterial);
  assert.equal(material.transparent, true);
  assert.equal(material.depthWrite, false);
});

test("the wear decal is one shared translucent material", (t) => {
  installFakeCanvas(t);
  const wear = wearMaterial();
  assert.equal(wearMaterial(), wear);
  assert.equal(wear.transparent, true);
  assert.ok(wear.map instanceof THREE.CanvasTexture);
});

test("disposeGroup frees every merged geometry but not the shared materials", () => {
  const kit = new Kit();
  kit
    .box("matte", "#fff", [0, 0, 0], [1, 1, 1])
    .cyl("metal", "#fff", [0, 0, 0], 1, 1);
  const group = kit.build();
  const events: string[] = [];
  const mats: THREE.Material[] = [];
  group.traverse((o) => {
    if (isMesh(o)) {
      for (const m of [o.material].flat()) {
        mats.push(m);
        m.addEventListener("dispose", () => events.push("material"));
      }
      o.geometry.addEventListener("dispose", () => events.push("geometry"));
    }
  });
  group.add(new THREE.Group());
  disposeGroup(group);
  assert.deepEqual(events, ["geometry", "geometry"]);
  assert.equal(mats.length, 2);
});

test("seeded sequences repeat per seed, stay in [0, 1) and cope with bad seeds", () => {
  const a = seeded(42);
  const b = seeded(42);
  const first = Array.from({ length: 5 }, a);
  assert.deepEqual(Array.from({ length: 5 }, b), first);
  assert.notDeepEqual(Array.from({ length: 5 }, seeded(43)), first);
  for (const seed of [0, -5, 2147483647, 123456789012]) {
    const r = seeded(seed);
    for (let i = 0; i < 50; i++) {
      const v = r();
      assert.ok(v >= 0 && v < 1, `${seed}: ${v}`);
    }
  }
});

test("a troffer is a light frame under a glowing lens, both facing down", () => {
  const kit = new Kit();
  troffer(kit, [1, 3, 2], [0.6, 1.2], "#fff6e0");
  const built = summarize(kit.build());
  assert.equal(built.length, 2);
  for (const b of built) {
    assert.ok(b.box.max.y <= 3 && b.box.min.y > 2.98);
    assert.ok(b.mesh.geometry.getAttribute("normal").getY(0) < -0.99);
  }
});

test("a steel shelf stands on four posts and returns each board's top", () => {
  const kit = new Kit();
  const tops = steelShelf(kit, [2, 3], [1.2, 0.5, 1.8], 4);
  assert.equal(tops.length, 4);
  assert.ok(Math.abs((tops[0] ?? 0) - 0.2625) < 1e-9);
  assert.ok(Math.abs((tops[3] ?? 0) - (0.25 + 1.45 + 0.0125)) < 1e-9);
  const [metal] = summarize(kit.build());
  assert.ok(metal);
  // four cylinder posts plus four boards
  assert.ok(metal.box.max.y >= 1.8 - 1e-6);
  assert.ok(
    Math.abs(metal.box.min.x - 1.4) < 1e-6 &&
      Math.abs(metal.box.max.x - 2.6) < 1e-6,
  );
});

test("the wall clock, napkin box and bottle add posed pieces where asked", () => {
  const kit = new Kit();
  wallClock(kit, [1, 2, 0]);
  wallClock(kit, [3, 2, 0], 0.5);
  napkinBox(kit, [0, 1, 0]);
  napkinBox(kit, [2, 1, 0], Math.PI / 2);
  bottle(kit, [0, 0, 0], "#aa2200", "#ffffff");
  bottle(kit, [1, 0, 0], "#aa2200", "#ffffff", 0.3, 0.06);
  const meshes = summarize(kit.build());
  const total = meshes.reduce((n, m) => n + m.tris, 0);
  assert.ok(total > 100);
  const union = new THREE.Box3();
  for (const m of meshes) union.union(m.box);
  // the clock hangs in front of its wall, the bottle stands on the floor
  assert.ok(union.max.z > 0.04);
  assert.ok(Math.abs(union.min.y) < 1e-6);
});
