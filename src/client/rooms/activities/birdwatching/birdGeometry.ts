// One vertex-colored merged mesh per bird, built from original low-poly forms.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Bird } from "../../../../game/hobbies/birdwatching.ts";

/** One primitive with a pose and baked vertex color, ready to merge. */
function part(
  shape: THREE.BufferGeometry,
  color: string,
  scale: [number, number, number],
  position: [number, number, number],
  tilt = 0,
) {
  shape.scale(...scale);
  shape.rotateX(tilt);
  shape.translate(...position);
  const g = shape.index ? shape.toNonIndexed() : shape;
  const count = g.getAttribute("position").count;
  const tint = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (g !== shape) shape.dispose();
  return g;
}

/** Distinct proportions, plumage, tails and bills identify birds at a glance. */
export function geometryFor(bird: Bird): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const ball = (
    color: string,
    scale: [number, number, number],
    position: [number, number, number],
    tilt = 0,
  ) =>
    pieces.push(
      part(new THREE.SphereGeometry(1, 10, 6), color, scale, position, tilt),
    );
  const cone = (
    color: string,
    scale: [number, number, number],
    position: [number, number, number],
    tilt: number,
  ) =>
    pieces.push(
      part(new THREE.ConeGeometry(1, 1, 8), color, scale, position, tilt),
    );
  const wader = bird.form === "wader";
  const owl = bird.form === "owl";
  const duck = bird.form === "duck";
  const peafowl = bird.form === "peafowl";
  const base = wader ? 0.66 : duck ? 0.13 : 0.28;
  const headY = wader ? 1.14 : owl ? 0.67 : peafowl ? 0.84 : 0.54;
  const headZ = wader ? 0.28 : 0.21;
  const legColor = wader ? "#79715e" : "#d5924f";
  for (const x of [-0.09, 0.09]) {
    ball(legColor, [0.025, base / 2, 0.025], [x, base / 2, 0]);
    ball(legColor, [0.045, 0.025, 0.09], [x, 0.03, 0.04]);
  }
  ball(
    bird.color,
    [owl ? 0.25 : 0.2, duck ? 0.18 : 0.24, 0.35],
    [0, base + 0.12, 0],
  );
  ball(
    bird.id === "robin" ? bird.accent : bird.color,
    [0.17, 0.21, 0.2],
    [0, base + 0.17, 0.17],
  );
  if (wader || peafowl)
    ball(bird.color, [0.065, 0.31, 0.07], [0, (headY + base) / 2, 0.18], -0.2);
  ball(
    duck || peafowl ? bird.accent : bird.color,
    [owl ? 0.23 : 0.135, owl ? 0.22 : 0.14, 0.15],
    [0, headY, headZ],
  );
  for (const x of [-0.17, 0.17])
    ball(bird.accent, [0.07, 0.13, 0.25], [x, base + 0.14, -0.04]);
  if (owl) {
    ball(bird.accent, [0.205, 0.2, 0.07], [0, headY, headZ + 0.13]);
    for (const x of [-0.085, 0.085])
      ball("#25232c", [0.035, 0.043, 0.025], [x, headY + 0.045, headZ + 0.19]);
  } else {
    for (const x of [-0.115, 0.115])
      ball("#181c20", [0.025, 0.026, 0.025], [x, headY + 0.035, headZ + 0.048]);
  }
  if (duck)
    ball("#e1b43c", [0.105, 0.035, 0.12], [0, headY - 0.03, headZ + 0.18]);
  else
    cone(
      "#d5a35b",
      [wader ? 0.045 : 0.05, wader ? 0.34 : 0.12, 0.05],
      [0, headY - 0.025, headZ + (wader ? 0.27 : 0.15)],
      Math.PI / 2,
    );
  if (peafowl) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.13;
      ball(
        bird.accent,
        [0.09, 0.44 - Math.abs(i) * 0.04, 0.045],
        [x, 0.52, -0.33],
      );
      ball(
        "#d2b456",
        [0.052, 0.075, 0.05],
        [x, 0.8 - Math.abs(i) * 0.05, -0.3],
      );
      ball(
        "#245d8d",
        [0.031, 0.04, 0.045],
        [x, 0.8 - Math.abs(i) * 0.05, -0.27],
      );
    }
  } else
    ball(
      bird.color,
      [0.095, 0.06, bird.form === "woodpecker" ? 0.35 : 0.22],
      [0, base + 0.08, -0.35],
    );
  if (bird.id === "woodpecker" || bird.id === "crane")
    ball("#c33135", [0.09, 0.055, 0.09], [0, headY + 0.13, headZ]);
  if (bird.id === "jay" || peafowl)
    cone(bird.color, [0.075, 0.2, 0.07], [0, headY + 0.18, headZ], 0.3);
  const geometry = mergeGeometries(pieces, false);
  for (const piece of pieces) piece.dispose();
  if (!geometry) throw new Error("Bird geometry could not be merged");
  return geometry;
}
