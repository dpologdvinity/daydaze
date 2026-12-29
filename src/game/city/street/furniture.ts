// The city's street furniture: models drawn instanced by the client
// (src/client/city/street/CityFurniture.tsx) at spots the city plan hands over, the
// way street trees are. Pure types and the per-kind draw rules; the spots
// themselves are laid out in dressing.ts (FURNITURE) and plan.ts (lamps).
// World coordinates are meters, x east and z south; furniture models face +z
// at yaw 0, so a prop on the south sidewalk uses yaw PI to face the street.

/** The kinds that have a model under public/models/street/<kind>.glb (the park's under park/). */
export const FURNITURE_KINDS = [
  "lamp",
  "hydrant",
  "trashcan",
  "bench",
  "boardbench",
  "mailbox",
  "newsbox",
  "vending",
  "meter",
  "bikerack",
  "planter",
  "ivy-arch",
  "rose-arch",
  "flower-box",
  "herb-3",
  "hanging-planter",
  "wisteria",
  "hedge",
  "ivy",
  "ivy-2",
  "ivy-3",
  "palm",
  "palm-2",
  "trafficlight",
  "fountain",
  "gazebo",
  "rowboat",
  "duck",
  "picnic-table",
  "basket",
  "blanket",
  "busstop",
  "fare-kiosk",
  "ticket-terminal",
  "sign-stop",
  "sign-noparking",
  "umbrella-red",
  "umbrella-blue",
  "lifeguard",
  "chaise",
  "rail",
  "popcorn-cart",
  "hotdog-cart",
  "kiosk-market",
  "kiosk-vendor",
  "kiosk-booth",
  "cone",
  "carousel",
  "towel",
  "sandcastle",
  "dumpster",
  "fence-chain",
  "fence-wood",
  "court",
  "bag",
  // street clutter (clutter.ts)
  "utilitypole",
  "trashbags",
  "bicycle",
  "acunit",
  "acunit-2",
  "fireescape",
  "fireescape-r",
] as const;

/** One furniture model's name (its GLB's file stem, see MODEL_DIR for the folder). */
export type FurnitureKind = (typeof FURNITURE_KINDS)[number];

/** One piece of furniture: where it stands, which way it faces (yaw about y) and its size. */
export type FurnitureSpot = {
  kind: FurnitureKind;
  /** World x and z of its foot, meters. */
  x: number;
  z: number;
  /** Radians; 0 faces +z (south). */
  yaw: number;
  /** Uniform multiplier on the model's size (1 is as shipped). */
  scale: number;
  /** Height in meters of the ground it stands on, when it is not the street (the park's lawn). */
  y?: number;
  /** Drawn on the high tier only (the street's extra greenery, vegetation.ts). */
  detail?: true;
};

/** Lamps are drawn, with their glow, out to this distance on every tier. */
export const LAMP_RANGE = 80;

/**
 * How far (meters) a kind is drawn from the player on the low tier and on the
 * high tier: small props vanish early, tall landmarks (lamps, bus shelters)
 * stay.
 */
export const FURNITURE_RANGE: Record<
  FurnitureKind,
  readonly [low: number, high: number]
> = {
  // the plan culls the lamp's night glow at the same distance (plan.ts)
  lamp: [60, LAMP_RANGE],
  hydrant: [25, 70],
  trashcan: [25, 70],
  bench: [34, 90],
  boardbench: [34, 90],
  mailbox: [30, 80],
  newsbox: [30, 80],
  vending: [30, 80],
  meter: [22, 60],
  bikerack: [25, 70],
  planter: [30, 80],
  "ivy-arch": [35, 80],
  "rose-arch": [35, 80],
  "flower-box": [30, 70],
  "herb-3": [0, 60],
  "hanging-planter": [30, 70],
  wisteria: [30, 70],
  hedge: [35, 80],
  ivy: [0, 75],
  "ivy-2": [0, 75],
  "ivy-3": [0, 75],
  palm: [45, 110],
  "palm-2": [45, 110],
  trafficlight: [60, 120],
  fountain: [80, 150],
  gazebo: [80, 150],
  rowboat: [70, 120],
  duck: [60, 110],
  "picnic-table": [45, 100],
  basket: [30, 70],
  blanket: [40, 90],
  "umbrella-red": [60, 120],
  "umbrella-blue": [60, 120],
  lifeguard: [90, 150],
  chaise: [40, 90],
  rail: [100, 120],
  "popcorn-cart": [90, 120],
  "hotdog-cart": [90, 120],
  "kiosk-market": [110, 130],
  "kiosk-vendor": [110, 130],
  "kiosk-booth": [110, 130],
  cone: [110, 180],
  carousel: [110, 180],
  towel: [30, 70],
  sandcastle: [30, 70],
  // the block yards (yards.ts): small props, the fences vanish early
  dumpster: [35, 80],
  "fence-chain": [30, 70],
  "fence-wood": [30, 70],
  court: [60, 130],
  bag: [22, 50],
  busstop: [60, 140],
  "fare-kiosk": [35, 90],
  "ticket-terminal": [35, 90],
  "sign-stop": [50, 110],
  "sign-noparking": [40, 90],
  // clutter.ts: the poles carry the lines to the plan's ground range (80 m
  // low, 160 high) so no line ends in thin air; the wall pieces are high-tier
  // detail, while bicycles draw on the low tier using their -lo twin
  utilitypole: [80, 160],
  trashbags: [20, 50],
  bicycle: [22, 50],
  acunit: [0, 55],
  "acunit-2": [0, 55],
  fireescape: [0, 70],
  "fireescape-r": [0, 70],
};

