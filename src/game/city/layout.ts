// The city's data: the road graph, sidewalks, building footprints, walkable
// surfaces, blockers and street props for every neighborhood (Downtown and
// Nightlife Row at the core; Little Manila, Chinatown and Koreatown, the Arts
// District, Uptown, Suburbia and Beachside around it, CITY_BOUNDS in all).
// Pure data; the renderer (plan.ts, src/client/city/) and the walk rules
// (core/walk.ts via CITY_AREA) both read it. Axis-aligned throughout, so every
// surface is a rectangle that the cell grid (cells.ts) can clip. Coordinates
// are meters in the city's x (east) / z (south) plane.
import { byTier } from "../core/age.ts";
import type { WalkArea } from "../core/areaTypes.ts";
import { FOOD_STOREFRONTS } from "../food/storefronts.ts";
import {
  WALK_INS,
  cityPoint,
  pointOutFrom,
  walkInFor,
} from "./buildings/walkIns.ts";
import { ROOM_WAYPOINTS } from "../roomWaypoints.ts";
import { TRANSIT_MACHINE_BLOCKERS } from "./traffic/transit.ts";
import { FOOD_BLOCKERS } from "./street/vendors.ts";
import { BEACHSIDE_DECOR_BLOCKERS } from "./buildings/beachsideDecor.ts";
import { DECOR_BLOCKERS } from "./street/meshyDecor.ts";
import { MARKET, MARKET_BLOCKERS } from "./events/nightMarket.ts";
import {
  LITTLE_MANILA_PLAZA,
  PLAZA_POLE_BLOCKERS,
} from "./events/littleManilaPlaza.ts";
import { DOG_PARK_BLOCKERS } from "./park/dogPark.ts";
import { MARKET_BLOCKERS as FARMERS_BLOCKERS } from "./events/farmersMarket.ts";
import { GAS_BLOCKERS, GAS_SURFACES } from "./traffic/gasStations.ts";
import type { Spawn } from "../core/roomTypes.ts";
import type {
  Neighborhood,
  RoadNode,
  RoadEdge,
  BuildingStyle,
  Door,
  Building,
  Surface,
  PropKind,
  Prop,
} from "./buildings/buildingTypes.ts";
export type {
  Neighborhood,
  RoadNode,
  RoadEdge,
  BuildingStyle,
  Building,
  Surface,
  PropKind,
  Prop,
};
import { LIFT, SKYLARK_DOOR } from "../venues/nightlife/rooftop.ts";
import {
  SPAWN as SUGAR_RUSH_SPAWN,
  SUGAR_RUSH_DOOR,
} from "../venues/dining/sugarRush.ts";
import {
  ARCADE_DOOR,
  SPAWN as ARCADE_SPAWN,
} from "../venues/nightlife/arcadeBar.ts";
import { CATWALK_DOOR, SPAWN as CATWALK_SPAWN } from "../events/catwalk.ts";
import {
  LINKS_DOOR,
  SPAWN as LINKS_SPAWN,
} from "../venues/water/lagoonLinks.ts";
import * as DOME from "../venues/outdoors/dome.ts";
import * as GALLERIA from "../venues/outdoors/galleria.ts";
import * as RINK from "../venues/outdoors/rollerRink.ts";
import * as SKATEPARK from "../venues/outdoors/skatepark.ts";
import {
  BOARDWALK_BLOCKERS,
  boardwalkShops,
  deckGaps,
  DECK,
  SHOP_Z1,
} from "./buildings/boardwalk.ts";
import {
  PARK,
  PARK_BLOCKERS,
  PARK_LAWNS,
  PARK_PATHS,
  parkLamps,
  parkTrees,
} from "./park/park.ts";
import { INFILL_BUILDINGS } from "./buildings/infill.generated.ts";
import * as MARINA from "../venues/water/marina.ts";
import * as COURTSIDE from "../venues/outdoors/courtside.ts";
import * as COVE from "../venues/water/mermaidCove.ts";
import * as OPEN_WATER from "../venues/water/openWater.ts";
import * as MUSEUM from "../venues/outdoors/museum.ts";
import * as SALON from "../venues/dining/salon.ts";
import { ORBIT_DOOR, SPAWN as ORBIT_SPAWN } from "../venues/nightlife/orbit.ts";
import { PHOTON_DOOR, SPAWN as PHOTON_SPAWN } from "../minigames/laserTag.ts";
import { MARKET_DOOR, SPAWN as MARKET_SPAWN } from "../venues/dining/market.ts";
import { SPLAT_DOOR, SPAWN as SPLAT_SPAWN } from "../minigames/paintball.ts";
import {
  STUDIO_DOOR,
  SPAWN as STUDIO_SPAWN,
} from "../venues/outdoors/studio.ts";
import * as ZOO from "../venues/outdoors/zoo.ts";
import * as MOTORS from "../venues/dining/dealership.ts";
import * as HORN from "../venues/nightlife/jazzClub.ts";
import * as VAULT from "../venues/dining/vinylVault.ts";
import * as BACK from "../venues/nightlife/backRoom.ts";
import * as TIKI from "../venues/nightlife/tikiBar.ts";
import * as THRIFT from "../venues/dining/thriftTemple.ts";
import * as LAB from "../venues/dining/espressoLab.ts";
import * as ROOF from "../minigames/hotelRooftop.ts";
import * as BOOKS from "../venues/dining/bookshop.ts";
import * as SUCRE from "../venues/dining/patisserie.ts";
import * as PETAL from "../venues/dining/floristShop.ts";
import * as G44 from "../venues/outdoors/gallery.ts";
import * as SURF from "../venues/water/surfShack.ts";
import * as SKEE from "../venues/water/boardwalkArcade.ts";
import * as DRIVE from "../venues/outdoors/driveIn.ts";
import * as CELLAR from "../venues/nightlife/wineBar.ts";
import * as REWIND from "../venues/dining/videoStore.ts";
import * as FARM from "../venues/outdoors/farm.ts";
import * as FOREST from "../venues/outdoors/forest.ts";
import * as GARDEN from "../venues/outdoors/garden.ts";
import {
  GREEN_HAZE_DOOR,
  SPAWN as GREEN_HAZE_SPAWN,
} from "../venues/nightlife/greenHaze.ts";
import * as GRIDIRON from "../minigames/gridiron.ts";
import * as RANGE from "../minigames/drivingRange.ts";
import * as GYM from "../venues/outdoors/gym.ts";
import * as BOXING from "../fight/boxingGym.ts";
import * as STADIUM from "../venues/outdoors/stadium.ts";
import {
  LA_NOCHE_DOOR,
  LA_NOCHE_LOT,
  SPAWN as LA_NOCHE_SPAWN,
} from "../venues/nightlife/laNoche.ts";
import {
  BOWLING_DOOR,
  SPAWN as BOWLING_SPAWN,
} from "../venues/outdoors/bowlingAlley.ts";
import { KARAOKE_DOOR, SPAWN as KARAOKE_SPAWN } from "../karaoke/karaoke.ts";
import {
  ALLEY,
  SPAWN as WAREHOUSE_SPAWN,
  WAREHOUSE_DOOR,
} from "../venues/nightlife/warehouse.ts";
import type { Vec2 } from "../core/walk.ts";

/** Beachside runs south of the old city edge to the water. */
const SOUTH_EDGE = 384;
/** Little Manila runs west of Downtown along the avenue. */
export const WEST_EDGE = -448;
/** Little Manila's cross street. */
export const MANILA_X = -320;
/** Chinatown and Koreatown run east of Nightlife Row along the avenue. */
export const EAST_EDGE = 448;
/** Chinatown and Koreatown's cross street (x, m). */
export const ASIA_X = 320;
/** The Arts District runs north of Downtown to Gallery Row and beyond. */
const NORTH_EDGE = -320;
/** Gallery Row, the Arts District's east-west street (z, m). */
export const GALLERY_Z = -256;
/** Sidewalk width, outside the kerb. */
export const SIDEWALK = 4;

/** The city's outer rectangle, corner order NW, NE, SE, SW; cells.ts counts
 * its grid from the first corner. */
export const CITY_BOUNDS: readonly Vec2[] = [
  [WEST_EDGE, NORTH_EDGE],
  [EAST_EDGE, NORTH_EDGE],
  [EAST_EDGE, SOUTH_EDGE],
  [WEST_EDGE, SOUTH_EDGE],
];

// Beachside, south of the old city: the Shore Boulevard runs east-west at
// SHORE_Z with the two cross streets coming down to it; south of its
// sidewalk the boardwalk, then the sand, then the water from WATER_Z.
export const SHORE_Z = 256;

/** Courier contact phones sit on the sidewalk, with their pickup in the lane. */
export const COURIER_PHONES = [
  {
    label: "Gallery Row phone",
    model: "classic-phone",
    at: [-110, GALLERY_Z + 8],
    road: [-110, GALLERY_Z + 3],
    yaw: Math.PI,
  },
  {
    label: "Marina phone",
    model: "modern-phone",
    at: [-120, SHORE_Z - 9],
    road: [-120, SHORE_Z - 3],
    yaw: 0,
  },
] as const;
/** Half the footprint (m) of a courier phone's blocker. */
export const COURIER_PHONE_HALF = 0.65;
// The Fairground, south-east between the avenue's old edge and Shore
// Boulevard: its gates stand on a forecourt along the boulevard's north side.
/** The forecourt's z (m): just north of Shore Boulevard's curb. */
export const FAIR_FORECOURT_Z = 239;
/** The boardwalk's z span (m), straight from the deck. */
export const BOARDWALK = { z0: DECK.z0, z1: DECK.z1 };
/** Where the water begins (z, m), south of the sand. */
export const WATER_Z = 340;
/** Downtown Plaza, the city square between the avenue and the arcade: a
 * tiered fountain in the middle, benches round it facing in, and a bus
 * stop on the avenue side whose board is the city map. */
export const FOUNTAIN = { x: 0, z: 29, r: 3.6 } as const;
/** Seat height (m) of the plaza benches. */
export const SQUARE_BENCH_HEIGHT = 0.49;
/** Six benches ringed round the fountain, each yawed to face it. */
export const SQUARE_BENCHES: readonly { at: Vec2; yaw: number }[] = [
  0, 1, 2, 3, 4, 5,
].map((i) => {
  // round the fountain, leaving gaps on the avenue and arcade axes
  const a = ((i + 0.5) / 6) * Math.PI * 2;
  const r = FOUNTAIN.r + 3.2;
  return {
    at: [FOUNTAIN.x + Math.sin(a) * r, FOUNTAIN.z + Math.cos(a) * r],
    // facing the fountain: (sin yaw, cos yaw) points at it
    yaw: a + Math.PI,
  };
});
/** The plaza's bus stop on the avenue side (x, z in m). */
export const SQUARE_BUS_STOP: Vec2 = [-30, 15.5];

/** Things on the sand: bonfires ringed by log seats, a volleyball net. */
export const BONFIRES: readonly Vec2[] = [
  [-150, 312],
  [-30, 318],
  [130, 310],
  [-330, 314],
  [330, 316],
];
/** The beach net: its center, half its width, and each side's depth. */
export const VOLLEYBALL = { x: 70, z: 312, half: 5, depth: 7 };
/** The pier: planks from the sand out over the water, wider at its head.
 * `x` is its center line, `half` its half width, `end` the z (m) of its tip
 * and `head` the half width of the T-shaped head. */
export const PIER = { x: 24, half: 3, end: 378, head: 9 };
export { PARK };

