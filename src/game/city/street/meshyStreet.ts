// Where the city street props stand (public/models/meshy/street/, drawn by
// src/client/city/street/MeshyStreet.tsx): cobra-head lights along the avenues,
// signals, baskets, stands and carts at the crossings, sheds and bags before
// the tenements, the beach's stands and umbrellas. Pure, so the low-tier
// budget (budget.ts) prices every spot the client will draw. The props whose
// spots come from the facade recipes (roof clutter, water tanks, cornices,
// doors, window units) are listed by the client and priced in its test.
// World coordinates are meters, x east and z south; a spot's yaw is three.js
// rotation about y with the model's front on +z (0 faces south, PI faces north).
import { hash } from "../hash.ts";
import { BUILDINGS, SQUARE_BUS_STOP } from "../layout.ts";
import { POLES } from "./poles.ts";
import { crossings, lightSpots, signalSpot } from "./streetPoles.ts";
import type { Spot } from "./streetPoles.ts";
import { FURNITURE, facingOf } from "./dressing.ts";
import {
  SEAT_BLOCKERS,
  SEAT_MODEL,
  SEATS,
  SHOWER_BLOCKERS,
  SHOWER_MODEL,
  SHOWERS,
} from "../buildings/beachsideDecor.ts";
import { meshyDir } from "./meshyModels.ts";
import type { Vec2 } from "../../core/walk.ts";

export type { Spot };
/** One kind of street prop and every spot it stands at. */
export type Prop = {
  /** The GLB's file stem (a `-lo` twin may exist, see MESHY_TWINS). */
  file: string;
  /** The folder of the GLB when it is not the street's (the models with their own, registered in meshyModels.ts). */
  dir?: string;
  /** Solid footprints the walker meets: a plain slab shows in their place while the model loads or if it fails. */
  footings?: readonly (readonly Vec2[])[];
  /** The model's drawn height in meters (the client fits it to this). */
  height: number;
  spots: readonly Spot[];
  /** Hung on the facades as their chunks build (RealBuildings.facadeProps). */
  live?: "ac" | "escape";
  /** The lift of a live prop's base above its spot (a landing's stair hangs below it). */
  lift?: number;
  /** A color and roughness over the model's own (the bags came out brown). */
  tint?: { color: string; roughness: number };
  /** Draw only the spots within this many meters of the player (many spots). */
  range?: number;
  /** Load the close model only when its street spot is within range. */
  stream?: boolean;
  /** Skip on the low tier (its budget is spent on the walls themselves). */
  highOnly?: boolean;
};

/** How far the low tier draws any prop: the Meshy models run 1.5k to 7k
 * triangles each and the street lights alone have 300 spots, so drawing them
 * all (2.9M triangles at the beach) left SwiftShader under 1 fps. 30 m is what
 * keeps the park gate inside its 235-draw, 290k-triangle caps (budget.test.ts)
 * with every prop priced as its twin. */
export const LOW_RANGE = 30;
/** How far the deck's showers and seats draw on the high tier: each model is 7k triangles and a shower stands every 51 m, so a longer reach spends the budget on them. */
const BEACH_RANGE = 48;
/** The props with a `<file>-lo.glb` twin (art/meshy/street-lo.sh builds one for
 * every model over 700 triangles); a test checks this against the files. */
export const MESHY_TWINS: ReadonlySet<string> = new Set([
  "avika-grill",
  "coffee-cart",
  "kokorec-cart",
  "popcorn-vendor",
  "simit-cart",
  "vietnam-drinks-cart",
  "basketball-hoop",
  "beach-umbrella",
  "bike-dock",
  "box-truck",
  "bus-shelter",
  "cellar-doors",
  "cobra-light",
  "delivery-ebike",
  "dumpster",
  "fire-alarm-box",
  "fire-escape",
  "food-truck",
  "sketchfab-food-truck",
  "panipuri-cart",
  "fruit-stand",
  "halal-cart",
  "hotdog-cart",
  "hotdog-van",
  "icecream-van",
  "lifeguard-stand",
  "litter-basket",
  "mast-signal",
  "newspaper-boxes",
  "newsstand",
  "ny-hotdog-cart",
  "pigeon",
  "rooftop-hvac",
  "satellite-dishes",
  "sidewalk-shed",
  "standpipe",
  "steam-stack",
  "traffic-drum",
  "trash-bags",
  "usps-mailbox",
  "vendor-bakery-case",
  "vendor-bento",
  "vendor-bread-rack",
  "vendor-croissant-tray",
  "vendor-donuts",
  "vendor-fruit-crate",
  "vendor-market-scan",
  "vendor-pepperoni-pizza",
  "vendor-sushi-plates",
  "vendor-vegetable-rack",
  "vendor-cooler",
  "vendor-stool",
  "vendor-table",
  "water-tank",
  "wifi-kiosk",
]);

