// Measured GLB bounding dimensions (at scale = 1) and solid classification
// for city furniture and car bodies. Values come from
// `node scripts/measure-solid-bounds.mjs`, which decodes quantized and
// meshopt-compressed GLBs and bakes node transforms into world space.
// Pure data: no React or three.js.

import type { BodyKey } from "../driving/bodies.ts";
import type { FurnitureKind } from "./street/furniture.ts";

/**
 * Measured collision shape and classification for a furniture kind at scale 1.
 * `hx`/`hz` are half extents (m) along the model's local x and z, `r` a
 * cylinder radius (m) and `height` the top above its base (m). `climbable`
 * marks low things she may step onto. `role`: `solid` blocks, `seat` is a
 * sit trigger (citySeats.ts), `arch` becomes two side pillars so the opening
 * stays walkable, and `skip` emits nothing (overhead or too small to matter).
 */
export type SolidDim =
  | {
      readonly kind: "obb";
      readonly hx: number;
      readonly hz: number;
      readonly height: number;
      readonly climbable: boolean;
      readonly role: "solid" | "seat" | "arch" | "skip";
    }
  | {
      readonly kind: "cylinder";
      readonly r: number;
      readonly height: number;
      readonly climbable: boolean;
      readonly role: "solid" | "skip";
    };

/** Vertical profile of a vehicle body in meters (road at y = 0, nose toward
 * the model's local +z): `hoodY`/`roofY`/`trunkY` are heights, `hoodLen` and
 * `cabinLen` lengths along the car. `boxOnly` marks tall boxy bodies (bus,
 * ambulance) treated as one block. */
export type CarHeightProfile = {
  readonly hoodY: number;
  readonly roofY: number;
  readonly trunkY: number;
  readonly hoodLen: number;
  readonly cabinLen: number;
  readonly boxOnly?: true;
};

/**
 * Per-kind measured solid dimensions at `scale = 1`.
 * Poles, trunks, umbrellas, and the boardwalk cone use their lower-body base
 * width (<= 1.8 m, or 0.35–1.6 m for signs and umbrellas) so overhead canopies
 * and cross-arms do not block the sidewalk.
 */
