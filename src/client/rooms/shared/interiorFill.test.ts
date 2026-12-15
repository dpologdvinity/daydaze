// The interior fill (#667): its level follows the hour, and a filled
// material keeps the original's shader patch, then adds the fill.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  PLAYER_FILL,
  addFill,
  addGlass,
  spillAt,
  DAY_FILL,
  INTERIOR_FILL,
  NIGHT_FILL,
  filled,
  interiorFillAt,
  setInteriorFill,
} from "./interiorFill.ts";

test("the fill is low by day, high at night and in between at dusk", () => {
  assert.equal(interiorFillAt(0), DAY_FILL);
  assert.equal(interiorFillAt(1), NIGHT_FILL);
  const dusk = interiorFillAt(0.5);
  assert.ok(dusk > DAY_FILL && dusk < NIGHT_FILL);
  assert.equal(interiorFillAt(-1), DAY_FILL);
  assert.equal(interiorFillAt(2), NIGHT_FILL);
  setInteriorFill(1);
  assert.ok(INTERIOR_FILL.value.r > 0 && INTERIOR_FILL.value.r <= NIGHT_FILL);
});

test("a filled copy compiles apart from the original, adding the fill to its albedo", () => {
  const original = new THREE.MeshStandardMaterial({ color: "#808080" });
  const copy = filled(original);
  assert.ok(copy);
  assert.notEqual(copy, original);
  assert.notEqual(
    copy.customProgramCacheKey(),
    original.customProgramCacheKey(),
  );
  const shader = {
    uniforms: {},
    fragmentShader: "void main() {\n#include <emissivemap_fragment>\n}",
  };
  addFill(shader);
  assert.match(shader.fragmentShader, /^uniform vec3 interiorFill;/);
  assert.match(
    shader.fragmentShader,
    /totalEmissiveRadiance \+= interiorFill \* diffuseColor\.rgb;/,
  );
  assert.equal(Reflect.get(shader.uniforms, "interiorFill"), INTERIOR_FILL);
});

test("lamps, glowing signs and unlit materials are left as they are", () => {
  assert.equal(
    filled(new THREE.MeshStandardMaterial({ emissive: "#ffcc88" })),
    null,
  );
  assert.equal(filled(new THREE.MeshBasicMaterial()), null);
});

test("the sidewalk spill is off by day and full at night", () => {
  assert.equal(spillAt(0), 0);
  assert.ok(spillAt(1) > 0);
  assert.equal(spillAt(2), spillAt(1));
});

test("a pane takes the sky's sheen toward grazing angles and the fill at night", () => {
  const sky = { value: new THREE.Color(0.5, 0.6, 0.7) };
  const shader = {
    uniforms: {},
    fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
  };
  addGlass(shader, sky);
  assert.equal(Reflect.get(shader.uniforms, "glassSky"), sky);
  assert.equal(Reflect.get(shader.uniforms, "interiorFill"), INTERIOR_FILL);
  assert.match(shader.fragmentShader, /pow\(1\.0 - facing, 4\.0\)/);
  assert.match(shader.fragmentShader, /#include <opaque_fragment>/);
});

test("a copy can read the player's fill instead of the room's", () => {
  const copy = filled(new THREE.MeshStandardMaterial(), PLAYER_FILL);
  assert.ok(copy);
  const shader = {
    uniforms: {},
    fragmentShader: "void main() {\n#include <emissivemap_fragment>\n}",
  };
  addFill(shader, PLAYER_FILL);
  assert.equal(Reflect.get(shader.uniforms, "interiorFill"), PLAYER_FILL);
});
