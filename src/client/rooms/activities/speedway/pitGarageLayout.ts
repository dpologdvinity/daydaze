// The Speedway pit garage's fixed layout, kept out of the component so tests
// can check it without rendering: the solid shell boxes (walls, roof, bench)
// and the stack of flat tires in the back-left corner.
import * as THREE from "three";
import type { Box } from "./strips.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";

/** Outer radius in meters, shared with Tyres.tsx and the layout test; the tube is 0.16 m, so the hole is 0.26 m. */
export const TYRE_RADIUS = 0.42;

const TRIM = new THREE.Color("#2a2448");

// Open front: the walls, roof and bench are solid, the door is rolled up.
// Open front: the walls, roof and bench are solid, the door is rolled up.
// A 6 x 5 m footprint (x -3..3, z -2.5..2.5), 4 m walls; a `Box` here is
// base-center, heading and size in local meters.
export const SHELL: Box[] = [
  // back, left and right walls, roof
  {
    x: 0,
    y: 0,
    z: -2.4,
    yaw: 0,
    length: 6,
    height: 4,
    depth: 0.25,
  },
  {
    x: -2.875,
    y: 0,
    z: 0,
    yaw: 0,
    length: 0.25,
    height: 4,
    depth: 5,
  },
  {
    x: 2.875,
    y: 0,
    z: 0,
    yaw: 0,
    length: 0.25,
    height: 4,
    depth: 5,
  },
  {
    x: 0,
    y: 3.85,
    z: 0,
    yaw: 0,
    length: 6,
    height: 0.3,
    depth: 5,
  },
  // the rolled-up door housing above the opening
  {
    x: 0,
    y: 3.55,
    z: 2.4,
    yaw: 0,
    length: 6,
    height: 0.3,
    depth: 0.4,
    color: TRIM,
  },
  // a workbench along the back wall
  {
    x: 0,
    y: 0,
    z: -1.8,
    yaw: 0,
    length: 4.6,
    height: 0.95,
    depth: 0.8,
    color: TRIM,
  },
];

// three flat tires stacked in the back-left corner, clear of the bench (front face z = -1.4) and left wall (x = -2.75)
// (same shape as `Tyre` in Tyres.tsx, which imports this module, so no type import back)
export const TYRES: { at: Vec2; y: number }[] = [0.16, 0.48, 0.8].map((y) => ({
  at: [-2.1, -0.9],
  y,
}));