// Hand-placed replacements of existing decorative vendors. The small
// offsets from the old generated spots keep the wider models on the paving
// and clear of the corner poles, with the vans parallel to the curb.
/** Ground spots from [x, z, yaw] triples (y 0). */
const foodSpots = (
  points: readonly (readonly [number, number, number])[],
): Spot[] => points.map(([x, z, yaw]) => ({ x, y: 0, z, yaw }));

const nyCarts = foodSpots([
  [-52.8, -264.6, 5.11],
  [205.2, -264.6, 5.69],
  [-435.8, -263.1, 0.43],
  [-436.3, 246.9, 3.31],
  [74.7, 246.4, 3.29],
]);
const grills = foodSpots([
  [74.6, 12.1, Math.PI / 2],
  [330.1, 269.1, Math.PI / 2],
  [-311.9, 205.1, Math.PI / 2],
]);
const hotdogVans = foodSpots([
  [-24.6, -8.7, Math.PI / 2],
  [-125.6, -263.7, Math.PI / 2],
  [312.8, -153.6, 0],
]);
const newFoodTrucks = foodSpots([[-305.2, -9.6, 0]]);
const paniPuriCarts = foodSpots([
  [-98, 9.5, Math.PI],
  [-300, -263.5, 0],
]);
const icecreamVans = foodSpots([
  [57.3, -183.1, 0],
  [-247.4, 264.7, -Math.PI / 2],
  [57.3, 231.4, 0],
]);

// A few food displays share the same flat 0.85 m market table. The dishes
// and scan sit on its upper surface, with the player's sidewalk below.
export const MARKET_TABLE_HEIGHT = 0.85;
const dishTables = foodSpots([
  [-17.7, 10.1, 0],
  [148.2, -10.2, 0],
  [289, 266.5, 0],
]);
const sushiTables = foodSpots([
  [72.2, 119.7, Math.PI / 2],
  [100, 10.5, 0],
]);
// Tasting tables near the bread rack and bakery display case.
const tastingTables = foodSpots([
  [-36.7, 10, 0],
  [151.8, -11.5, 0],
]);
const scanTables = foodSpots([
  [177.5, 12, 0],
  [-75, -265, 0],
  [-183.4, 266, 0],
]);
/** Spots for food that sits on the given market tables: each table's spot
 * moved `offset` meters along x, lifted to the tabletop, with a new yaw. */
const tableTop = (
  tables: readonly Spot[],
  offset: number,
  yaw: number,
): Spot[] =>
  tables.map((s) => ({ ...s, x: s.x + offset, y: MARKET_TABLE_HEIGHT, yaw }));