/** Pulled out to the overview the camera is 120 m or more from her, so the
 * props near her are a few pixels: they draw to this share of their range. */
export const OVERVIEW_RANGE_SCALE = 0.35;

/** Whether a spot at `distance` meters from the player is drawn. */
export const furnitureVisible = (
  kind: FurnitureKind,
  distance: number,
  low: boolean,
  overview = false,
): boolean =>
  distance <=
  FURNITURE_RANGE[kind][low ? 0 : 1] * (overview ? OVERVIEW_RANGE_SCALE : 1);

/**
 * Near/far LOD split (meters from the player) for kinds with a decimated
 * `-lo.glb` far twin (art/street/build_lo.py). Beyond this distance on the
 * high tier the far twin is drawn. Low draws the far twin except for the
 * small transit fixtures within arm’s reach.
 */
export const FURNITURE_LOD: Partial<Record<FurnitureKind, number>> = {
  fireescape: 30,
  "fireescape-r": 30,
  bicycle: 22,
  trafficlight: 45,
  bikerack: 25,
  newsbox: 25,
  planter: 25,
  fountain: 55,
  wisteria: 25,
  "rose-arch": 28,
  "flower-box": 25,
  "hanging-planter": 25,
  "ivy-arch": 28,
  hedge: 28,
  hydrant: 14,
  "fare-kiosk": 30,
  "ticket-terminal": 30,
};

/** Which model of a kind to draw: the full one or its decimated `-lo` twin. */
export type FurnitureDetail = "near" | "far";

/** Detail level for a spot at `distance` meters, or `null` when out of range.
 * Kinds without a FURNITURE_LOD entry are always "near". `lodScale`
 * multiplies the split distances (the client's detail setting). */
export function furnitureDetail(
  kind: FurnitureKind,
  distance: number,
  low: boolean,
  overview = false,
  lodScale = 1,
): FurnitureDetail | null {
  if (!furnitureVisible(kind, distance, low, overview)) return null;
  const near = FURNITURE_LOD[kind];
  if (near === undefined) return "near";
  if (low) {
    const tinyMachine = kind === "fare-kiosk" || kind === "ticket-terminal";
    return tinyMachine && !overview && distance <= 8 * lodScale
      ? "near"
      : "far";
  }
  return distance <= near * lodScale * (overview ? OVERVIEW_RANGE_SCALE : 1)
    ? "near"
    : "far";
}

/**
 * Where the signal lenses sit on the traffic light model (art/street/build_street.py
 * scales it to match): the top lens' height, the gap between lenses, and how far
 * the lens face stands out from the pole, and the lens radius, all in meters
 * at scale 1. Traffic.tsx draws the lit bulbs there.
 */
export const SIGNAL = {
  top: 4.06,
  gap: 0.535,
  out: 0.245,
  radius: 0.2,
} as const;

/** Where each kind's model lives, when not in public/models/street/. */
export const MODEL_DIR: Partial<Record<FurnitureKind, string>> = {
  "ivy-arch": "garden",
  "rose-arch": "garden",
  "flower-box": "garden",
  "herb-3": "garden",
  "hanging-planter": "garden",
  wisteria: "garden",
  hedge: "garden",
  ivy: "garden",
  "ivy-2": "garden",
  "ivy-3": "garden",
  fountain: "park",
  gazebo: "park",
  rowboat: "park",
  duck: "park",
  "picnic-table": "park",
  basket: "park",
  blanket: "park",
  "umbrella-red": "beach",
  "umbrella-blue": "beach",
  lifeguard: "beach",
  chaise: "beach",
  rail: "beach",
  dumpster: "yards",
  "fence-chain": "yards",
  "fence-wood": "yards",
  court: "yards",
  bag: "yards",
  "popcorn-cart": "beach",
  "hotdog-cart": "beach",
  "kiosk-market": "beach",
  "kiosk-vendor": "beach",
  "kiosk-booth": "beach",
  cone: "beach",
  carousel: "beach",
  towel: "beach",
  sandcastle: "beach",
};

/**
 * The radius (meters, at scale 1) of the contact pad under a kind: the
 * Performance tier's baked occlusion, so the ground darkens where each piece
 * stands. Kinds left out (hanging, flat or lying pieces, the beach's) get none.
 */
export const PAD_RADIUS: Partial<Record<FurnitureKind, number>> = {
  lamp: 0.75,
  hydrant: 0.7,
  trashcan: 0.85,
  bench: 1.55,
  boardbench: 1.55,
  mailbox: 0.9,
  newsbox: 0.75,
  vending: 1.25,
  meter: 0.5,
  bikerack: 1.1,
  planter: 1.1,
  trafficlight: 0.85,
  "picnic-table": 1.95,
  busstop: 2.25,
  "fare-kiosk": 0.85,
  "ticket-terminal": 1.0,
  dumpster: 2.25,
  utilitypole: 0.85,
  trashbags: 0.85,
  bicycle: 1.1,
};
