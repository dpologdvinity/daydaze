// Imported sessions and GLB headers must fail without losing an existing draft.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_APPEARANCE,
  bodyWithBaseline,
  cleanAppearance,
} from "../appearanceSettings.ts";
import { DEFAULT_BODY } from "../../../game/avatar/body.ts";
import { DEFAULT_FACE, encodeFace } from "../../../game/avatar/look.ts";
import {
  cleanSession,
  newSession,
  sourceSettingsFor,
  switchBuild,
} from "./session.ts";
import * as THREE from "three";
import { checkGlb, nativeFit } from "./importGlb.ts";

function glb(json: unknown): ArrayBuffer {
  const raw = JSON.stringify(json);
  const bytes = new TextEncoder().encode(
    raw + " ".repeat((4 - (raw.length % 4)) % 4),
  );
  const data = new ArrayBuffer(20 + bytes.length);
  const view = new DataView(data);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, data.byteLength, true);
  view.setUint32(12, bytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(data, 20).set(bytes);
  return data;
}
test("lab sessions round-trip and reject invalid looks, proportions and morphs", () => {
  const session = newSession(EMPTY_APPEARANCE);
  assert.deepEqual(cleanSession(JSON.parse(JSON.stringify(session))), session);
  for (const invalid of [
    { ...session, look: { hairStyle: "invented" } },
    { ...session, body: { ...DEFAULT_BODY, height: Infinity } },
    { ...session, morphs: { smile: 9 } },
    { ...session, attachment: "unknown" },
  ])
    assert.equal(cleanSession(invalid), null);
});
test("local GLBs reject malformed containers and external textures before loading", () => {
  assert.doesNotThrow(() =>
    checkGlb(glb({ asset: { version: "2.0" }, buffers: [{ byteLength: 0 }] })),
  );
  assert.throws(
    () =>
      checkGlb(glb({ images: [{ uri: "https://example.test/image.png" }] })),
    /self-contained/,
  );
  assert.throws(
    () => checkGlb(glb({ buffers: [{ uri: "mesh.bin" }] })),
    /self-contained/,
  );
  assert.throws(() => checkGlb(new ArrayBuffer(12)), /complete GLB/);
  const bad = glb({});
  new DataView(bad).setUint32(12, 999999, true);
  assert.throws(() => checkGlb(bad), /JSON chunk/);
});
test("art baselines preserve player adjustments and clamp combined proportions", () => {
  const baseline = { ...DEFAULT_BODY, hips: 75, weight: 80 };
  assert.equal(
    bodyWithBaseline({ ...DEFAULT_BODY, hips: 60, weight: 90 }, baseline).hips,
    85,
  );
  assert.equal(
    bodyWithBaseline({ ...DEFAULT_BODY, weight: 90 }, baseline).weight,
    100,
  );
  const settings = {
    ...EMPTY_APPEARANCE,
    defaults: { feminine: { body: baseline, face: encodeFace(DEFAULT_FACE) } },
  };
  assert.deepEqual(
    cleanAppearance(settings)?.defaults?.feminine?.body,
    baseline,
  );
  assert.equal(
    cleanAppearance({
      ...settings,
      defaults: { invalid: settings.defaults.feminine },
    }),
    null,
  );
});

test("native import fitting does not include a previous attachment's transforms", () => {
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 4, 1)));
  const original = nativeFit(scene);
  const head = new THREE.Group();
  head.position.set(0, 1.6, 0);
  head.scale.setScalar(0.175);
  head.rotation.z = 0.2;
  head.add(scene);
  const after = nativeFit(scene);
  assert.ok(Math.abs(after.scale - original.scale) < 1e-6);
  assert.ok(Math.abs(after.floorOffset - 0.35) < 1e-6);
  assert.ok(after.center.distanceTo(original.center) < 1e-6);
});

test("native fitting measures skinned positions after inverse-bind dequantization", () => {
  const geometry = new THREE.BoxGeometry(1, 2, 1);
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute(
    "skinIndex",
    new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4),
  );
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) weights[i * 4] = 1;
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
  const bone = new THREE.Bone();
  const mesh = new THREE.SkinnedMesh(
    geometry,
    new THREE.MeshStandardMaterial(),
  );
  mesh.bind(
    new THREE.Skeleton([bone], [new THREE.Matrix4().makeScale(2, 2, 2)]),
    new THREE.Matrix4(),
  );
  const scene = new THREE.Group();
  scene.add(bone, mesh);
  assert.ok(Math.abs(nativeFit(scene).scale - 0.175) < 1e-6);
});

test("saving one build keeps the other build's latest saved proportions", () => {
  const session = newSession(EMPTY_APPEARANCE);
  const feminine = sourceSettingsFor(
    { ...session, body: { ...session.body, height: 70 } },
    null,
  );
  const masculine = sourceSettingsFor(
    {
      ...session,
      look: { ...session.look, body: "masculine" },
      body: { ...session.body, height: 30 },
    },
    JSON.stringify(feminine),
  );
  assert.equal(masculine.defaults?.feminine?.body.height, 70);
  assert.equal(masculine.defaults?.masculine?.body.height, 30);
});

test("switching builds loads the saved target proportions and retains the outgoing draft", () => {
  const session = newSession(EMPTY_APPEARANCE);
  const masculine = {
    ...session,
    look: { ...session.look, body: "masculine" },
    body: { ...session.body, height: 80 },
  } as const;
  const source = JSON.stringify(sourceSettingsFor(masculine, null));
  const edited = { ...session, body: { ...session.body, height: 35 } };
  const switched = switchBuild(edited, "masculine", source);
  assert.equal(switched.body.height, 80);
  assert.equal(switchBuild(switched, "feminine", source).body.height, 35);
});