// Smaller vendors and their pavement menu boards bring more local food
// variety to the avenues, park edge, nightlife blocks and beach boardwalk.
const extraFoodProps: readonly Prop[] = [
  {
    file: "kokorec-cart",
    stream: true,
    height: 2.2,
    range: 60,
    spots: foodSpots([
      [103, 12, Math.PI],
      [-70, -265, 0],
      [-180, 267, 0],
    ]),
  },
  {
    file: "vietnam-drinks-cart",
    stream: true,
    height: 2.25,
    range: 60,
    spots: foodSpots([
      [36, -10.5, Math.PI],
      [261, 275, 0],
      [145, -11.5, Math.PI],
    ]),
  },
  {
    file: "simit-cart",
    stream: true,
    height: 1.8,
    range: 50,
    spots: foodSpots([
      [-29.5, 10.5, Math.PI / 2],
      [234, -265.5, Math.PI / 2],
      [-140, 266.5, Math.PI / 2],
    ]),
  },
  {
    file: "coffee-cart",
    stream: true,
    height: 2.3,
    range: 60,
    spots: foodSpots([
      [-24, 10, Math.PI / 2],
      [48, -9.5, Math.PI / 2],
      [0, 266, Math.PI / 2],
    ]),
  },
  {
    file: "popcorn-vendor",
    stream: true,
    height: 1.5,
    range: 50,
    spots: foodSpots([
      [285, 266.5, 0],
      [143, 270.6, 0],
      [-15, -8, Math.PI],
    ]),
  },
  {
    file: "menu-board-1-a",
    stream: true,
    height: 1,
    range: 30,
    spots: foodSpots([
      [-26.5, 10.5, 0],
      [72, -9, Math.PI],
      [200, -265.5, 0],
    ]),
  },
  {
    file: "menu-board-1-b",
    stream: true,
    height: 1,
    range: 30,
    spots: foodSpots([
      [32, -10.5, Math.PI],
      [262.5, 275, 0],
    ]),
  },
  {
    file: "menu-board-2-a",
    stream: true,
    height: 1,
    range: 30,
    spots: foodSpots([
      [101, 12, Math.PI],
      [283.5, 266.5, 0],
    ]),
  },
  {
    file: "menu-board-2-b",
    stream: true,
    height: 1,
    range: 30,
    spots: foodSpots([
      [155.5, -10.5, Math.PI],
      [143.5, 268, 0],
    ]),
  },
  {
    file: "vendor-stool",
    stream: true,
    height: 0.275,
    range: 25,
    spots: foodSpots([
      [34.5, -10.5, 0],
      [33.75, -10.5, 0],
      [259.5, 276.9, 0],
      [260.25, 276.9, 0],
      [143.5, -11.5, 0],
      [143.5, -10.75, 0],
    ]),
  },
  {
    file: "vendor-cooler",
    stream: true,
    height: 0.727,
    range: 25,
    spots: foodSpots([
      [76.5, 12.1, Math.PI / 2],
      [261.8, 274.1, 0],
      [37.3, -10.5, Math.PI],
      [146.9, -11.5, Math.PI],
    ]),
  },
  {
    file: "vendor-produce-crate",
    stream: true,
    height: 0.208,
    range: 25,
    spots: foodSpots([
      [104.5, 12, Math.PI],
      [-138, 266.5, 0],
      [282.4, 266.5, 0],
      [-68.4, -265, 0],
    ]),
  },
  {
    file: "vendor-shallow-crate",
    stream: true,
    height: 0.138,
    range: 25,
    spots: foodSpots([
      [34.5, -9.7, 0],
      [260.65, 274.1, 0],
      [104.5, 11.5, Math.PI],
      [-137.5, 266.5, 0],
    ]),
  },
  {
    file: "vendor-bread-rack",
    stream: true,
    height: 1.1,
    range: 35,
    spots: foodSpots([
      [-32.3, 10, Math.PI / 2],
      [231.6, -265.5, -Math.PI / 2],
      [-142.4, 266.5, Math.PI / 2],
    ]),
  },
  {
    file: "vendor-bakery-case",
    stream: true,
    height: 0.88,
    range: 35,
    spots: foodSpots([
      [-20.8, 10, Math.PI / 2],
      [150, -11.5, -Math.PI / 2],
      [3, 266, Math.PI / 2],
    ]),
  },
  {
    file: "vendor-vegetable-rack",
    stream: true,
    height: 1.15,
    range: 35,
    spots: foodSpots([
      [174, 12, Math.PI / 2],
      [-72.6, -264, -Math.PI / 2],
      [-185.8, 266, Math.PI / 2],
    ]),
  },
  {
    file: "vendor-fruit-crate",
    stream: true,
    height: 0.32,
    range: 25,
    spots: foodSpots([
      [175.5, 12, 0],
      [-71.4, -265, 0],
      [-184.6, 266, 0],
    ]),
  },
  {
    file: "vendor-market-table",
    stream: true,
    height: MARKET_TABLE_HEIGHT,
    range: 30,
    spots: [...dishTables, ...scanTables, ...sushiTables, ...tastingTables],
  },
  {
    file: "vendor-donuts",
    stream: true,
    height: 0.09,
    range: 30,
    spots: tableTop(dishTables, -0.1, 0),
  },
  {
    file: "vendor-bento",
    stream: true,
    height: 0.063,
    range: 30,
    spots: tableTop(dishTables, -0.49, 0),
  },
  {
    file: "vendor-asian-dishes",
    stream: true,
    height: 0.19,
    range: 30,
    spots: tableTop(dishTables, 0.53, 0),
  },
  {
    file: "vendor-pepperoni-pizza",
    stream: true,
    height: 0.03543,
    range: 25,
    spots: tableTop(tastingTables, -0.29, 0),
  },
  {
    file: "vendor-croissant-tray",
    stream: true,
    height: 0.08933,
    range: 25,
    spots: tableTop(tastingTables, 0.28, 0),
  },
  {
    file: "vendor-sushi-plates",
    stream: true,
    height: 0.157,
    range: 30,
    spots: sushiTables.map((spot) => ({ ...spot, y: MARKET_TABLE_HEIGHT })),
  },
  {
    file: "vendor-market-scan",
    stream: true,
    height: 0.14,
    range: 30,
    spots: tableTop(scanTables, 0, Math.PI / 2),
  },
];

