// Imported sessions and GLB headers must fail without losing an existing draft.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_APPEARANCE,
  bodyWithBaseline,
  cleanAppearance,
} from "../appearanceSettings.ts";
import { DEFAULT_BODY } from "../../../game/body.ts";
import { DEFAULT_FACE, encodeFace } from "../../../game/look.ts";
import { cleanSession, newSession } from "./session.ts";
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
  assert.ok(after.center.distanceTo(original.center) < 1e-6);
});
