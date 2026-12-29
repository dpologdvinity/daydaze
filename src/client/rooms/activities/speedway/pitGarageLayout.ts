// The Speedway pit garage's fixed layout, kept out of the component so tests
// can check it without rendering: the solid shell boxes (walls, roof, bench)
// and the stack of flat tires in the back-left corner.
import * as THREE from "three";
import type { Box } from "./strips.ts";
import type { Tyre } from "./Tyres.tsx";

/** Radius of one flat tire in meters, shared with Tyres.tsx and the layout test. */
export const TYRE_RADIUS = 0.42;

const TRIM = new THREE.Color("#2a2448");

// Open front: the walls, roof and bench are solid, the door is rolled up.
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

// flat tires stacked in the back-left corner, clear of the bench (front face z = -1.4) and left wall (x = -2.75)
export const TYRES: Tyre[] = [0.16, 0.48, 0.8].map((y) => ({
  at: [-2.1, -0.9],
  y,
}));
