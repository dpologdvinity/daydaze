// Tests for the Plaza bar front in Storefronts.tsx (#1941): the neon martini
// and the two cocktails on the counter draw only at the adult tier; the 13+
// tier sees a soda neon instead.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import type * as THREE from "three";
import { mountR3f, type Mounted } from "../../../testing/mountR3f.test.ts";
import { BarFront } from "./BarFront.tsx";

let mounted: Mounted | undefined;
afterEach(async () => {
  await mounted?.unmount();
  mounted = undefined;
});

/** Names of every object in the mounted scene. */
async function namesFor(adult: boolean): Promise<string[]> {
  mounted = await mountR3f(createElement(BarFront, { adult, x: 0 }));
  const names: string[] = [];
  mounted.scene.traverse((o: THREE.Object3D) => names.push(o.name));
  return names;
}

test("the adult tier keeps the neon martini and both cocktails", async () => {
  const names = await namesFor(true);
  assert.equal(names.filter((n) => n === "martini-neon").length, 1);
  assert.equal(names.filter((n) => n === "cocktail").length, 2);
  assert.ok(!names.includes("soda-neon"));
});

test("the 13+ tier draws a soda neon and no martini or cocktail", async () => {
  const names = await namesFor(false);
  assert.ok(!names.includes("martini-neon"));
  assert.ok(!names.includes("cocktail"));
  assert.equal(names.filter((n) => n === "soda-neon").length, 1);
});