/** Keep the older props wherever a new street vendor has not taken its spot:
 * drops any spot within 4 m of a replacement. */
const withoutReplacements = (
  spots: readonly Spot[],
  replacements: readonly Spot[],
) =>
  spots.filter((spot) =>
    replacements.every(
      (next) => Math.hypot(spot.x - next.x, spot.z - next.z) > 4,
    ),
  );

/** Builds every prop and its spots from the road corners, lights, building
 * fronts and furniture. Each spot is picked by a position hash, so the
 * street is the same on every load. */
function props(): Prop[] {
  const xs = crossings();
  const pick = (i: number, salt: number) => hash(i * 7.1, salt);
  const baskets: Spot[] = [];
  const signals: Spot[] = [];
  const newsstands: Spot[] = [];
  const carts: Spot[] = [];
  const shelters: Spot[] = [
    { x: SQUARE_BUS_STOP[0], y: 0, z: SQUARE_BUS_STOP[1] - 1.2, yaw: Math.PI },
  ];
  xs.forEach((c, i) => {
    const [ne, nw, sw, se] = c.corners;
    if (!ne || !nw || !sw || !se) return;
    baskets.push({ ...ne, x: ne.x + 1.2 }, { ...sw, x: sw.x - 1.2 });
    signals.push(signalSpot(nw));
    if (pick(i, 1) < 0.3)
      newsstands.push({
        ...se,
        x: se.x + 2.2,
        z: se.z + 2.2,
        yaw: Math.PI * 1.25,
      });
    if (pick(i, 2) < 0.25)
      carts.push({
        ...ne,
        x: ne.x + 2.6,
        z: ne.z - 1.0,
        yaw: pick(i, 3) * Math.PI * 2,
      });
    if (pick(i, 4) < 0.18)
      shelters.push({ ...sw, x: sw.x - 6, z: sw.z + 1.0, yaw: Math.PI });
  });
  // sidewalk sheds in front of a share of tenement fronts, along the wall
  const sheds: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "downtown" ||
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia"
    )
      return;
    if (hash(i, 9) > 0.07 || b.height < 12) return;
    const bx = b.footprint.map(([x]) => x);
    const bz = b.footprint.map(([, z]) => z);
    const cx = (Math.min(...bx) + Math.max(...bx)) / 2;
    const z1 = Math.max(...bz);
    const z0 = Math.min(...bz);
    // on the avenue-facing wall: a block south of the avenue (center z > 0)
    // gets its shed against its z0 (north) wall, one north of it against its
    // z1 (south) wall
    const south = (z0 + z1) / 2 > 0;
    sheds.push({ x: cx, y: 0, z: south ? z0 - 2.2 : z1 + 2.2, yaw: 0 });
  });
  // dumpsters beside the sheds and at a few corners; standpipes and cellar
  // doors along the fronts of tenement blocks (fronts along x only, where the
  // facing frame is the world's)
  const dumpsters: Spot[] = sheds.map((s) => ({
    ...s,
    x: s.x + 3.2,
    z: s.z + (s.z > 0 ? 0.6 : -0.6),
    yaw: Math.PI / 2,
  }));
  xs.forEach((c, i) => {
    const [, nw] = c.corners;
    if (nw && pick(i, 5) < 0.12)
      dumpsters.push({
        ...nw,
        x: nw.x - 2.5,
        z: nw.z + 2.5,
        yaw: pick(i, 6) * Math.PI,
      });
  });
  const standpipes: Spot[] = [];
  const cellars: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 12) return;
    const out = f.out1;
    if (hash(i, 11) < 0.35)
      standpipes.push({
        x: f.cx + f.w * 0.3,
        y: 0,
        z: f.faceZ + out * 0.55,
        yaw: out > 0 ? 0 : Math.PI,
      });
    if (hash(i, 12) < 0.25)
      cellars.push({
        x: f.cx - f.w * 0.25,
        y: 0,
        z: f.faceZ + out * 1.4,
        yaw: 0,
        flat: true,
      });
  });
  // a few delivery trucks at the curb, along the lights' roads
  const lights = lightSpots();
  const curbside = (l: Spot): Spot => ({
    x: l.x + Math.cos(l.yaw) * -2.6,
    y: 0,
    z: l.z - Math.sin(l.yaw) * -2.6,
    yaw: l.yaw + Math.PI / 2,
  });
  const trucks: Spot[] = lights.filter((_, i) => i % 23 === 7).map(curbside);
  const foodTrucks: Spot[] = lights
    .filter((_, i) => i % 37 === 11)
    .map(curbside);
  // corner furniture at a share of crossings: mailboxes, kiosks, bike docks
  // and racks, fire alarm boxes, e-bikes, pigeons; steam stacks in the road
  const mailboxes: Spot[] = [];
  const halal: Spot[] = [];
  const papers: Spot[] = [];
  const tables: Spot[] = [];
  const kiosks: Spot[] = [];
  const docks: Spot[] = [];
  const racks: Spot[] = [];
  const alarms: Spot[] = [];
  const ebikes: Spot[] = [];
  const pigeons: Spot[] = [];
  const stacks: Spot[] = [];
  xs.forEach((c, i) => {
    const [ne, nw, sw, se] = c.corners;
    if (!ne || !nw || !sw || !se) return;
    if (pick(i, 70) < 0.18) halal.push({ ...nw, x: nw.x - 3.5, z: nw.z - 1.2 });
    if (pick(i, 71) < 0.3)
      papers.push({ ...sw, x: sw.x - 3, z: sw.z + 0.5, yaw: Math.PI });
    if (pick(i, 72) < 0.14)
      tables.push({ ...se, x: se.x + 1.5, z: se.z + 4.5, yaw: Math.PI * 0.5 });
    if (pick(i, 22) < 0.3)
      mailboxes.push({ ...se, x: se.x + 1.0, z: se.z + 0.6 });
    if (pick(i, 23) < 0.2) kiosks.push({ ...ne, x: ne.x + 4, yaw: 0 });
    if (pick(i, 24) < 0.12)
      docks.push({ ...sw, x: sw.x - 6, z: sw.z + 0.3, yaw: 0 });
    if (pick(i, 25) < 0.4)
      racks.push({ ...nw, x: nw.x - 4, z: nw.z - 0.5, yaw: 0 });
    if (pick(i, 29) < 0.2) alarms.push({ ...ne, x: ne.x + 2.5, z: ne.z - 2.5 });
    if (pick(i, 27) < 0.35)
      ebikes.push({
        ...se,
        x: se.x + 0.5,
        z: se.z + 3.5,
        yaw: pick(i, 30) * 6.3,
      });
    if (pick(i, 28) < 0.5) {
      const n = 3 + Math.floor(pick(i, 31) * 3);
      for (let k = 0; k < n; k++)
        pigeons.push({
          x: ne.x + 1.5 + pick(i, 40 + k) * 3,
          y: 0,
          z: ne.z - 1 - pick(i, 50 + k) * 3,
          yaw: pick(i, 60 + k) * 6.3,
        });
    }
    if (pick(i, 20) < 0.1)
      stacks.push({ x: c.x + 5.5, y: -0.14, z: c.z + 16, yaw: 0 });
  });
  // garbage bags at the curb in front of tenement blocks, pigeons at them
  const bags: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground" ||
      b.neighborhood === "downtown"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 10 || hash(i, 21) > 0.4) return;
    const x = f.cx - f.w * 0.4;
    const z = f.faceZ + f.out1 * 3.2;
    bags.push({ x, y: 0, z, yaw: hash(i, 32) * 6.3 });
    pigeons.push({ x: x + 1.2, y: 0, z: z - 0.8, yaw: hash(i, 33) * 6.3 });
  });
  // construction clutter with each sidewalk shed
  const drums: Spot[] = [];
  const barriers: Spot[] = [];
  for (const s of sheds) {
    const out = s.z > 0 ? 1 : -1;
    drums.push(
      { ...s, x: s.x - 4.5, z: s.z + out * 1.6 },
      { ...s, x: s.x + 5.2, z: s.z + out * 1.9 },
    );
    barriers.push({ ...s, x: s.x - 6.5, z: s.z + out * 2.4, yaw: 0 });
  }
  // fruit stands along a share of shop fronts (fronts along x)
  const fruit: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      !b.door ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 14 || hash(i, 35) > 0.07) return;
    fruit.push({
      x: f.cx + f.w * 0.3,
      y: 0,
      z: f.faceZ + f.out1 * 1.3,
      yaw: f.out1 > 0 ? 0 : Math.PI,
    });
  });
  // a bus stop sign beside every shelter
  const stopSigns: Spot[] = shelters.map((s) => ({ ...s, x: s.x + 3.2 }));
  // suburbia: a mailbox at the curb and a driveway hoop at a share of houses
  const postBoxes: Spot[] = [];
  const hoops: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (b.neighborhood !== "suburbia") return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0) return;
    const out = f.out1;
    postBoxes.push({
      x: f.cx + f.w * 0.35,
      y: 0,
      z: f.faceZ + out * 4.5,
      yaw: out > 0 ? Math.PI : 0,
    });
    if (hash(i, 34) < 0.3)
      hoops.push({
        x: f.cx - f.w * 0.45,
        y: 0,
        z: f.faceZ + out * 2.5,
        yaw: out > 0 ? Math.PI : 0,
      });
  });
  // the beach: the kit's lifeguard stands and umbrellas (boardwalk.ts) are
  // hidden in CityFurniture and drawn here from the same spots
  const beach = (kinds: string[]): Spot[] =>
    FURNITURE.filter((s) => kinds.includes(s.kind)).map((s) => ({
      x: s.x,
      y: (s.y ?? 0.14) - 0.14,
      z: s.z,
      yaw: s.yaw,
    }));
  // Beachside's Meshy conch showers by the beach accesses and shell seats
  // beside the deck benches (beachsideDecor.ts); spots are drawn within
  // BEACH_RANGE only (the deck runs 860 m, and each model is 7k triangles)
  const onDeck = (s: { x: number; z: number; yaw: number }): Spot => ({
    ...s,
    y: 0,
  });
  return [
    {
      file: "beachside-conch-shower",
      dir: `/models/${meshyDir("beachside-conch-shower")}`,
      height: SHOWER_MODEL.height,
      spots: SHOWERS.map(onDeck),
      range: BEACH_RANGE,
      footings: SHOWER_BLOCKERS,
    },
    {
      file: "beachside-shell-seat",
      dir: `/models/${meshyDir("beachside-shell-seat")}`,
      height: SEAT_MODEL.height,
      spots: SEATS.map(onDeck),
      range: BEACH_RANGE,
      footings: SEAT_BLOCKERS,
    },
    { file: "steam-stack", height: 6, spots: stacks },
    {
      file: "trash-bags",
      height: 1.1,
      spots: bags,
      highOnly: true,
      tint: { color: "#2a2a2c", roughness: 0.35 },
    },
    { file: "usps-mailbox", height: 1.3, spots: mailboxes },
    { file: "wifi-kiosk", height: 2.9, spots: kiosks },
    { file: "bike-dock", height: 1.1, spots: docks },
    // construction and alarm clutter is high-tier only: a draw call apiece for little
    { file: "traffic-drum", height: 1.1, spots: drums, highOnly: true },
    { file: "jersey-barrier", height: 0.8, spots: barriers, highOnly: true },
    // the street-level odds and ends (racks, bags, e-bikes, standpipes, cellar doors)
    // are high-tier only: the low tier's draw calls go to what reads from afar
    { file: "bike-rack", height: 0.85, spots: racks, highOnly: true },
    { file: "fire-alarm-box", height: 1.6, spots: alarms, highOnly: true },
    { file: "delivery-ebike", height: 1.15, spots: ebikes, highOnly: true },
    // pigeons are a high-tier garnish: a draw call each for a few pixels
    { file: "pigeon", height: 0.3, spots: pigeons, highOnly: true },
    { file: "post-mailbox", height: 1.2, spots: postBoxes },
    { file: "basketball-hoop", height: 3.3, spots: hoops },
    {
      file: "food-truck",
      height: 3.2,
      spots: withoutReplacements(foodTrucks, [
        ...hotdogVans,
        ...icecreamVans,
        ...newFoodTrucks,
      ]),
    },
    {
      file: "sketchfab-food-truck",
      stream: true,
      height: 3.4,
      spots: newFoodTrucks,
      range: 60,
    },
    {
      file: "panipuri-cart",
      stream: true,
      height: 2.25,
      spots: paniPuriCarts,
      range: 45,
    },
    {
      file: "hotdog-van",
      stream: true,
      height: 3.2,
      spots: hotdogVans,
      range: 60,
    },
    {
      file: "icecream-van",
      stream: true,
      height: 3.5,
      spots: icecreamVans,
      range: 60,
    },
    { file: "lifeguard-stand", height: 3.0, spots: beach(["lifeguard"]) },
    {
      file: "beach-umbrella",
      height: 2.2,
      spots: beach(["umbrella-red", "umbrella-blue"]),
    },
    { file: "cobra-light", height: 9, spots: lights },
    { file: "dumpster", height: 1.35, spots: dumpsters },
    { file: "standpipe", height: 0.95, spots: standpipes, highOnly: true },
    { file: "cellar-doors", height: 1.8, spots: cellars, highOnly: true },
    { file: "box-truck", height: 3.4, spots: trucks },
    { file: "mast-signal", height: 6, spots: signals },
    { file: "litter-basket", height: 1.05, spots: baskets },
    { file: "newsstand", height: 2.6, spots: newsstands },
    {
      file: "hotdog-cart",
      height: 2.3,
      spots: withoutReplacements(carts, nyCarts),
    },
    {
      file: "ny-hotdog-cart",
      stream: true,
      height: 2.3,
      spots: nyCarts,
      range: 60,
    },
    { file: "bus-shelter", height: 2.7, spots: shelters },
    { file: "sidewalk-shed", height: 4.2, spots: sheds },
    { file: "halal-cart", height: 2.4, spots: halal },
    { file: "fruit-stand", height: 2.3, spots: fruit },
    { file: "newspaper-boxes", height: 1.2, spots: papers },
    {
      file: "vendor-table",
      height: 2.2,
      spots: withoutReplacements(tables, grills),
    },
    {
      file: "avika-grill",
      stream: true,
      height: 2.3,
      spots: grills,
      range: 60,
    },
    ...extraFoodProps,
    { file: "bus-stop-sign", height: 3.2, spots: stopSigns },
    // the side streets' utility poles (poles.ts; Wires.tsx hangs the lines)
    {
      file: "utility-pole",
      height: 11,
      spots: POLES.map((p) => ({ ...p, y: 0 })),
      lift: -0.14,
      highOnly: true,
    },
  ];
}

/** Every prop whose spots come from the layout alone. */
export const STREET_PROPS: readonly Prop[] = props();