export const FURNITURE_SOLIDS: Readonly<Record<FurnitureKind, SolidDim>> = {
  lamp: {
    kind: "cylinder",
    r: 0.326,
    height: 5.4,
    climbable: false,
    role: "solid",
  },
  hydrant: {
    kind: "cylinder",
    r: 0.149,
    height: 0.749,
    climbable: true,
    role: "solid",
  },
  trashcan: {
    kind: "obb",
    hx: 0.262,
    hz: 0.342,
    height: 0.95,
    climbable: true,
    role: "solid",
  },
  bench: {
    kind: "obb",
    hx: 0.9,
    hz: 0.328,
    height: 0.855,
    climbable: true,
    role: "seat",
  },
  boardbench: {
    kind: "obb",
    hx: 0.9,
    hz: 0.328,
    height: 0.855,
    climbable: true,
    role: "seat",
  },
  mailbox: {
    kind: "obb",
    hx: 0.094,
    hz: 0.281,
    height: 1.15,
    climbable: true,
    role: "solid",
  },
  newsbox: {
    kind: "obb",
    hx: 0.514,
    hz: 1.241,
    height: 1.1,
    climbable: true,
    role: "solid",
  },
  vending: {
    kind: "obb",
    hx: 0.595,
    hz: 0.382,
    height: 1.85,
    climbable: false,
    role: "solid",
  },
  meter: {
    kind: "cylinder",
    r: 0.227,
    height: 1.4,
    climbable: false,
    role: "solid",
  },
  bikerack: {
    kind: "obb",
    hx: 0.41,
    hz: 0.55,
    height: 0.416,
    climbable: true,
    role: "solid",
  },
  planter: {
    kind: "obb",
    hx: 0.633,
    hz: 0.335,
    height: 1.064,
    climbable: true,
    role: "solid",
  },
  "ivy-arch": {
    kind: "obb",
    hx: 2.461,
    hz: 0.42,
    height: 7.186,
    climbable: false,
    role: "arch",
  },
  "rose-arch": {
    kind: "obb",
    hx: 0.696,
    hz: 0.191,
    height: 2.402,
    climbable: false,
    role: "arch",
  },
  "flower-box": {
    kind: "obb",
    hx: 0.571,
    hz: 0.248,
    height: 0.68,
    climbable: true,
    role: "solid",
  },
  "herb-3": {
    kind: "obb",
    hx: 0.312,
    hz: 0.338,
    height: 0.312,
    climbable: false,
    role: "skip",
  },
  "hanging-planter": {
    kind: "obb",
    hx: 0.42,
    hz: 0.381,
    height: 0.935,
    climbable: false,
    role: "skip",
  },
  wisteria: {
    kind: "obb",
    hx: 1.1,
    hz: 0.172,
    height: 0.876,
    climbable: false,
    role: "skip",
  },
  hedge: {
    kind: "obb",
    hx: 0.85,
    hz: 0.5,
    height: 0.75,
    climbable: false,
    role: "solid",
  },
  ivy: {
    kind: "obb",
    hx: 0.768,
    hz: 0.11,
    height: 2.603,
    climbable: false,
    role: "skip",
  },
  "ivy-2": {
    kind: "obb",
    hx: 0.693,
    hz: 0.107,
    height: 2.603,
    climbable: false,
    role: "skip",
  },
  "ivy-3": {
    kind: "obb",
    hx: 0.509,
    hz: 0.075,
    height: 1.588,
    climbable: false,
    role: "skip",
  },
  palm: {
    kind: "cylinder",
    r: 0.306,
    height: 7,
    climbable: false,
    role: "solid",
  },
  "palm-2": {
    kind: "cylinder",
    r: 0.354,
    height: 7,
    climbable: false,
    role: "solid",
  },
  trafficlight: {
    kind: "cylinder",
    r: 0.076,
    height: 4.352,
    climbable: false,
    role: "solid",
  },
  fountain: {
    kind: "cylinder",
    r: 3.036,
    height: 2.384,
    climbable: false,
    role: "solid",
  },
  gazebo: {
    kind: "cylinder",
    r: 3.5,
    height: 8.066,
    climbable: false,
    role: "solid",
  },
  rowboat: {
    kind: "obb",
    hx: 1.344,
    hz: 0.54,
    height: 0.535,
    climbable: true,
    role: "solid",
  },
  duck: {
    kind: "obb",
    hx: 0.25,
    hz: 0.138,
    height: 0.457,
    climbable: false,
    role: "skip",
  },
  "picnic-table": {
    kind: "obb",
    hx: 1.101,
    hz: 0.887,
    height: 1.187,
    climbable: true,
    role: "solid",
  },
  basket: {
    kind: "obb",
    hx: 0.207,
    hz: 0.138,
    height: 0.234,
    climbable: true,
    role: "solid",
  },
  blanket: {
    kind: "obb",
    hx: 1.182,
    hz: 1.2,
    height: 0.015,
    climbable: false,
    role: "skip",
  },
  busstop: {
    kind: "obb",
    hx: 2.042,
    hz: 1.32,
    height: 2.9,
    climbable: false,
    role: "solid",
  },
  "fare-kiosk": {
    kind: "obb",
    hx: 0.46,
    hz: 0.273,
    height: 1.75,
    climbable: false,
    role: "solid",
  },
  "ticket-terminal": {
    kind: "obb",
    hx: 0.605,
    hz: 0.416,
    height: 1.65,
    climbable: false,
    role: "solid",
  },
  "sign-stop": {
    kind: "cylinder",
    r: 0.032,
    height: 2.4,
    climbable: false,
    role: "solid",
  },
  "sign-noparking": {
    kind: "cylinder",
    r: 0.032,
    height: 2.4,
    climbable: false,
    role: "solid",
  },
  "umbrella-red": {
    kind: "cylinder",
    r: 0.035,
    height: 2.6,
    climbable: false,
    role: "solid",
  },
  "umbrella-blue": {
    kind: "cylinder",
    r: 0.035,
    height: 2.6,
    climbable: false,
    role: "solid",
  },
  lifeguard: {
    kind: "obb",
    hx: 1.873,
    hz: 2.28,
    height: 3.8,
    climbable: false,
    role: "solid",
  },
  chaise: {
    kind: "obb",
    hx: 0.95,
    hz: 0.492,
    height: 0.704,
    climbable: true,
    role: "seat",
  },
  rail: {
    kind: "obb",
    hx: 1.5,
    hz: 0.042,
    height: 0.559,
    climbable: true,
    role: "solid",
  },
  "popcorn-cart": {
    kind: "obb",
    hx: 0.985,
    hz: 0.711,
    height: 2.712,
    climbable: false,
    role: "solid",
  },
  "hotdog-cart": {
    kind: "obb",
    hx: 0.832,
    hz: 0.788,
    height: 2.4,
    climbable: false,
    role: "solid",
  },
  "kiosk-market": {
    kind: "obb",
    hx: 1.279,
    hz: 1.6,
    height: 2.822,
    climbable: false,
    role: "solid",
  },
  "kiosk-vendor": {
    kind: "obb",
    hx: 1.226,
    hz: 0.945,
    height: 1.996,
    climbable: false,
    role: "solid",
  },
  "kiosk-booth": {
    kind: "obb",
    hx: 1.7,
    hz: 0.898,
    height: 3.079,
    climbable: false,
    role: "solid",
  },
  cone: {
    kind: "cylinder",
    r: 0.676,
    height: 4.5,
    climbable: false,
    role: "solid",
  },
  carousel: {
    kind: "cylinder",
    r: 4.5,
    height: 2.623,
    climbable: false,
    role: "solid",
  },
  towel: {
    kind: "obb",
    hx: 0.848,
    hz: 0.746,
    height: 0.268,
    climbable: false,
    role: "skip",
  },
  sandcastle: {
    kind: "cylinder",
    r: 0.71,
    height: 0.597,
    climbable: true,
    role: "solid",
  },
  dumpster: {
    kind: "obb",
    hx: 1,
    hz: 0.531,
    height: 1.663,
    climbable: true,
    role: "solid",
  },
  "fence-chain": {
    kind: "obb",
    hx: 1.5,
    hz: 0.049,
    height: 2.4,
    climbable: false,
    role: "solid",
  },
  "fence-wood": {
    kind: "obb",
    hx: 1.5,
    hz: 0.163,
    height: 1.8,
    climbable: false,
    role: "solid",
  },
  court: {
    kind: "obb",
    hx: 7.601,
    hz: 14.701,
    height: 4.026,
    climbable: false,
    role: "skip",
  },
  bag: {
    kind: "obb",
    hx: 0.302,
    hz: 0.278,
    height: 0.633,
    climbable: true,
    role: "solid",
  },
  utilitypole: {
    kind: "cylinder",
    r: 0.093,
    height: 8.6,
    climbable: false,
    role: "solid",
  },
  trashbags: {
    kind: "obb",
    hx: 0.513,
    hz: 0.305,
    height: 0.584,
    climbable: true,
    role: "solid",
  },
  bicycle: {
    kind: "obb",
    hx: 0.9,
    hz: 0.312,
    height: 1.061,
    climbable: true,
    role: "solid",
  },
  acunit: {
    kind: "obb",
    hx: 0.351,
    hz: 0.26,
    height: 0.467,
    climbable: false,
    role: "skip",
  },
  "acunit-2": {
    kind: "obb",
    hx: 0.4,
    hz: 0.156,
    height: 0.537,
    climbable: false,
    role: "skip",
  },
  fireescape: {
    kind: "obb",
    hx: 1.689,
    hz: 0.775,
    height: 3.4,
    climbable: false,
    role: "skip",
  },
  "fireescape-r": {
    kind: "obb",
    hx: 1.689,
    hz: 0.775,
    height: 3.4,
    climbable: false,
    role: "skip",
  },
};