/** Road graph junctions and ends (x, z in m); edges name them by id. */
export const ROAD_NODES: readonly RoadNode[] = [
  { id: "west", position: [-192, 0] },
  { id: "a-mid", position: [-64, 0] },
  { id: "b-mid", position: [64, 0] },
  { id: "east", position: [192, 0] },
  { id: "a-north", position: [-64, -192] },
  { id: "a-south", position: [-64, 192] },
  { id: "b-north", position: [64, -192] },
  { id: "b-south", position: [64, 192] },
  { id: "shore-w", position: [-192, SHORE_Z] },
  { id: "arts-w", position: [-192, GALLERY_Z] },
  { id: "a-arts", position: [-64, GALLERY_Z] },
  { id: "b-arts", position: [64, GALLERY_Z] },
  { id: "arts-e", position: [192, GALLERY_Z] },
  { id: "asia-mid", position: [ASIA_X, 0] },
  { id: "asia-e", position: [EAST_EDGE, 0] },
  { id: "asia-north", position: [ASIA_X, -192] },
  { id: "asia-south", position: [ASIA_X, 192] },
  { id: "up-mid", position: [ASIA_X, GALLERY_Z] },
  { id: "up-e", position: [EAST_EDGE, GALLERY_Z] },
  { id: "sub-mid", position: [MANILA_X, GALLERY_Z] },
  { id: "sub-w", position: [WEST_EDGE, GALLERY_Z] },
  { id: "shore-far-w", position: [WEST_EDGE, SHORE_Z] },
  { id: "m-shore", position: [MANILA_X, SHORE_Z] },
  { id: "asia-shore", position: [ASIA_X, SHORE_Z] },
  { id: "shore-far-e", position: [EAST_EDGE, SHORE_Z] },
  { id: "manila-w", position: [WEST_EDGE, 0] },
  { id: "m-mid", position: [MANILA_X, 0] },
  { id: "m-north", position: [MANILA_X, -192] },
  { id: "m-south", position: [MANILA_X, 192] },
  { id: "a-shore", position: [-64, SHORE_Z] },
  { id: "b-shore", position: [64, SHORE_Z] },
  { id: "shore-e", position: [192, SHORE_Z] },
];

/** The road graph's segments between nodes: Main Avenue and its extensions
 * run east-west, cross streets north-south. `width` is the road's width in
 * meters, `lanes` the lane count and `speedLimit` m/s for traffic. */
export const ROAD_EDGES: readonly RoadEdge[] = [
  { from: "west", to: "a-mid", width: 14, lanes: 2, speedLimit: 13 },
  { from: "a-mid", to: "b-mid", width: 14, lanes: 2, speedLimit: 13 },
  { from: "b-mid", to: "east", width: 14, lanes: 2, speedLimit: 13 },
  { from: "a-north", to: "a-mid", width: 10, lanes: 1, speedLimit: 9 },
  { from: "a-mid", to: "a-south", width: 10, lanes: 1, speedLimit: 9 },
  { from: "b-north", to: "b-mid", width: 10, lanes: 1, speedLimit: 9 },
  { from: "b-mid", to: "b-south", width: 10, lanes: 1, speedLimit: 9 },
  // Arts District: the cross streets run north to Gallery Row
  { from: "a-arts", to: "a-north", width: 10, lanes: 1, speedLimit: 9 },
  { from: "b-arts", to: "b-north", width: 10, lanes: 1, speedLimit: 9 },
  { from: "arts-w", to: "a-arts", width: 12, lanes: 2, speedLimit: 10 },
  { from: "a-arts", to: "b-arts", width: 12, lanes: 2, speedLimit: 10 },
  { from: "b-arts", to: "arts-e", width: 12, lanes: 2, speedLimit: 10 },
  // Chinatown and Koreatown: the avenue carries on east past Nightlife Row
  { from: "east", to: "asia-mid", width: 14, lanes: 2, speedLimit: 11 },
  { from: "asia-mid", to: "asia-e", width: 14, lanes: 2, speedLimit: 11 },
  { from: "asia-north", to: "asia-mid", width: 10, lanes: 1, speedLimit: 9 },
  { from: "asia-mid", to: "asia-south", width: 10, lanes: 1, speedLimit: 9 },
  // Uptown: Gallery Row carries on east as Park Avenue, and the Chinatown
  // street runs north to meet it
  { from: "arts-e", to: "up-mid", width: 12, lanes: 2, speedLimit: 10 },
  { from: "up-mid", to: "up-e", width: 12, lanes: 2, speedLimit: 10 },
  { from: "up-mid", to: "asia-north", width: 10, lanes: 1, speedLimit: 9 },
  // Suburbia: Gallery Row carries on west as Maple Drive, and Little
  // Manila's street runs north to meet it
  { from: "sub-w", to: "sub-mid", width: 10, lanes: 1, speedLimit: 9 },
  { from: "sub-mid", to: "arts-w", width: 10, lanes: 1, speedLimit: 9 },
  { from: "sub-mid", to: "m-north", width: 10, lanes: 1, speedLimit: 9 },
  // the coast: Shore Boulevard runs the city's whole width, and the
  // Little Manila and Chinatown streets run down to it
  { from: "shore-far-w", to: "m-shore", width: 14, lanes: 2, speedLimit: 11 },
  { from: "m-shore", to: "shore-w", width: 14, lanes: 2, speedLimit: 11 },
  { from: "shore-e", to: "asia-shore", width: 14, lanes: 2, speedLimit: 11 },
  {
    from: "asia-shore",
    to: "shore-far-e",
    width: 14,
    lanes: 2,
    speedLimit: 11,
  },
  { from: "m-south", to: "m-shore", width: 10, lanes: 1, speedLimit: 9 },
  { from: "asia-south", to: "asia-shore", width: 10, lanes: 1, speedLimit: 9 },
  // Little Manila: the avenue carries on west, crossed by its own street
  { from: "manila-w", to: "m-mid", width: 14, lanes: 2, speedLimit: 11 },
  { from: "m-mid", to: "west", width: 14, lanes: 2, speedLimit: 11 },
  { from: "m-north", to: "m-mid", width: 10, lanes: 1, speedLimit: 9 },
  { from: "m-mid", to: "m-south", width: 10, lanes: 1, speedLimit: 9 },
  // Beachside: the cross streets run on down to Shore Boulevard
  { from: "a-south", to: "a-shore", width: 10, lanes: 1, speedLimit: 9 },
  { from: "b-south", to: "b-shore", width: 10, lanes: 1, speedLimit: 9 },
  { from: "shore-w", to: "a-shore", width: 14, lanes: 2, speedLimit: 11 },
  { from: "a-shore", to: "b-shore", width: 14, lanes: 2, speedLimit: 11 },
  { from: "b-shore", to: "shore-e", width: 14, lanes: 2, speedLimit: 11 },
];

