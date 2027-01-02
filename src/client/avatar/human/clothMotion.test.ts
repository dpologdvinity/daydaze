// Secondary-motion binding: only garment panels below the attachment move,
// and the color and shadow passes share the same per-avatar spring uniforms.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { attachClothMotion, ClothMotion, clothProfile } from "./clothMotion.ts";

test("selects skirt, fur and long-hair profiles without affecting trousers", () => {
  assert.equal(
    clothProfile("/models/doll/bottom-maxi-skirt-m-hi.glb", null, false),
    "skirt",
  );
  assert.equal(
    clothProfile("/models/doll/dress-elvs-goddess-dress2.glb", null, false),
    "skirt",
  );
  assert.equal(
    clothProfile("/models/doll/outer-fur-jacket-m.glb", null, false),
    "fur",
  );
  assert.equal(
    clothProfile("/models/doll/dress-romper.glb", null, false),
    null,
  );
  assert.equal(clothProfile("", "skirt", false), "skirt");
  assert.equal(clothProfile("", "fur", false), "fur");
  assert.equal(clothProfile("", null, true), "hair");
});

test("the spring uniforms start at rest, trail the clip, and reset for seated poses", () => {
  const motion = new ClothMotion();
  assert.deepEqual(motion.skirt.tip.value.toArray(), [0, 0, 0, 0]);
  motion.step(1 / 60, 0, 1, true);
  assert.ok(motion.skirt.tip.value.x > motion.skirt.tip.value.z);
  assert.ok(motion.skirt.middle.value.x > motion.skirt.tip.value.x);
  for (let i = 0; i < 120; i++) motion.step(1 / 60, i / 10, 1, true);
  for (const value of motion.skirt.tip.value.toArray())
    assert.ok(value >= 0 && value <= 1);
  assert.notDeepEqual(
    motion.fur.tip.value.toArray(),
    motion.hair.tip.value.toArray(),
  );
  assert.notDeepEqual(
    motion.hair.tip.value.toArray(),
    motion.skirt.tip.value.toArray(),
  );
  motion.step(1 / 60, 0, 1, false);
  assert.deepEqual(motion.skirt.middle.value.toArray(), [0, 0, 0, 0]);
  assert.deepEqual(motion.skirt.tip.value.toArray(), [0, 0, 0, 0]);
  assert.deepEqual(motion.fur.tip.value.toArray(), [0, 0, 0, 0]);
  assert.deepEqual(motion.hair.tip.value.toArray(), [0, 0, 0, 0]);
});

test("rest-skinned fabric has pinned attachment points and bounded outward hem travel", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0.2, 1.05, 0, 0.3, 0.5, 0, 0, 0.5, -0.3, 0.2, 0.7, 0.2],
      3,
    ),
  );
  const source = new THREE.SkinnedMesh(geometry);
  const hips = new THREE.Bone();
  hips.name = "mixamorigHips";
  hips.position.y = 1;
  source.add(hips);
  source.updateMatrixWorld(true);
  source.bind(new THREE.Skeleton([hips]));
  const material = new THREE.MeshStandardMaterial();
  const mesh = source.clone();
  const motion = new ClothMotion();
  const depth = attachClothMotion(mesh, source, material, "skirt", motion);
  assert.ok(depth);
  assert.equal(mesh.customDepthMaterial, depth);
  assert.ok(material.customProgramCacheKey().endsWith("|cloth-spring"));
  assert.ok(depth.customProgramCacheKey().endsWith("|cloth-spring"));
  // Use the actual standard/depth shader chunks and invoke each compile hook.
  // They must bind the same uniform objects to render a matching shadow.
  for (const [mat, lib] of [
    [material, THREE.ShaderLib.standard],
    [depth, THREE.ShaderLib.depth],
  ] as const) {
    const shader = {
      vertexShader: lib.vertexShader,
      fragmentShader: lib.fragmentShader,
      uniforms: Object.assign({}, lib.uniforms),
    };
    Reflect.apply(mat.onBeforeCompile, mat, [shader, undefined]);
    assert.match(
      shader.vertexShader,
      /transformed \+= aClothDirection.xyz \* clothTravel/,
    );
    assert.equal(Reflect.get(shader.uniforms, "clothTip"), motion.skirt.tip);
    assert.equal(
      Reflect.get(shader.uniforms, "clothMiddle"),
      motion.skirt.middle,
    );
  }
  const direction = geometry.getAttribute("aClothDirection");
  const panels = geometry.getAttribute("aClothPanels");
  assert.equal(direction.getX(0), 0);
  assert.ok(direction.getX(1) > 0 && direction.getX(1) < 0.033);
  assert.equal(panels.getY(1), 1);
  assert.ok(direction.getZ(2) < 0 && direction.getZ(2) > -0.033);
  assert.equal(panels.getZ(2), 1);
  assert.equal(panels.getX(3), 0.5);
  assert.equal(panels.getY(3), 0.5);
  // A second doll reuses attributes but has its own material and spring.
  assert.ok(
    attachClothMotion(
      source.clone(),
      source,
      new THREE.MeshStandardMaterial(),
      "skirt",
      new ClothMotion(),
    ),
  );
  assert.equal(geometry.getAttribute("aClothDirection"), direction);
});

test("meshes lacking an attachment or hanging cloth do not get spring shaders", () => {
  const mesh = new THREE.SkinnedMesh();
  mesh.bind(new THREE.Skeleton([]));
  assert.equal(
    attachClothMotion(
      mesh,
      mesh,
      new THREE.MeshStandardMaterial(),
      "skirt",
      new ClothMotion(),
    ),
    null,
  );
});