/**
 * Measured hood, roof, and trunk heights (meters above road y = 0) and
 * longitudinal lengths for every car body GLB (excluding the origin-centered
 * wheel meshes `tyre` and `rim`) plus the procedural jeepney.
 */
export const CAR_HEIGHTS: Readonly<
  Record<BodyKey | "jeepney", CarHeightProfile>
> = {
  sedan: {
    hoodY: 1.031,
    roofY: 1.505,
    trunkY: 1.167,
    hoodLen: 1.344,
    cabinLen: 2.463,
  },
  hatch: {
    hoodY: 0.975,
    roofY: 1.451,
    trunkY: 1.098,
    hoodLen: 1.17,
    cabinLen: 2.535,
  },
  suv: {
    hoodY: 1.196,
    roofY: 1.661,
    trunkY: 1.296,
    hoodLen: 1.645,
    cabinLen: 2.82,
  },
  coupe: {
    hoodY: 0.953,
    roofY: 1.394,
    trunkY: 1.013,
    hoodLen: 1.32,
    cabinLen: 2.86,
  },
  sports: {
    hoodY: 0.912,
    roofY: 1.296,
    trunkY: 1.296,
    hoodLen: 1.35,
    cabinLen: 3.15,
  },
  cop: {
    hoodY: 0.875,
    roofY: 1.313,
    trunkY: 0.895,
    hoodLen: 1.68,
    cabinLen: 2.16,
  },
  taxi: {
    hoodY: 0.836,
    roofY: 1.255,
    trunkY: 0.855,
    hoodLen: 1.61,
    cabinLen: 2.07,
  },
  ambulance: {
    hoodY: 2.707,
    roofY: 2.707,
    trunkY: 2.707,
    hoodLen: 0,
    cabinLen: 6,
    boxOnly: true,
  },
  schoolbus: {
    hoodY: 3.806,
    roofY: 3.806,
    trunkY: 3.806,
    hoodLen: 0,
    cabinLen: 8,
    boxOnly: true,
  },
  jeepney: {
    hoodY: 1.12,
    roofY: 2.42,
    trunkY: 2.42,
    hoodLen: 1.144,
    cabinLen: 4.576,
  },
};