/** The four corners of an axis-aligned rectangle, clockwise from (x0, z0). */
export function rect(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The position of the road node `id`; throws on an unknown id, since every
 * edge and surface here names nodes by literal ids. */
function nodeAt(id: string): Vec2 {
  const node = ROAD_NODES.find((n) => n.id === id);
  if (!node) throw new Error(`unknown road node ${id}`);
  return node.position;
}

/** The asphalt of one road edge, a rectangle along its centerline. */
export function roadRect(edge: RoadEdge): Vec2[] {
  const [ax, az] = nodeAt(edge.from);
  const [bx, bz] = nodeAt(edge.to);
  const h = edge.width / 2;
  if (az === bz) {
    return rect(Math.min(ax, bx), az - h, Math.max(ax, bx), az + h);
  }
  return rect(ax - h, Math.min(az, bz), ax + h, Math.max(az, bz));
}

/** The two sidewalks beside one road edge, outside the kerb. */
export function sidewalkRects(edge: RoadEdge): Vec2[][] {
  const [ax, az] = nodeAt(edge.from);
  const [bx, bz] = nodeAt(edge.to);
  const h = edge.width / 2;
  if (az === bz) {
    const x0 = Math.min(ax, bx);
    const x1 = Math.max(ax, bx);
    return [
      rect(x0, az + h, x1, az + h + SIDEWALK),
      rect(x0, az - h - SIDEWALK, x1, az - h),
    ];
  }
  const z0 = Math.min(az, bz);
  const z1 = Math.max(az, bz);
  return [
    rect(ax + h, z0, ax + h + SIDEWALK, z1),
    rect(ax - h - SIDEWALK, z0, ax - h, z1),
  ];
}

// The Nightlife Row forecourts sit between the avenue sidewalk and the club
// fronts, so the doors have somewhere to stand.
const SQUARE = rect(-50, 11, 50, 44);
const FORECOURT_SOUTH = rect(73, 11, 192, 14);
const FORECOURT_NORTH = rect(73, -14, 192, -11);
// Bassline Alley: back from the south forecourt between the club blocks,
// to the warehouse's steel door and the karaoke loft's side
const BASSLINE_ALLEY = rect(ALLEY.x0, ALLEY.z0, ALLEY.x1, ALLEY.z1);

// Suburbia, along Maple Drive: pastel two-storey houses behind front lawns,
// a 2000s strip mall, the supermarket, a drive-in diner and the high school.
// Each row is one lot: `x` is its center, `w` its width along the street and
// `h` the building height (m). `north` picks the side of Gallery Row (north
// is -z); every lot is 30 m deep, starting 10 m from the street's centerline
// (just past the sidewalk).
const SUBURB_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  north: boolean;
  color: string;
  sign?: { text: string; color: string };
  style: BuildingStyle;
  /** Houses sit back behind a lawn; shops come up to the sidewalk. */
  house?: boolean;
  door?: Door;
}[] = [
  {
    x: -436,
    w: 14,
    h: 8,
    north: false,
    color: "#ffd6e0",
    style: "deck",
    house: true,
  },
  {
    x: -416,
    w: 14,
    h: 8,
    north: false,
    color: "#c1fba4",
    style: "deck",
    house: true,
  },
  {
    x: -396,
    w: 14,
    h: 9,
    north: false,
    color: "#a0c4ff",
    style: "deck",
    house: true,
  },
  {
    x: -374,
    w: 16,
    h: 8,
    north: false,
    color: "#fdffb6",
    style: "deck",
    house: true,
  },
  {
    x: -352,
    w: 14,
    h: 8,
    north: false,
    color: "#ffc6ff",
    style: "deck",
    house: true,
  },
  {
    x: -282,
    w: 30,
    h: 10,
    north: false,
    color: "#ffadad",
    sign: { text: "STRIP MALL", color: "#4fe3ff" },
    style: "storefront",
    // Glow Bowl, the bowling alley at the back of the mall
    door: {
      position: BOWLING_DOOR.position,
      radius: 1.5,
      label: "Into Glow Bowl",
      target: "bowling",
      targetSpawn: { position: BOWLING_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -246,
    w: 34,
    h: 12,
    north: false,
    color: "#caffbf",
    sign: { text: "SUPERMARKET", color: "#ff2f9a" },
    style: "warehouse",
  },
  {
    x: -210,
    w: 22,
    h: 8,
    north: false,
    color: "#ffd166",
    sign: { text: "STARLITE DRIVE-IN", color: "#ff2f9a" },
    style: "storefront",
    door: {
      position: DRIVE.DRIVE_IN_DOOR.position,
      radius: 2,
      label: "Into the Starlite Drive-In",
      target: "drive-in",
      targetSpawn: { position: DRIVE.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: FARM.FARM_GATE_DOOR.position[0],
    w: 4,
    h: 8,
    north: true,
    color: "#52b788",
    sign: { text: "SUNNY ACRES", color: "#ffd166" },
    style: "gate",
    door: {
      position: FARM.FARM_GATE_DOOR.position,
      radius: 1.8,
      label: "Into Sunny Acres Farm",
      target: "farm",
      targetSpawn: { position: FARM.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: FOREST.FOREST_GATE_DOOR.position[0],
    w: 4,
    h: 8,
    north: true,
    color: "#2d6a4f",
    sign: { text: "FOREST TRAIL", color: "#b7e4c7" },
    style: "gate",
    door: {
      position: FOREST.FOREST_GATE_DOOR.position,
      radius: 1.8,
      label: "Into the Larkspur Forest Trail",
      target: "forest",
      targetSpawn: { position: FOREST.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -432,
    w: 18,
    h: 9,
    north: true,
    color: "#bdb2ff",
    style: "deck",
    house: true,
  },
  {
    x: -408,
    w: 16,
    h: 8,
    north: true,
    color: "#ffd6a5",
    style: "deck",
    house: true,
  },
  {
    x: -384,
    w: 18,
    h: 9,
    north: true,
    color: "#9bf6ff",
    style: "deck",
    house: true,
  },
  {
    x: -358,
    w: 16,
    h: 8,
    north: true,
    color: "#fffffc",
    style: "deck",
    house: true,
  },
  {
    x: GARDEN.GARDEN_GATE_DOOR.position[0],
    w: 4,
    h: 8,
    north: true,
    color: "#52b788",
    sign: { text: "COMMUNITY GARDEN", color: "#ffd166" },
    style: "gate",
    door: {
      position: GARDEN.GARDEN_GATE_DOOR.position,
      radius: 1.8,
      label: "Into Community Garden",
      target: "garden",
      targetSpawn: { position: GARDEN.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -270,
    w: 60,
    h: 14,
    north: true,
    color: "#e5989b",
    sign: { text: "HIGH SCHOOL", color: "#ffd166" },
    style: "brick",
  },
  {
    x: -216,
    w: 22,
    h: 10,
    north: true,
    color: "#b5838d",
    sign: { text: "REWIND VIDEO", color: "#4fe3ff" },
    style: "storefront",
    door: {
      position: REWIND.REWIND_DOOR.position,
      radius: 1.5,
      label: "Into Rewind Video",
      target: "video-store",
      targetSpawn: { position: REWIND.SPAWN, yaw: Math.PI },
    },
  },
];

// front lawns: houses stand 9 m back from the sidewalk behind one; `back`
// pushes a house's footprint away from Gallery Row by that much
const SUBURB_BUILDINGS: readonly Building[] = SUBURB_FRONT.map(
  (b, i): Building => {
    const back = b.house ? 9 : 0;
    return {
      id: `suburb-${i}`,
      neighborhood: "suburbia",
      footprint: b.north
        ? rect(
            b.x - b.w / 2,
            GALLERY_Z - 40 - back,
            b.x + b.w / 2,
            GALLERY_Z - 10 - back,
          )
        : rect(
            b.x - b.w / 2,
            GALLERY_Z + 10 + back,
            b.x + b.w / 2,
            GALLERY_Z + 40 + back,
          ),
      height: b.h,
      style: b.style,
      color: b.color,
      ...(b.sign ? { sign: b.sign } : {}),
      ...(b.door ? { door: b.door } : {}),
    };
  },
);

/** The front lawns of the Suburbia houses: the 9 m strip between sidewalk and
 * house, 1 m wider than the house on each side. */
export const SUBURB_LAWNS: readonly Surface[] = SUBURB_FRONT.filter(
  (b) => b.house,
).map((b): Surface => ({
  kind: "lawn",
  polygon: b.north
    ? rect(b.x - b.w / 2 - 1, GALLERY_Z - 19, b.x + b.w / 2 + 1, GALLERY_Z - 10)
    : rect(
        b.x - b.w / 2 - 1,
        GALLERY_Z + 10,
        b.x + b.w / 2 + 1,
        GALLERY_Z + 19,
      ),
}));

// x of each north-south street; each has two edges, so dedupe.
const CROSS_STREETS = [
  ...new Set(
    ROAD_EDGES.filter((e) => nodeAt(e.from)[0] === nodeAt(e.to)[0]).map(
      (e) => nodeAt(e.from)[0],
    ),
  ),
];

function nearCross(x: number): boolean {
  return CROSS_STREETS.some((cx) => Math.abs(x - cx) < 11);
}

/** The boardwalk's storefronts, clear of the cross streets and the pier's approach. */
const BOARDWALK_SHOPS = boardwalkShops(
  (x) => nearCross(x) || Math.abs(x - PIER.x) < 12,
);

// Palm Court, the lane behind Beachside's beach front (the motels' lots are below)
/** Palm Court's z span (m): 37 to 49 m north of Shore Boulevard's centerline. */
export const PALM_COURT = { z0: SHORE_Z - 49, z1: SHORE_Z - 37 };
/** Palm Court's runs: from x0 to x1. */
export const PALM_COURT_RUNS: readonly (readonly [number, number])[] = [
  [-196, -95],
  [-57, 57],
  [84, 184],
];
/** Every walkable or drawn ground surface (roads, sidewalks, squares, lawns,
 * boardwalk, sand), all axis-aligned rectangles (see `rect`). */
export const CITY_SURFACES: readonly Surface[] = [
  // gas station forecourts, off the cross streets
  ...GAS_SURFACES.map((polygon): Surface => ({ kind: "square", polygon })),
  ...ROAD_EDGES.map((edge): Surface => ({
    kind: "road",
    polygon: roadRect(edge),
  })),
  ...ROAD_EDGES.flatMap((edge) =>
    sidewalkRects(edge).map((polygon): Surface => ({
      kind: "sidewalk",
      polygon,
    })),
  ),
  { kind: "square", polygon: SQUARE },
  { kind: "sidewalk", polygon: FORECOURT_SOUTH },
  { kind: "sidewalk", polygon: FORECOURT_NORTH },
  // A paved court in front of the boxing gym and the alley connecting it to
  // the avenue between the speakeasy and Skylark.
  { kind: "sidewalk", polygon: rect(136, -70, 176, -60) },
  { kind: "sidewalk", polygon: rect(166, -60, 168, -14) },
  { kind: "sidewalk", polygon: BASSLINE_ALLEY },
  // Palm Court: the lane behind Beachside's beach front, with sidewalks
  ...PALM_COURT_RUNS.flatMap(([x0, x1]): Surface[] => [
    { kind: "road", polygon: rect(x0, PALM_COURT.z0, x1, PALM_COURT.z1) },
    {
      kind: "sidewalk",
      polygon: rect(x0, PALM_COURT.z0 - 2, x1, PALM_COURT.z0),
    },
    {
      kind: "sidewalk",
      polygon: rect(x0, PALM_COURT.z1, x1, PALM_COURT.z1 + 2),
    },
  ]),
  // the Splash Zone gate's forecourt, off Shore Boulevard's north sidewalk
  { kind: "sidewalk", polygon: rect(-91, SHORE_Z - 13, -77, SHORE_Z - 11) },
  // up to the skatepark's gate
  {
    kind: "sidewalk",
    polygon: rect(
      SKATEPARK.SKATEPARK_DOOR.position[0] - 3,
      SHORE_Z - 13,
      SKATEPARK.SKATEPARK_DOOR.position[0] + 3,
      SHORE_Z - 11,
    ),
  },
  // up to the Roller Disco's doors
  {
    kind: "sidewalk",
    polygon: rect(
      RINK.RINK_DOOR.position[0] - 3,
      SHORE_Z - 13,
      RINK.RINK_DOOR.position[0] + 3,
      SHORE_Z - 11,
    ),
  },
  // up to the Galleria's doors
  {
    kind: "sidewalk",
    polygon: rect(
      GALLERIA.GALLERIA_DOOR.position[0] - 4,
      SHORE_Z - 13,
      GALLERIA.GALLERIA_DOOR.position[0] + 4,
      SHORE_Z - 11,
    ),
  },
  // up to Lagoon Links' gate
  { kind: "sidewalk", polygon: rect(-131, SHORE_Z - 13, -125, SHORE_Z - 11) },
  // the Aquarium's forecourt, up to its doors from Park Avenue's sidewalk
  { kind: "sidewalk", polygon: rect(228, GALLERY_Z + 10, 248, GALLERY_Z + 12) },
  // the Chinatown and Koreatown night market, off the cross street
  {
    kind: "square",
    polygon: rect(MARKET.x0, MARKET.z0, MARKET.x1, MARKET.z1),
  },
  // Little Manila plaza and performance nook, flush with the south sidewalk
  {
    kind: "square",
    polygon: rect(
      LITTLE_MANILA_PLAZA.x0,
      LITTLE_MANILA_PLAZA.z0,
      LITTLE_MANILA_PLAZA.x1,
      LITTLE_MANILA_PLAZA.z1,
    ),
  },
  // the Fairground forecourt, either side of the Chinatown street
  { kind: "sidewalk", polygon: rect(200, FAIR_FORECOURT_Z, 310, SHORE_Z - 11) },
  { kind: "sidewalk", polygon: rect(330, FAIR_FORECOURT_Z, 440, SHORE_Z - 11) },
  {
    kind: "boardwalk",
    polygon: rect(WEST_EDGE, SHOP_Z1, EAST_EDGE, BOARDWALK.z1),
  },
  // the deck between the storefronts, down from the sidewalk
  ...deckGaps(BOARDWALK_SHOPS, WEST_EDGE, EAST_EDGE).map((g): Surface => ({
    kind: "boardwalk",
    polygon: rect(g.x0, DECK.z0, g.x1, SHOP_Z1),
  })),
  { kind: "sand", polygon: rect(WEST_EDGE, BOARDWALK.z1, EAST_EDGE, WATER_Z) },
  // the park's lawn, round the Ice Rink lodge in its north-east corner
  ...PARK_LAWNS.map((b): Surface => ({
    kind: "lawn",
    polygon: rect(b.x0, b.z0, b.x1, b.z1),
  })),
  ...PARK_PATHS.map((b): Surface => ({
    kind: "sidewalk",
    polygon: rect(b.x0, b.z0, b.x1, b.z1),
  })),
  ...SUBURB_LAWNS,
  {
    kind: "boardwalk",
    polygon: rect(
      PIER.x - PIER.half,
      WATER_Z,
      PIER.x + PIER.half,
      PIER.end - 10,
    ),
  },
  {
    kind: "boardwalk",
    polygon: rect(
      PIER.x - PIER.head,
      PIER.end - 10,
      PIER.x + PIER.head,
      PIER.end,
    ),
  },
];

/** Where a new game starts: in the square, facing south (yaw 0 looks +z),
 * with no door in trigger range. */
export const CITY_SPAWN: Spawn = { position: [8, 12], yaw: 0 };

const VELVET_DOOR: Door = {
  position: [112, -12.5],
  radius: 2,
  label: "Into the Velvet Room",
  target: "velvet-room",
  // The Velvet Room's own arrival point; see rooms.ts.
  targetSpawn: { position: [0.9, 1.6], yaw: 0.25 },
};

// Nightlife Row's south forecourt: the Pulse door opens onto the sidewalk.
const PULSE_DOOR: Door = {
  position: [113, 12.5],
  radius: 2,
  label: "Into Pulse",
  target: "pulse",
  // Pulse's own arrival point; see rooms.ts
  targetSpawn: { position: [0, 2.6], yaw: Math.PI },
};

// The Skylark's lift lobby, at the east end of the Back Room's block; the
// bar itself is on the roof (see rooftop.ts).
const SKYLARK_CITY_DOOR: Door = {
  position: SKYLARK_DOOR.position,
  radius: 2,
  label: "Up to the Skylark",
  target: "rooftop-bar",
  targetSpawn: { position: LIFT.spawn, yaw: Math.PI },
};

// The Karaoke Loft's stair door, across the alley from Bassline's.
const KARAOKE_CITY_DOOR: Door = {
  position: KARAOKE_DOOR.position,
  radius: 2,
  label: "Up to the Karaoke Loft",
  target: "karaoke",
  targetSpawn: { position: KARAOKE_SPAWN, yaw: Math.PI },
};

// Bassline's steel door, halfway down the alley behind Sugar Rush.
const WAREHOUSE_CITY_DOOR: Door = {
  position: WAREHOUSE_DOOR.position,
  radius: 2,
  label: "Into Bassline",
  target: "warehouse",
  targetSpawn: { position: WAREHOUSE_SPAWN, yaw: Math.PI },
};

// Sugar Rush opens onto the south sidewalk, two doors east of Pulse.
const SUGAR_RUSH_CITY_DOOR: Door = {
  position: SUGAR_RUSH_DOOR.position,
  radius: 2,
  label: "Into Sugar Rush",
  target: "sugar-rush",
  targetSpawn: { position: SUGAR_RUSH_SPAWN, yaw: Math.PI },
};

const VIOLET_HOUR_DOOR: Door = {
  position: [130, -12.5],
  radius: 2,
  label: "Into The Violet Hour",
  target: "violet-hour",
  // The Violet Hour's own arrival point; see rooms.ts
  targetSpawn: { position: [0, 2.6], yaw: Math.PI },
};

// The apartment door is on the Glass Tower's avenue face; the jail sits on a
// free lot west of the arcade square.
const APARTMENT_DOOR: Door = {
  position: [-165, 12.5],
  radius: 2,
  label: "Up to your apartment",
  target: "apartment",
  // The apartment's own arrival point; see rooms.ts
  targetSpawn: { position: [0, 1.8], yaw: Math.PI },
};

const JAIL_DOOR: Door = {
  position: [-86, 12.5],
  radius: 2,
  label: "Into City Jail",
  target: "jail",
  // The jail's own arrival point; see rooms.ts
  targetSpawn: { position: [0, 2.6], yaw: Math.PI },
};

const PRECINCT_DOOR: Door = {
  position: [-88, -14],
  radius: 2,
  label: "Into the Precinct",
  target: "precinct",
  // the precinct's own arrival point; see rooms.ts
  targetSpawn: { position: [0, 2.6], yaw: Math.PI },
};

// The Aquarium's door, on a strip of pavement between Park Avenue's south
// sidewalk and its glass front; see rooms.ts for where the exit lands.
const AQUARIUM_CITY_DOOR: Door = {
  position: [238, GALLERY_Z + 11.4],
  radius: 2,
  label: "Into the Aquarium",
  target: "aquarium",
  targetSpawn: { position: [0, 5.2], yaw: Math.PI },
};

// The Ice Rink's lodge door, on the park lawn; see rooms.ts for its exit.
const ICE_RINK_CITY_DOOR: Door = {
  position: [287, -289.5],
  radius: 2,
  label: "Into the Ice Rink",
  target: "ice-rink",
  targetSpawn: { position: [0, 6.2], yaw: Math.PI },
};

const CARNIVAL_DOOR: Door = {
  position: [256, FAIR_FORECOURT_Z + 1.5],
  radius: 2,
  label: "Into the Night Carnival",
  target: "amusement-park",
  // the park's arrival point; see rooms.ts
  targetSpawn: { position: [0, 4.6], yaw: Math.PI },
};

const SPEEDWAY_DOOR: Door = {
  position: [384, FAIR_FORECOURT_Z + 1.5],
  radius: 2,
  label: "Into the Speedway",
  target: "speedway",
  // the Speedway's arrival point; see rooms.ts
  targetSpawn: { position: [-8, 0], yaw: Math.PI / 2 },
};

// The Splash Zone gate stands on Shore Boulevard in Beachside, between the
// Sunset Motel and the cross street, on its own strip of forecourt.
const SPLASH_DOOR: Door = {
  position: [-84, SHORE_Z - 11.6],
  radius: 2,
  label: "Into the Splash Zone",
  target: "water-park",
  // the water park's arrival point; see rooms.ts
  targetSpawn: { position: [6.5, 2.5], yaw: -2.4 },
};

// Beachside, along the north side of Shore Boulevard: pastel houses and
// beach shops facing the water. Each row is one lot: `x` is its center, `w`
// its width along the boulevard and `h` the building height (m).
const BEACH_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  color: string;
  sign?: { text: string; color: string };
  style?: BuildingStyle;
  door?: Door;
}[] = [
  { x: -176, w: 18, h: 9, color: "#ffb3c7" },
  {
    x: -152,
    w: 20,
    h: 11,
    color: "#bfe8ff",
    sign: { text: "SWELL SURF CO.", color: "#3fe0d0" },
    style: "storefront",
    door: {
      position: SURF.SURF_DOOR.position,
      radius: 2,
      label: "Into Swell Surf Co.",
      target: "surf-shack",
      targetSpawn: { position: SURF.SPAWN, yaw: Math.PI },
    },
  },
  {
    // Lagoon Links, the mini golf course out on the sand behind
    x: -128,
    w: 18,
    h: 8,
    color: "#fff0a8",
    sign: { text: "LAGOON LINKS", color: "#3fe0d0" },
    style: "gate",
    door: {
      position: LINKS_DOOR.position,
      radius: 1.5,
      label: "Into Lagoon Links",
      target: "mini-golf",
      targetSpawn: { position: LINKS_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -104,
    w: 22,
    h: 13,
    color: "#c9b3ff",
    sign: { text: "SUNSET MOTEL", color: "#ff8a3d" },
    style: "brick",
  },
  {
    x: -40,
    w: 18,
    h: 9,
    color: "#a8f0d0",
    sign: { text: "SHAVE ICE", color: "#ff6ac8" },
    style: "storefront",
  },
  { x: -16, w: 18, h: 10, color: "#ffc9a8" },
  {
    x: 16,
    w: 22,
    h: 12,
    color: "#ff9ec2",
    sign: { text: "COCONUT GROVE", color: "#ffb02e" },
    style: "storefront",
    door: {
      position: TIKI.TIKI_DOOR.position,
      radius: 2,
      label: "Into the Coconut Grove",
      target: "tiki-bar",
      targetSpawn: { position: TIKI.SPAWN, yaw: Math.PI },
    },
  },
  {
    // Starboard Marina's gate, east of the pier
    x: MARINA.MARINA_DOOR.position[0],
    w: 16,
    h: 9,
    color: "#b3e5ff",
    sign: { text: "STARBOARD MARINA", color: "#3fe0d0" },
    style: "gate",
    door: {
      position: MARINA.MARINA_DOOR.position,
      radius: 1.5,
      label: "Into Starboard Marina",
      target: "marina",
      targetSpawn: { position: MARINA.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: 96,
    w: 24,
    h: 14,
    color: "#d9b3ff",
    sign: { text: "BOARDWALK ARCADE", color: "#4fe3ff" },
    style: "billboard",
    door: {
      position: SKEE.ARCADE_DOOR.position,
      radius: 2,
      label: "Into the Boardwalk Arcade",
      target: "boardwalk-arcade",
      targetSpawn: { position: SKEE.SPAWN, yaw: Math.PI },
    },
  },
  {
    // Seaside Swim's gate: wade in, swim out, and dive at the buoy
    x: OPEN_WATER.WATER_DOOR.position[0],
    w: 18,
    h: 9,
    color: "#fff3c9",
    sign: { text: "SEASIDE SWIM", color: "#3fd6ff" },
    style: "gate",
    door: {
      position: OPEN_WATER.WATER_DOOR.position,
      radius: 1.5,
      label: "Into Seaside Swim",
      target: "open-water",
      targetSpawn: { position: OPEN_WATER.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: 148,
    w: 18,
    h: 11,
    color: "#ffb3b3",
    sign: { text: "SWIMWEAR", color: "#ff2f9a" },
    style: "storefront",
  },
  {
    // Mermaid Cove's gate, out at the boulevard's east end
    x: COVE.COVE_DOOR.position[0],
    w: 16,
    h: 9,
    color: "#b3ffd9",
    sign: { text: "MERMAID COVE", color: "#ff4fb3" },
    style: "gate",
    door: {
      position: COVE.COVE_DOOR.position,
      radius: 1.5,
      label: "Into Mermaid Cove",
      target: "mermaid-cove",
      targetSpawn: { position: COVE.SPAWN, yaw: Math.PI },
    },
  },
];

// Beachside, one block back from the boardwalk: pastel motels and beach
// cottages along Palm Court, a lane behind the beach front. They face south
// onto it; near the player each lot is a pastel box. The runs keep clear of the two
// cross streets (x = -64 and 64), the Splash Zone gate and the food stalls' strips (x -81 to
// -74 and 74 to 81).
const MOTEL_Z0 = SHORE_Z - 72;
/** A motel block's depth, its height (two floors and a parapet) and the room
 * kept at one end for its stair, meters. */
export const MOTEL_DEPTH = 7;
export const MOTEL_HEIGHT = 7.2;
export const MOTEL_STAIR = 4.2;
const MOTEL_PASTELS = [
  "#ffd6e0",
  "#c1fba4",
  "#a0e7e5",
  "#fdffb6",
  "#ffc6ff",
  "#bde0fe",
  "#ffdac1",
];
/** The neon names over the motels' lots, in BEACH_BACK order. */
export const MOTEL_NAMES: readonly string[] = [
  "SEA BREEZE",
  "CORAL COVE",
  "SANDPIPER",
  "SURF & STAY",
  "LAGOON INN",
  "PALM COURT",
  "SEAGULL",
  "DOLPHIN INN",
  "TIDE POOL",
  "SUNRISE",
  "STARFISH",
  "SHORE LEAVE",
];
/** The numbers on the motel doors, for the label atlas. */
export const MOTEL_DOOR_NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8"];
/** The motel signs' vacancy panels, for the label atlas. */
export const MOTEL_PANEL_TEXTS = ["VACANCY", "NO VACANCY"] as const;
const BEACH_BACK: readonly { x: number; w: number }[] = [
  { x: -184, w: 18 },
  { x: -162, w: 20 },
  { x: -139, w: 18 },
  { x: -114, w: 22 },
  { x: -44, w: 20 },
  { x: -20, w: 18 },
  { x: 4, w: 22 },
  { x: 30, w: 20 },
  { x: 98, w: 22 },
  { x: 122, w: 18 },
  { x: 146, w: 20 },
  { x: 170, w: 18 },
];

// Little Manila, both sides of the avenue west of Downtown: bakeries,
// canteens, karaoke and a sari-sari store under parol lanterns.
// Rows are lots like SUBURB_FRONT's, but 24 m deep starting 14 m from the
// avenue's centerline (MANILA_BUILDINGS).
const MANILA_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  north: boolean;
  color: string;
  sign: { text: string; color: string };
  style: BuildingStyle;
  /** A venue's street door: its building takes the venue's id. */
  venue?: { id: string; door: Door };
}[] = [
  {
    x: -432,
    w: 20,
    h: 12,
    north: false,
    color: "#ffd166",
    sign: { text: "PANADERYA", color: "#ff8a3d" },
    style: "storefront",
  },
  {
    x: -406,
    w: 24,
    h: 16,
    north: false,
    color: "#ff6b8b",
    sign: { text: "KARAOKE GABI", color: "#4fe3ff" },
    style: "club",
  },
  {
    x: -378,
    w: 22,
    h: 10,
    north: false,
    color: "#7fd1ae",
    sign: { text: "SARI-SARI", color: "#ffe066" },
    style: "storefront",
  },
  {
    // grown 12 m (3 m west, 9 m east) to take the two shops the El's stairs
    // displaced from the block across the cross street (districts.ts)
    x: -347,
    w: 34,
    h: 13,
    north: false,
    color: "#c39bd3",
    sign: { text: "TURO-TURO", color: "#ff2f9a" },
    style: "storefront",
  },
  {
    x: -290,
    w: 24,
    h: 14,
    north: false,
    color: "#f7a072",
    sign: { text: "LECHON MANOK", color: "#ffd166" },
    style: "storefront",
  },
  {
    x: -262,
    w: 22,
    h: 18,
    north: false,
    color: "#9bd1f7",
    sign: { text: "MUSEO", color: "#ffd166" },
    style: "brick",
    venue: {
      id: "museum",
      door: {
        position: MUSEUM.MUSEUM_DOOR.position,
        radius: 2,
        label: "Into the Museo ng Little Manila",
        target: "museum",
        targetSpawn: { position: MUSEUM.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: -230,
    w: 26,
    h: 11,
    north: false,
    color: "#ffb3c7",
    sign: { text: "HALO-HALO", color: "#9b5cff" },
    style: "storefront",
  },
  {
    x: -432,
    w: 20,
    h: 14,
    north: true,
    color: "#a8e6cf",
    sign: { text: "SIOPAO", color: "#ff6b8b" },
    style: "storefront",
  },
  {
    x: -404,
    w: 26,
    h: 20,
    north: true,
    color: "#ffaaa5",
    sign: { text: "BARANGAY HALL", color: "#ffd166" },
    style: "brick",
  },
  {
    x: -374,
    w: 22,
    h: 12,
    north: true,
    color: "#dcedc1",
    sign: { text: "UBE & CO", color: "#9b5cff" },
    style: "storefront",
  },
  {
    x: -348,
    w: 18,
    h: 10,
    north: true,
    color: "#ffd3b6",
    sign: { text: "PALENGKE", color: "#3fe0d0" },
    style: "warehouse",
  },
  {
    x: -292,
    w: 22,
    h: 16,
    north: true,
    color: "#bdb2ff",
    sign: { text: "TITA'S KITCHEN", color: "#ff8a3d" },
    style: "storefront",
  },
  {
    x: -264,
    w: 22,
    h: 12,
    north: true,
    color: "#ffc6ff",
    sign: { text: "BIBINGKA", color: "#ffe066" },
    style: "storefront",
  },
  {
    x: -232,
    w: 26,
    h: 22,
    north: true,
    color: "#caffbf",
    sign: { text: "PADALA", color: "#4fe3ff" },
    style: "tower",
  },
];

// The Arts District: warehouses and studios either side of Gallery Row,
// painted fronts for the murals, record and thrift shops, the tattoo studio
// and the techno warehouse club.
// Rows are lots like SUBURB_FRONT's (`x` center, `w` width, `h` height in m,
// `north` the side of Gallery Row), 30 to 40 m deep.
const ARTS_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  north: boolean;
  color: string;
  sign?: { text: string; color: string };
  style: BuildingStyle;
  door?: Door;
}[] = [
  {
    x: -170,
    w: 30,
    h: 16,
    north: false,
    color: "#ff6b6b",
    sign: { text: "VINYL VAULT", color: "#ffe066" },
    style: "warehouse",
    // the record shop
    door: {
      position: VAULT.VAULT_DOOR.position,
      radius: 1.5,
      label: "Into Vinyl Vault",
      target: "vinyl-vault",
      targetSpawn: { position: VAULT.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -132,
    w: 30,
    h: 22,
    north: false,
    color: "#4ecdc4",
    sign: { text: "PLAYER 2", color: "#7dff6b" },
    style: "warehouse",
    // Player 2, the arcade bar
    door: {
      position: ARCADE_DOOR.position,
      radius: 1.5,
      label: "Into Player 2",
      target: "arcade-bar",
      targetSpawn: { position: ARCADE_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -96,
    w: 26,
    h: 14,
    north: false,
    color: "#ffe066",
    sign: { text: "THRIFT TEMPLE", color: "#ff2f9a" },
    style: "brick",
    door: {
      position: THRIFT.THRIFT_DOOR.position,
      radius: 1.5,
      label: "Into Thrift Temple",
      target: "thrift-temple",
      targetSpawn: { position: THRIFT.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -32,
    w: 28,
    h: 12,
    north: false,
    color: "#c77dff",
    sign: { text: "ESPRESSO LAB", color: "#ffd166" },
    style: "storefront",
    door: {
      position: LAB.ESPRESSO_DOOR.position,
      radius: 1.5,
      label: "Into Espresso Lab",
      target: "espresso-lab",
      targetSpawn: { position: LAB.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: CATWALK_DOOR.position[0],
    w: 24,
    h: 18,
    north: false,
    color: "#ff9f1c",
    sign: { text: "THE CATWALK", color: "#ff4fb3" },
    style: "warehouse",
    // the Catwalk, the fashion house's runway
    door: {
      position: CATWALK_DOOR.position,
      radius: 1.5,
      label: "Into the Catwalk",
      target: "catwalk",
      targetSpawn: { position: CATWALK_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: 36,
    w: 28,
    h: 14,
    north: false,
    color: "#2ec4b6",
    sign: { text: "GALLERY 44", color: "#ffffff" },
    style: "glass",
    door: {
      position: G44.GALLERY_DOOR.position,
      radius: 1.5,
      label: "Into Gallery 44",
      target: "gallery",
      targetSpawn: { position: G44.SPAWN, yaw: Math.PI },
    },
  },
  {
    x: 104,
    w: 40,
    h: 24,
    north: false,
    color: "#3a0ca3",
    sign: { text: "ORBIT 9", color: "#9b7bff" },
    style: "club",
    // the space-station club
    door: {
      position: ORBIT_DOOR.position,
      radius: 1.8,
      label: "Into Orbit 9",
      target: "orbit",
      targetSpawn: { position: ORBIT_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: GREEN_HAZE_DOOR.position[0],
    w: 30,
    h: 16,
    north: false,
    color: "#2d6a4f",
    sign: { text: "GREEN HAZE 18+", color: "#7dff6b" },
    style: "warehouse",
    // the 18+ lounge: age.ts keeps it shut until the age check ships
    door: {
      position: GREEN_HAZE_DOOR.position,
      radius: 1.5,
      label: "Into Green Haze (18+)",
      target: "green-haze",
      targetSpawn: { position: GREEN_HAZE_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -168,
    w: 32,
    h: 20,
    north: true,
    color: "#b5179e",
    sign: { text: "LOFT STUDIOS", color: "#ffe066" },
    style: "brick",
    // a rehearsal loft of instruments to play
    door: {
      position: STUDIO_DOOR.position,
      radius: 2,
      label: "Into Loft Studios",
      target: "music-studio",
      targetSpawn: { position: STUDIO_SPAWN, yaw: Math.PI },
    },
  },
  {
    x: -126,
    w: 26,
    h: 12,
    north: true,
    color: "#90be6d",
    sign: { text: "INK & NEEDLE", color: "#ff2f9a" },
    style: "storefront",
    door: {
      position: SALON.PARLOR.door.position,
      radius: 2,
      label: "Into Ink & Needle",
      target: "piercing",
      targetSpawn: { position: SALON.PARLOR.spawn, yaw: Math.PI },
    },
  },
  {
    x: -90,
    w: 22,
    h: 10,
    north: true,
    color: "#f9c74f",
    sign: { text: "ZINE SHOP", color: "#3fe0d0" },
    style: "storefront",
  },
  {
    x: SALON.SALON.door.position[0],
    w: 30,
    h: 14,
    north: true,
    color: "#ffd1e8",
    sign: { text: "THE BLOWOUT BAR", color: "#ff4fb3" },
    style: "glass",
    door: {
      position: SALON.SALON.door.position,
      radius: 2,
      label: "Into the Blowout Bar",
      target: "salon",
      targetSpawn: { position: SALON.SALON.spawn, yaw: Math.PI },
    },
  },
  {
    x: 10,
    w: 26,
    h: 14,
    north: true,
    color: "#f94144",
    sign: { text: "PRINT HOUSE", color: "#ffffff" },
    style: "warehouse",
  },
  {
    x: 100,
    w: 30,
    h: 18,
    north: true,
    color: "#43aa8b",
    sign: { text: "CLAY DAY", color: "#ffd166" },
    style: "brick",
    door: {
      position: [100, -266.5],
      radius: 1.5,
      label: "Into Clay Day",
      target: "pottery",
      targetSpawn: { position: [0, 3.4], yaw: Math.PI },
    },
  },
  {
    x: 150,
    w: 34,
    h: 14,
    north: true,
    color: "#3a0ca3",
    sign: { text: "PHOTON ZONE", color: "#4fe3ff" },
    style: "warehouse",
    // laser tag in the old flea market hall
    door: {
      position: PHOTON_DOOR.position,
      radius: 2,
      label: "Into Photon Zone",
      target: "laser-tag",
      targetSpawn: { position: PHOTON_SPAWN, yaw: Math.PI },
    },
  },
];

const ARTS_BUILDINGS: readonly Building[] = ARTS_FRONT.map(
  (b, i): Building => ({
    id: `arts-${i}`,
    neighborhood: "arts-district",
    // Gallery Row's sidewalks end 10 m from its centerline
    footprint: b.north
      ? rect(b.x - b.w / 2, GALLERY_Z - 42, b.x + b.w / 2, GALLERY_Z - 12)
      : rect(b.x - b.w / 2, GALLERY_Z + 12, b.x + b.w / 2, GALLERY_Z + 52),
    height: b.h,
    style: b.style,
    color: b.color,
    ...(b.sign ? { sign: b.sign } : {}),
    ...(b.door ? { door: b.door } : {}),
  }),
);

// Chinatown (west of its cross street) and Koreatown (east of it), both
// sides of the avenue: dim sum, hot pot, noodles, a tea house and a night
// market hall; KBBQ, a K-pop shop, a noraebang, fried chicken and a soju
// bar. Ids match the dialogue's "chinatown-koreatown" neighborhood.
const ASIA_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  north: boolean;
  color: string;
  sign: { text: string; color: string };
  style: BuildingStyle;
}[] = [
  {
    x: 214,
    w: 24,
    h: 14,
    north: false,
    color: "#c1121f",
    sign: { text: "DIM SUM PALACE", color: "#ffd166" },
    style: "storefront",
  },
  {
    x: 242,
    w: 22,
    h: 18,
    north: false,
    color: "#9d0208",
    sign: { text: "HOT POT", color: "#ffe066" },
    style: "brick",
  },
  {
    x: 268,
    w: 20,
    h: 12,
    north: false,
    color: "#e85d04",
    sign: { text: "NOODLE BAR", color: "#ffffff" },
    style: "storefront",
  },
  {
    x: 296,
    w: 22,
    h: 10,
    north: false,
    color: "#d00000",
    sign: { text: "NIGHT MARKET", color: "#ffd166" },
    style: "warehouse",
  },
  {
    x: 344,
    w: 24,
    h: 16,
    north: false,
    color: "#7209b7",
    sign: { text: "K-BBQ HOUSE", color: "#4fe3ff" },
    style: "storefront",
  },
  {
    x: 372,
    w: 22,
    h: 20,
    north: false,
    color: "#f72585",
    sign: { text: "NORAEBANG", color: "#ffe066" },
    style: "club",
  },
  {
    x: 400,
    w: 24,
    h: 12,
    north: false,
    color: "#4361ee",
    sign: { text: byTier("SOJU BAR", "SODA BAR"), color: "#ff2f9a" },
    style: "storefront",
  },
  {
    x: 430,
    w: 22,
    h: 14,
    north: false,
    color: "#3a0ca3",
    sign: { text: "HANBOK", color: "#ffd6ff" },
    style: "storefront",
  },
  {
    x: 214,
    w: 24,
    h: 22,
    north: true,
    color: "#ae2012",
    sign: { text: "JADE TEA HOUSE", color: "#95d5b2" },
    style: "brick",
  },
  {
    x: 242,
    w: 22,
    h: 12,
    north: true,
    color: "#bb3e03",
    sign: { text: "BAKERY", color: "#ffe066" },
    style: "storefront",
  },
  {
    x: 268,
    w: 20,
    h: 16,
    north: true,
    color: "#9b2226",
    sign: { text: "HERBS & TEA", color: "#ffd166" },
    style: "storefront",
  },
  {
    x: 296,
    w: 22,
    h: 26,
    north: true,
    color: "#ca6702",
    sign: { text: "ASIAN MARKET", color: "#ffffff" },
    style: "tower",
  },
  {
    x: 344,
    w: 24,
    h: 14,
    north: true,
    color: "#b5179e",
    sign: { text: "K-POP STORE", color: "#4fe3ff" },
    style: "billboard",
  },
  {
    x: 372,
    w: 22,
    h: 12,
    north: true,
    color: "#560bad",
    sign: { text: "FRIED CHICKEN", color: "#ffd166" },
    style: "storefront",
  },
  {
    x: 400,
    w: 24,
    h: 18,
    north: true,
    color: "#480ca8",
    sign: { text: "SKIN CARE", color: "#ffc8dd" },
    style: "glass",
  },
  {
    x: 430,
    w: 22,
    h: 12,
    north: true,
    color: "#4895ef",
    sign: { text: "BINGSU", color: "#ffffff" },
    style: "storefront",
  },
];

const ASIA_BUILDINGS: readonly Building[] = ASIA_FRONT.map(
  (b, i): Building => ({
    id: `asia-${i}`,
    neighborhood: "chinatown-koreatown",
    footprint: b.north
      ? rect(b.x - b.w / 2, -38, b.x + b.w / 2, -14)
      : rect(b.x - b.w / 2, 14, b.x + b.w / 2, 38),
    height: b.h,
    style: b.style,
    color: b.color,
    sign: b.sign,
  }),
);

// Uptown, along Park Avenue: brownstones, wine bars, a patisserie, a
// bistro and a tasting-menu restaurant; the park on its north side.
const UPTOWN_FRONT: readonly {
  x: number;
  w: number;
  h: number;
  north: boolean;
  color: string;
  sign?: { text: string; color: string };
  style: BuildingStyle;
  /** A venue's street door: its building takes the venue's id. */
  venue?: { id: string; door: Door };
}[] = [
  {
    x: 214,
    w: 20,
    h: 16,
    north: false,
    color: "#8d5b4c",
    sign: { text: "CELLAR 214", color: "#ffd6a5" },
    style: "brick",
    venue: {
      id: "wine-bar",
      door: {
        position: CELLAR.WINE_DOOR.position,
        radius: 2,
        label: "Down to Cellar 214",
        target: "wine-bar",
        targetSpawn: { position: CELLAR.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 238,
    w: 20,
    h: 18,
    north: false,
    color: "#1d4e89",
    sign: { text: "AQUARIUM", color: "#4fe3ff" },
    style: "glass",
    venue: { id: "aquarium", door: AQUARIUM_CITY_DOOR },
  },
  {
    x: 262,
    w: 20,
    h: 16,
    north: false,
    color: "#7b4b3a",
    sign: { text: "SUCRE", color: "#ffc8dd" },
    style: "brick",
    venue: {
      id: "patisserie",
      door: {
        position: SUCRE.PATISSERIE_DOOR.position,
        radius: 2,
        label: "Into Sucre",
        target: "patisserie",
        targetSpawn: { position: SUCRE.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 290,
    w: 22,
    h: 20,
    north: false,
    color: "#9c6644",
    sign: { text: "PETAL & STEM", color: "#ffb3d1" },
    style: "brick",
    venue: {
      id: "florist",
      door: {
        position: PETAL.FLORIST_DOOR.position,
        radius: 2,
        label: "Into Petal & Stem",
        target: "florist",
        targetSpawn: { position: PETAL.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 351,
    w: 22,
    h: 14,
    north: false,
    color: "#6d597a",
    sign: { text: "BISTRO", color: "#ffe066" },
    style: "storefront",
  },
  {
    x: ZOO.ZOO_DOOR.position[0],
    w: 22,
    h: 10,
    north: false,
    color: "#2d6a4f",
    sign: { text: "DAYDAZE ZOO", color: "#7dff6b" },
    style: "gate",
    venue: {
      id: "zoo",
      door: {
        position: ZOO.ZOO_DOOR.position,
        radius: 1.5,
        label: "Into the Daydaze Zoo",
        target: "zoo",
        targetSpawn: { position: ZOO.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 402,
    w: 24,
    h: 18,
    north: false,
    color: "#b56576",
    sign: { text: "TASTING ROOM", color: "#ffd6a5" },
    style: "glass",
  },
  {
    x: MOTORS.MOTORS_DOOR.position[0],
    w: 26,
    h: 14,
    north: false,
    color: "#e8e8f4",
    sign: { text: "DAYDAZE MOTORS", color: "#4fe3ff" },
    style: "glass",
    venue: {
      id: "dealership",
      door: {
        position: MOTORS.MOTORS_DOOR.position,
        radius: 1.5,
        label: "Into Daydaze Motors",
        target: "dealership",
        targetSpawn: { position: MOTORS.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 351,
    w: 22,
    h: 20,
    north: true,
    color: "#9a8c98",
    sign: { text: "DOG-EAR BOOKS", color: "#ffffff" },
    style: "brick",
    venue: {
      id: "bookshop",
      door: {
        position: BOOKS.BOOKSHOP_DOOR.position,
        radius: 2,
        label: "Into Dog-Ear Books",
        target: "bookshop",
        targetSpawn: { position: BOOKS.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: COURTSIDE.COURTSIDE_DOOR.position[0],
    w: 22,
    h: 16,
    north: true,
    color: "#e9f5db",
    sign: { text: "COURTSIDE CLUB", color: "#c6ff4f" },
    style: "glass",
    venue: {
      id: "courtside",
      door: {
        position: COURTSIDE.COURTSIDE_DOOR.position,
        radius: 2,
        label: "Into the Courtside Club",
        target: "courtside",
        targetSpawn: { position: COURTSIDE.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: HORN.HORN_DOOR.position[0],
    w: 24,
    h: 14,
    north: true,
    color: "#4a4e69",
    sign: { text: "THE MIDNIGHT HORN", color: "#4fe3ff" },
    style: "club",
    venue: {
      id: "jazz-club",
      door: {
        position: HORN.HORN_DOOR.position,
        radius: 2,
        label: "Into the Midnight Horn",
        target: "jazz-club",
        targetSpawn: { position: HORN.SPAWN, yaw: Math.PI },
      },
    },
  },
  {
    x: 430,
    w: 22,
    h: 24,
    north: true,
    color: "#22223b",
    sign: { text: "THE MARQUISE", color: "#ffd166" },
    style: "tower",
    venue: {
      id: "hotel-rooftop",
      door: {
        position: ROOF.HOTEL_DOOR.position,
        radius: 2,
        label: "Up to the Marquise Rooftop",
        target: "hotel-rooftop",
        targetSpawn: { position: ROOF.SPAWN, yaw: Math.PI },
      },
    },
  },
];

const UPTOWN_BUILDINGS: readonly Building[] = UPTOWN_FRONT.map(
  (b, i): Building => ({
    id: b.venue?.id ?? `uptown-${i}`,
    neighborhood: "uptown",
    ...(b.venue ? { door: b.venue.door } : {}),
    footprint: b.north
      ? rect(b.x - b.w / 2, GALLERY_Z - 42, b.x + b.w / 2, GALLERY_Z - 12)
      : rect(b.x - b.w / 2, GALLERY_Z + 12, b.x + b.w / 2, GALLERY_Z + 52),
    height: b.h,
    style: b.style,
    color: b.color,
    ...(b.sign ? { sign: b.sign } : {}),
  }),
);

const MANILA_BUILDINGS: readonly Building[] = MANILA_FRONT.map(
  (b, i): Building => ({
    id: b.venue?.id ?? `manila-${i}`,
    neighborhood: "little-manila",
    ...(b.venue ? { door: b.venue.door } : {}),
    footprint: b.north
      ? rect(b.x - b.w / 2, -38, b.x + b.w / 2, -14)
      : rect(b.x - b.w / 2, 14, b.x + b.w / 2, 38),
    height: b.h,
    style: b.style,
    color: b.color,
    sign: b.sign,
  }),
);

const BEACH_BUILDINGS: readonly Building[] = [
  {
    // Concrete Wave, the skatepark, beside the Roller Disco
    id: "skatepark-gate",
    neighborhood: "beachside",
    footprint: rect(
      RINK.SKATEPARK_LOT.x0,
      RINK.SKATEPARK_LOT.z0,
      RINK.SKATEPARK_LOT.x1,
      RINK.SKATEPARK_LOT.z1,
    ),
    height: 12,
    style: "gate",
    sign: { text: "CONCRETE WAVE", color: "#7dff6b" },
    door: {
      position: SKATEPARK.SKATEPARK_DOOR.position,
      radius: 2,
      label: "Into Concrete Wave",
      target: "skatepark",
      targetSpawn: { position: SKATEPARK.SPAWN, yaw: Math.PI },
    },
  },
  {
    // the Starlite Roller Disco, at the far west of the boulevard
    id: "roller-rink",
    neighborhood: "beachside",
    footprint: rect(
      RINK.RINK_LOT.x0,
      RINK.RINK_LOT.z0,
      RINK.RINK_LOT.x1,
      RINK.RINK_LOT.z1,
    ),
    height: 12,
    style: "club",
    color: "#ff9ec2",
    sign: { text: "ROLLER DISCO", color: "#4fe3ff" },
    door: {
      position: RINK.RINK_DOOR.position,
      radius: 2,
      label: "Into the Roller Disco",
      target: "roller-rink",
      targetSpawn: { position: RINK.SPAWN, yaw: Math.PI },
    },
  },
  {
    // the Starlight Galleria, the big mall on the west end of the boulevard
    id: "galleria",
    neighborhood: "beachside",
    footprint: rect(
      GALLERIA.GALLERIA_LOT.x0,
      GALLERIA.GALLERIA_LOT.z0,
      GALLERIA.GALLERIA_LOT.x1,
      GALLERIA.GALLERIA_LOT.z1,
    ),
    height: 26,
    style: "glass",
    color: "#cfe8ff",
    sign: { text: "STARLIGHT GALLERIA", color: "#ff4fb3" },
    door: {
      position: GALLERIA.GALLERIA_DOOR.position,
      radius: 2,
      label: "Into the Starlight Galleria",
      target: "galleria",
      targetSpawn: { position: GALLERIA.SPAWN, yaw: Math.PI },
    },
  },
  ...BEACH_FRONT.map((b, i): Building => ({
    id: `beach-${i}`,
    neighborhood: "beachside",
    footprint: rect(b.x - b.w / 2, SHORE_Z - 34, b.x + b.w / 2, SHORE_Z - 13),
    height: b.h,
    style: b.style ?? "deck",
    color: b.color,
    ...(b.sign ? { sign: b.sign } : {}),
    ...(b.door ? { door: b.door } : {}),
  })),
  // each motel is a two-story strip at the back of its lot (a stair on one
  // end), the court in front left for the pool and the sign (motel.ts)
  ...BEACH_BACK.map((b, i): Building => ({
    id: `motel-${i}`,
    neighborhood: "beachside",
    footprint: rect(
      b.x - b.w / 2 + (i % 2 ? MOTEL_STAIR : 0),
      MOTEL_Z0,
      b.x + b.w / 2 - (i % 2 ? 0 : MOTEL_STAIR),
      MOTEL_Z0 + MOTEL_DEPTH,
    ),
    height: MOTEL_HEIGHT,
    style: "deck",
    color: MOTEL_PASTELS[i % MOTEL_PASTELS.length],
  })),
  // the boardwalk's storefronts, facing the deck
  ...BOARDWALK_SHOPS.map((b, i): Building => ({
    id: `boardwalk-shop-${i}`,
    neighborhood: "beachside",
    footprint: rect(b.x - b.w / 2, DECK.z0, b.x + b.w / 2, SHOP_Z1),
    height: b.h,
    // plastered pastel walls (the club style), not New York brick
    style: "club",
    color: b.color,
    sign: b.sign,
    front: "zmax",
  })),
];

/** The hand-placed buildings; BUILDINGS adds the generated infill (infill.ts). */
export const BASE_BUILDINGS: readonly Building[] = [
  // Downtown, south of the avenue
  {
    id: "glass-tower",
    neighborhood: "downtown",
    footprint: rect(-184, 14, -146, 52),
    height: 64,
    style: "glass",
    sign: { text: "SKYLINE", color: "#4fe3ff" },
    door: APARTMENT_DOOR,
  },
  {
    id: "billboard-block",
    neighborhood: "downtown",
    footprint: rect(-140, 14, -100, 52),
    height: 36,
    style: "billboard",
    sign: { text: "SKYLINE SUPPLY", color: "#ff4fb3" },
    // the grocery store on the ground floor
    door: {
      position: MARKET_DOOR.position,
      radius: 2,
      label: "Into Skyline Supply",
      target: "market",
      targetSpawn: { position: MARKET_SPAWN, yaw: Math.PI },
    },
  },
  {
    id: "pixel-arcade",
    neighborhood: "downtown",
    footprint: rect(-184, 58, -146, 96),
    height: 16,
    style: "storefront",
    sign: { text: "PIXEL PIER", color: "#7dff6b" },
  },
  {
    id: "parking-deck",
    neighborhood: "downtown",
    footprint: rect(-140, 58, -100, 96),
    height: 22,
    style: "deck",
  },
  {
    id: "exchange-block",
    neighborhood: "downtown",
    footprint: rect(-184, 104, -120, 150),
    height: 28,
    style: "brick",
    sign: { text: "EXCHANGE CAFE", color: "#ffd84f" },
  },
  {
    id: "arcade-square",
    neighborhood: "downtown",
    footprint: rect(-46, 48, -14, 84),
    height: 18,
    style: "storefront",
    sign: { text: "ARCADE SQUARE", color: "#ffd84f" },
  },
  {
    id: "vesper-hotel",
    neighborhood: "downtown",
    footprint: rect(18, 48, 46, 96),
    height: 52,
    style: "glass",
    sign: { text: "VESPER HOTEL", color: "#b06bff" },
  },
  {
    id: "noodle-lane",
    neighborhood: "downtown",
    footprint: rect(-46, 92, -14, 120),
    height: 12,
    style: "storefront",
    sign: { text: "NOODLE NIGHT", color: "#ff8a3d" },
  },
  {
    id: "skydeck",
    neighborhood: "downtown",
    footprint: rect(18, 104, 46, 132),
    height: 30,
    style: "glass",
    sign: { text: "SKYDECK", color: "#4fe3ff" },
  },
  // Downtown, north of the avenue
  {
    id: "bus-shelter-block",
    neighborhood: "downtown",
    footprint: rect(-46, -60, -14, -16),
    height: 12,
    style: "storefront",
    sign: { text: "HOSPITAL", color: "#66e7df" },
    door: {
      position: [-30, -14],
      radius: 2,
      label: "Into the hospital",
      target: "hospital",
      targetSpawn: { position: [0, 2.6], yaw: Math.PI },
    },
  },
  {
    id: "mural-wall",
    neighborhood: "downtown",
    footprint: rect(18, -60, 46, -16),
    height: 20,
    style: "brick",
    sign: { text: "DAYDAZE DINER", color: "#ff4fb3" },
  },
  {
    id: "city-trust",
    neighborhood: "downtown",
    footprint: rect(-184, -60, -146, -16),
    height: 58,
    style: "tower",
    sign: { text: "CITY TRUST", color: "#4fe3ff" },
  },
  {
    id: "pawn-gadgets",
    neighborhood: "downtown",
    footprint: rect(-140, -40, -100, -16),
    height: 14,
    style: "storefront",
    sign: { text: "SPLAT CITY PAINTBALL", color: "#ff8a3d" },
    // indoor paintball in the old pawn shop
    door: {
      position: SPLAT_DOOR.position,
      radius: 2,
      label: "Into Splat City",
      target: "paintball",
      targetSpawn: { position: SPLAT_SPAWN, yaw: Math.PI },
    },
  },
  {
    id: "cine-noir",
    neighborhood: "downtown",
    footprint: rect(-184, -120, -146, -70),
    height: 34,
    style: "billboard",
    sign: { text: "CINE NOIR", color: "#ff4fb3" },
  },
  {
    id: "thrift-house",
    neighborhood: "downtown",
    footprint: rect(-140, -96, -100, -64),
    height: 10,
    style: "storefront",
    sign: { text: "THRIFT HOUSE", color: "#7dff6b" },
  },
  // Nightlife Row, south of the avenue
  {
    id: "pulse",
    neighborhood: "nightlife-row",
    footprint: rect(100, 14, 126, 40),
    height: 22,
    style: "club",
    queue: true,
    sign: { text: "PULSE", color: "#ff4fb3" },
    door: PULSE_DOOR,
  },
  {
    id: "sugar-rush-club",
    neighborhood: "nightlife-row",
    footprint: rect(136, 14, 176, 40),
    height: 26,
    style: "club",
    queue: true,
    sign: { text: "SUGAR RUSH", color: "#ffd84f" },
    door: SUGAR_RUSH_CITY_DOOR,
  },
  {
    id: "karaoke-loft",
    neighborhood: "nightlife-row",
    footprint: rect(100, 48, 126, 84),
    height: 30,
    style: "brick",
    sign: { text: "KARAOKE LOFT", color: "#b06bff" },
    door: KARAOKE_CITY_DOOR,
  },
  {
    id: "bassline",
    neighborhood: "nightlife-row",
    footprint: rect(136, 48, 176, 90),
    height: 18,
    style: "warehouse",
    sign: { text: "BASSLINE", color: "#4fe3ff" },
    door: WAREHOUSE_CITY_DOOR,
  },
  {
    id: "city-jail",
    neighborhood: "downtown",
    footprint: rect(-96, 14, -76, 40),
    height: 12,
    style: "brick",
    sign: { text: "CITY JAIL", color: "#ff5c5c" },
    door: JAIL_DOOR,
  },
  {
    // the precinct, across the avenue from the jail
    id: "city-precinct",
    neighborhood: "downtown",
    footprint: rect(-96, -30, -80, -16),
    height: 10,
    style: "brick",
    sign: { text: "PRECINCT", color: "#6fa8ff" },
    door: PRECINCT_DOOR,
  },
  // Nightlife Row, north of the avenue
  {
    id: "velvet-room",
    neighborhood: "nightlife-row",
    footprint: rect(100, -40, 124, -14),
    height: 14,
    style: "velvet",
    sign: { text: "THE VELVET ROOM", color: "#f6c46a" },
    door: VELVET_DOOR,
  },
  {
    // La Noche, the Latin club, fronting the west street beside the Velvet Room
    id: "la-noche",
    neighborhood: "nightlife-row",
    footprint: rect(
      LA_NOCHE_LOT.x0,
      LA_NOCHE_LOT.z0,
      LA_NOCHE_LOT.x1,
      LA_NOCHE_LOT.z1,
    ),
    height: 18,
    style: "club",
    color: "#7a1e2c",
    queue: true,
    sign: { text: "LA NOCHE", color: "#ff8a3d" },
    door: {
      position: LA_NOCHE_DOOR.position,
      radius: 1.5,
      label: "Into La Noche",
      target: "la-noche",
      targetSpawn: { position: LA_NOCHE_SPAWN, yaw: Math.PI },
    },
  },
  {
    // A narrow frontage in the gap between the Velvet Room and the Back Room.
    id: "violet-hour",
    neighborhood: "nightlife-row",
    footprint: rect(126, -40, 134, -14),
    height: 16,
    style: "club",
    sign: { text: "VIOLET HOUR", color: "#b06bff" },
    door: VIOLET_HOUR_DOOR,
  },
  {
    id: "speakeasy",
    neighborhood: "nightlife-row",
    footprint: rect(136, -60, 166, -14),
    height: 20,
    style: "brick",
    sign: { text: "BACK ROOM", color: "#ff8a3d" },
    // the speakeasy, behind its unmarked door
    door: {
      position: BACK.BACK_ROOM_DOOR.position,
      radius: 2,
      label: "Through the unmarked door",
      target: "back-room",
      targetSpawn: { position: BACK.SPAWN, yaw: Math.PI },
    },
  },
  {
    // A slim glass tower with the Skylark rooftop bar on top
    id: "skylark",
    neighborhood: "nightlife-row",
    footprint: rect(168, -40, 176, -14),
    height: 30,
    style: "glass",
    sign: { text: "SKYLARK", color: "#7fd8ff" },
    door: SKYLARK_CITY_DOOR,
  },
  {
    id: BOXING.BOXING_BUILDING,
    neighborhood: "nightlife-row",
    footprint: rect(
      BOXING.BOXING_LOT.x0,
      BOXING.BOXING_LOT.z0,
      BOXING.BOXING_LOT.x1,
      BOXING.BOXING_LOT.z1,
    ),
    height: 24,
    style: "club",
    sign: { text: "GLITTER GLOVES", color: "#ff4fb3" },
    door: {
      position: BOXING.BOXING_DOOR,
      radius: 2,
      label: "Into Glitter Gloves Boxing",
      target: "boxing-gym",
      targetSpawn: { position: BOXING.BOXING_SPAWN, yaw: Math.PI },
    },
  },
  {
    // The gate to the Amusement Park: walking through its door loads the park.
    id: "carnival-gate",
    neighborhood: "fairground",
    footprint: rect(244, FAIR_FORECOURT_Z - 26, 268, FAIR_FORECOURT_Z),
    height: 16,
    style: "gate",
    sign: { text: "NIGHT CARNIVAL", color: "#ff8a3d" },
    door: CARNIVAL_DOOR,
  },
  {
    // The gate to the Water Park, on Shore Boulevard by the beach.
    id: "splash-gate",
    neighborhood: "beachside",
    footprint: rect(-91, SHORE_Z - 34, -77, SHORE_Z - 13),
    height: 12,
    style: "gate",
    sign: { text: "SPLASH ZONE", color: "#4fe3ff" },
    door: SPLASH_DOOR,
  },
  {
    id: "gridiron-gate",
    neighborhood: "fairground",
    footprint: rect(
      GRIDIRON.GRIDIRON_LOT.x0,
      GRIDIRON.GRIDIRON_LOT.z0,
      GRIDIRON.GRIDIRON_LOT.x1,
      GRIDIRON.GRIDIRON_LOT.z1,
    ),
    height: 16,
    style: "gate",
    sign: { text: "THE GRIDIRON", color: "#ffd84f" },
    door: {
      position: GRIDIRON.GRIDIRON_DOOR.position,
      radius: 2,
      label: "Into the Gridiron",
      target: "gridiron",
      targetSpawn: { position: GRIDIRON.SPAWN, yaw: Math.PI },
    },
  },
  {
    id: "gym-gate",
    neighborhood: "fairground",
    footprint: rect(
      GYM.GYM_LOT.x0,
      GYM.GYM_LOT.z0,
      GYM.GYM_LOT.x1,
      GYM.GYM_LOT.z1,
    ),
    height: 14,
    style: "club",
    sign: { text: "FLIP CITY", color: "#ff4fb3" },
    door: {
      position: GYM.GYM_DOOR.position,
      radius: 2,
      label: "Into Flip City Gymnastics",
      target: "gym",
      targetSpawn: { position: GYM.SPAWN, yaw: Math.PI },
    },
  },
  {
    // The Dome, the basketball arena, between the carnival and the Speedway
    id: "dome-gate",
    neighborhood: "fairground",
    footprint: rect(
      DOME.DOME_LOT.x0,
      DOME.DOME_LOT.z0,
      DOME.DOME_LOT.x1,
      DOME.DOME_LOT.z1,
    ),
    height: 18,
    style: "gate",
    sign: { text: "THE DOME", color: "#ff8a3d" },
    door: {
      position: DOME.DOME_DOOR.position,
      radius: 2,
      label: "Into the Dome",
      target: "dome",
      targetSpawn: { position: DOME.SPAWN, yaw: Math.PI },
    },
  },
  {
    // Seaside Stadium, the football ground, east of the Speedway
    id: "stadium-gate",
    neighborhood: "fairground",
    footprint: rect(
      STADIUM.STADIUM_LOT.x0,
      STADIUM.STADIUM_LOT.z0,
      STADIUM.STADIUM_LOT.x1,
      STADIUM.STADIUM_LOT.z1,
    ),
    height: 18,
    style: "gate",
    sign: { text: "SEASIDE STADIUM", color: "#4fe3ff" },
    door: {
      position: STADIUM.STADIUM_DOOR.position,
      radius: 2,
      label: "Into Seaside Stadium",
      target: "stadium",
      targetSpawn: { position: STADIUM.SPAWN, yaw: Math.PI },
    },
  },
  {
    // The gate to the Speedway, along the Fairground forecourt.
    id: "speedway-gate",
    neighborhood: "fairground",
    footprint: rect(372, FAIR_FORECOURT_Z - 26, 396, FAIR_FORECOURT_Z),
    height: 14,
    style: "gate",
    sign: { text: "SPEEDWAY", color: "#ff4fb3" },
    door: SPEEDWAY_DOOR,
  },
  // The food venues: one storefront each, two of them with doors.
  ...FOOD_STOREFRONTS,
  ...BEACH_BUILDINGS,
  ...MANILA_BUILDINGS,
  ...ARTS_BUILDINGS,
  {
    id: "driving-range",
    neighborhood: "arts-district",
    footprint: rect(
      RANGE.RANGE_LOT.x0,
      RANGE.RANGE_LOT.z0,
      RANGE.RANGE_LOT.x1,
      RANGE.RANGE_LOT.z1,
    ),
    height: 12,
    style: "warehouse",
    sign: { text: "SKYLINE RANGE", color: "#7dff6b" },
    door: {
      position: RANGE.RANGE_DOOR.position,
      radius: 2,
      label: "Into the Skyline Driving Range",
      target: "driving-range",
      targetSpawn: { position: RANGE.SPAWN, yaw: Math.PI },
    },
  },
  ...ASIA_BUILDINGS,
  ...UPTOWN_BUILDINGS,
  {
    // the Ice Rink's timber lodge, in the park's north-east corner
    id: "ice-rink",
    neighborhood: "uptown",
    footprint: rect(274, -316, 300, -292),
    height: 9,
    style: "deck",
    color: "#cfe8ff",
    sign: { text: "ICE RINK", color: "#9ad8ff" },
    door: ICE_RINK_CITY_DOOR,
  },
  ...SUBURB_BUILDINGS,
];

/** The infill buildings that fill the city's empty blocks (infill.generated.ts,
 * planned by infill.ts), as rows of NYC-style lots. */
const INFILL: readonly Building[] = INFILL_BUILDINGS.map(
  ([id, neighborhood, x0, z0, x1, z1, height, style, front]): Building => ({
    id,
    neighborhood,
    footprint: rect(x0, z0, x1, z1),
    height,
    style,
    front,
  }),
);

/** Whether a building is infill (generated), not hand-placed. */
export const isInfill = (b: Building): boolean => b.id.startsWith("infill-");

/** Every building: the hand-placed ones, then the infill. */
export const BUILDINGS: readonly Building[] = [...BASE_BUILDINGS, ...INFILL];

// Street props sit on the sidewalks: lamps and trees line the avenue every
// 30 m, cross streets get trees every 60 m, and Beachside gets palms. Each
// prop blocks the walk like a post (BASE_SOLIDS). Fixed positions, no random.
function buildProps(): Prop[] {
  const props: Prop[] = [];
  // trees at the square's four corners
  for (const x of [-44, 44])
    for (const z of [17, 40]) props.push({ kind: "tree", position: [x, z] });
  for (let x = -180; x <= 180; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [-9, 9]) props.push({ kind: "lamp", position: [x, z] });
  }
  for (let x = -165; x <= 165; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [-9, 9]) props.push({ kind: "tree", position: [x, z] });
  }
  for (const cx of CROSS_STREETS) {
    for (const x of [cx - 7, cx + 7]) {
      // trees every 60 m along each cross street's two sidewalks, from
      // Gallery Row's far side to Shore Boulevard's; skipped at the avenue
      // (|z| < 11) and beside any door
      const first = -240;
      const last = 240;
      for (let z = first; z <= last; z += 60) {
        if (Math.abs(z) < 11) continue;
        if (
          BUILDINGS.some(
            (b) =>
              b.door &&
              Math.abs(x - b.door.position[0]) < 1.8 &&
              Math.abs(z - b.door.position[1]) < 5,
          )
        )
          continue;
        props.push({ kind: "tree", position: [x, z] });
      }
    }
  }
  // Arts District: lamps down both sides of Gallery Row
  for (let x = -180; x <= 180; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [GALLERY_Z - 8, GALLERY_Z + 8])
      props.push({ kind: "lamp", position: [x, z] });
  }
  // Suburbia: street trees down Maple Drive
  for (let x = WEST_EDGE + 10; x < -196; x += 24) {
    if (nearCross(x)) continue;
    for (const z of [GALLERY_Z - 7, GALLERY_Z + 7])
      props.push({ kind: "tree", position: [x, z] });
  }
  // Uptown: lamps down Park Avenue, trees over the park lawn
  for (let x = 204; x < EAST_EDGE - 6; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [GALLERY_Z - 8, GALLERY_Z + 8])
      props.push({ kind: "lamp", position: [x, z] });
  }
  for (const position of parkTrees()) props.push({ kind: "tree", position });
  for (const position of parkLamps()) props.push({ kind: "lamp", position });
  // Chinatown and Koreatown: lamps down the avenue sidewalks
  for (let x = 204; x < EAST_EDGE - 6; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [-9, 9]) props.push({ kind: "lamp", position: [x, z] });
  }
  // Little Manila: lamps down the avenue sidewalks
  for (let x = WEST_EDGE + 12; x < -196; x += 30) {
    if (nearCross(x)) continue;
    for (const z of [-9, 9]) props.push({ kind: "lamp", position: [x, z] });
  }
  // Beachside: palms down both sides of Shore Boulevard, lamps along the
  // boardwalk's sea edge, and palms scattered over the sand
  for (let x = WEST_EDGE + 10; x <= EAST_EDGE - 10; x += 36) {
    if (nearCross(x)) continue;
    for (const z of [SHORE_Z - 9, SHORE_Z + 9])
      props.push({ kind: "palm", position: [x, z] });
  }
  for (let x = WEST_EDGE + 6; x <= EAST_EDGE - 6; x += 31)
    props.push({ kind: "lamp", position: [x, BOARDWALK.z1 - 0.6] });
  // lamps down both rails of the pier and round its head
  for (let z = WATER_Z + 6; z < PIER.end - 10; z += 10)
    for (const x of [PIER.x - PIER.half + 0.4, PIER.x + PIER.half - 0.4])
      props.push({ kind: "lamp", position: [x, z] });
  for (const x of [PIER.x - PIER.head + 0.5, PIER.x + PIER.head - 0.5])
    props.push({ kind: "lamp", position: [x, PIER.end - 0.6] });
  for (let i = 0; i < 20; i++) {
    // a fixed scatter, not random: the same beach every visit
    const x = WEST_EDGE + 20 + ((i * 113) % (EAST_EDGE - WEST_EDGE - 40));
    const z = BOARDWALK.z1 + 8 + ((i * 37) % 36);
    props.push({ kind: "palm", position: [x, z] });
  }
  return props;
}

/** Every street prop (lamp, tree, palm) with its (x, z) position, built once. */
export const PROPS: readonly Prop[] = buildProps();
export { BOARDWALK_SHOPS };

/** Half the side (m) of the square blocker under each street prop. */
const PROP_HALF = 0.25;

/** Everything solid: building footprints, the prop posts, and the fires and
 * net out on the sand. */
export const BASE_SOLIDS: readonly (readonly Vec2[])[] = [
  // the fountain's basin, as an octagon
  Array.from({ length: 8 }, (_, i): Vec2 => {
    const a = (i / 8) * Math.PI * 2;
    return [
      FOUNTAIN.x + Math.sin(a) * FOUNTAIN.r,
      FOUNTAIN.z + Math.cos(a) * FOUNTAIN.r,
    ];
  }),
  // the bus shelter's back panel
  rect(
    SQUARE_BUS_STOP[0] - 1.8,
    SQUARE_BUS_STOP[1] + 0.5,
    SQUARE_BUS_STOP[0] + 1.8,
    SQUARE_BUS_STOP[1] + 0.8,
  ),
  ...BONFIRES.map(([x, z]) => rect(x - 0.9, z - 0.9, x + 0.9, z + 0.9)),
  ...[-1, 1].map((side) => {
    const x = VOLLEYBALL.x + side * VOLLEYBALL.half;
    return rect(x - 0.15, VOLLEYBALL.z - 0.15, x + 0.15, VOLLEYBALL.z + 0.15);
  }),
  ...PROPS.map(({ position: [x, z] }) =>
    rect(x - PROP_HALF, z - PROP_HALF, x + PROP_HALF, z + PROP_HALF),
  ),
  ...COURIER_PHONES.map(({ at: [x, z] }) =>
    rect(
      x - COURIER_PHONE_HALF,
      z - COURIER_PHONE_HALF,
      x + COURIER_PHONE_HALF,
      z + COURIER_PHONE_HALF,
    ),
  ),
  ...MARKET_BLOCKERS,
  ...PLAZA_POLE_BLOCKERS,
  ...FOOD_BLOCKERS,
  ...TRANSIT_MACHINE_BLOCKERS,
  // Meshy decor with a foot on the ground (the night market's moon gate)
  ...DECOR_BLOCKERS,
  ...PARK_BLOCKERS,
  ...DOG_PARK_BLOCKERS,
  ...FARMERS_BLOCKERS,
  ...BOARDWALK_BLOCKERS,
  // Meshy conch showers and shell seats on the deck
  ...BEACHSIDE_DECOR_BLOCKERS,
  // gas station mini-marts and pump islands
  ...GAS_BLOCKERS,
];

// A walk-in venue's building is its shell's wall segments, with a real gap
// at the door, instead of one solid footprint (buildings/walkIns.ts).
const CITY_BLOCKERS: readonly (readonly Vec2[])[] = [
  ...BUILDINGS.flatMap((b) => walkInFor(b.id)?.blockers ?? [b.footprint]),
  ...BASE_SOLIDS,
];

/** The walk rules for the whole city: surfaces, solid blockers and doors. */
export const CITY_AREA: WalkArea = {
  surfaces: [
    // Walk anywhere outdoors on land (grass, medians, open lots) down to the
    // shoreline; solid obstacles and non-walk-in buildings still block you.
    rect(WEST_EDGE, NORTH_EDGE, EAST_EDGE, WATER_Z),
    ...CITY_SURFACES.map((s) => s.polygon),
    // walk-in floors and the thresholds that join them to the sidewalk
    ...WALK_INS.flatMap((w) => w.surfaces),
  ],
  blockers: CITY_BLOCKERS,
  routes: WALK_INS.flatMap((w) => {
    const waypoints = ROOM_WAYPOINTS[w.venue];
    if (!waypoints) return [];
    // Include the threshold and the nearby sidewalk so the route can pass
    // through the actual doorway in either direction.
    const doorstep = [
      pointOutFrom(w, 0, -2.5),
      pointOutFrom(w, 3.5, -2.5),
      pointOutFrom(w, 3.5, 2.5),
      pointOutFrom(w, 0, 2.5),
    ];
    return [
      {
        surfaces: [...w.surfaces, doorstep],
        waypoints: [
          ...waypoints.map((p) => cityPoint(w.floor, p)),
          cityPoint(w.floor, [w.floor.entrance[0], w.floor.entrance[1] - 1.6]),
          pointOutFrom(w, 0.7),
        ],
      },
    ];
  }),
  // a walk-in venue's building keeps its door marker (facade, map) but its
  // way in is the open doorway, not a teleport
  portals: BUILDINGS.flatMap((b) =>
    b.door && !walkInFor(b.id)
      ? [
          {
            id: `door-${b.id}`,
            position: b.door.position,
            radius: b.door.radius,
            label: b.door.label,
            target: b.door.target,
            targetSpawn: b.door.targetSpawn,
          },
        ]
      : [],
  ),
};
