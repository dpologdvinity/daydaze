// What the low tier's streamed city costs to draw from where she stands: the
// city plan (without unrendered dream architecture), real-city facade chunks,
// walk-in shells, signs, tree pits, curb ramps, outskirts, ground, the player
// doll, and the instanced downloads drawn over it (street trees, street and
// park furniture, the park's undergrowth), each costed from its GLB or source
// geometry. Pure; budget.test.ts holds it to the re-baselined static caps
// (#1611) and checks every model cost below against the shipped file.

import { avenueWear, WEAR_TRIANGLES } from "./buildings/wear.ts";
import { FOOD_CARTS, FOOD_DRAW_RANGE, VENDOR_RANGE } from "./street/vendors.ts";
import { cellsWithin } from "./cells.ts";
import {
  FURNITURE_KINDS,
  FURNITURE_LOD,
  FURNITURE_RANGE,
  PAD_RADIUS,
  MODEL_DIR,
  OVERVIEW_RANGE_SCALE,
  furnitureDetail,
  type FurnitureKind,
} from "./street/furniture.ts";
import {
  GROWTH_CAP,
  GROWTH_MODELS,
  GROWTH_RANGE,
  PARK,
  parkLilyPads,
  parkWear,
  type GrowthKind,
} from "./park/park.ts";
import { elBoxes } from "./traffic/el.ts";
import { RESIDENTS, dogParkNear } from "./park/dogPark.ts";
import { AUDIENCE_DRAWN, BAND, CHAIRS, shellNear } from "./events/bandShell.ts";
import { SQUARE_FOLK, squareFolkNear } from "../social/venueFolk.ts";
import { PEDESTRIANS } from "./crowd/pedestrians.ts";
import { PED_DOLL_CALLS, PED_DOLL_TRIS } from "./crowd/streetLook.ts";
import { FAR_EYE_CALLS } from "../avatar/farEyes.ts";
import { CHAT_GROUPS, nearestChatGroups } from "./crowd/chatGroups.ts";
import { wildlifeFor, wildlifeNear } from "./park/parkWildlife.ts";
import { PARK_FLOCKS, flockNear } from "../venues/outdoors/butterflies.ts";
import { CROWD_TRIS } from "../social/crowd.ts";
import {
  QUEUE_NEAR_LOW,
  QUEUE_PERSON_TRIS,
  QUEUE_SPOTS,
} from "./crowd/queues.ts";
import {
  bats,
  facadeCord,
  facadeLights,
  lanternStrings,
  pumpkins,
  treeLights,
  WARM_LIGHTS,
} from "./weather/seasonSpots.ts";
import { CITY_FLEET, shipModel } from "../travel/ships.ts";
import type { DreamSpot } from "./buildings/dream.ts";
import { dreamDrawCalls, dreamTriangles } from "./buildings/dreamCosts.ts";
import { BUILDINGS, ROAD_NODES } from "./layout.ts";
import { REAL_CITY_CHUNKS } from "./buildings/realCityCosts.generated.ts";
import { regulationPoles } from "./street/regulationPoles.ts";
import {
  FACADE_RADIUS,
  standInSectorCount,
  standInTriangles,
} from "./crowd/standIn.ts";
import { streetSignCorners } from "./street/streetPoles.ts";
import { ALL_GROWTH } from "./growth.ts";
import {
  GROUND_RANGE,
  INFILL_RANGE,
  OVERVIEW_GROUND_RANGE,
  OVERVIEW_INFILL_RANGE,
  TREE_VARIANTS,
  drawCallsOf,
  planCity,
  trianglesOf,
  type CityPlan,
} from "./plan.ts";
import {
  BAY_RANGE,
  CROWD_CAP,
  CHAT_DOLLS,
  CHAT_RADIUS,
  CROWD_RADIUS,
  PEDESTRIAN_DOLLS,
  PEDESTRIAN_DOLL_RADIUS,
  POINT_LIGHTS,
  TREE_LOW_FAR,
  VIEW_RADIUS,
} from "./tuning.ts";
import { BODY_KEYS, ROSTER_BODY } from "../driving/bodies.ts";
import { PARKED_CARS, parkedRange } from "./street/dressing.ts";
import { LOW_RANGE, MESHY_TWINS, STREET_PROPS } from "./street/meshyStreet.ts";
import type { Prop } from "./street/meshyStreet.ts";
import { carIsFar } from "./traffic/carDetail.ts";
import { TRAFFIC_DRAW_RANGE } from "./lod.ts";
import { GLOW_DRAWS, GLOW_TRIS_PER_CAR } from "../driving/lamps.ts";
import {
  CAR_SLOT,
  TRAFFIC_COUNT,
  TRAFFIC_SEED,
  createTraffic,
  laneMetersWithin,
} from "./traffic/traffic.ts";
import {
  WALK_INS,
  inWalkInSightline,
  walkInAt,
  type WalkIn,
} from "./buildings/walkIns.ts";
import type { Vec2 } from "../core/walk.ts";

/** Triangles and primitives (one instanced mesh each) per model, by its
 * path under public/models/ without ".glb". */
export const MODEL_COST: Readonly<
  Record<string, { tris: number; parts: number }>
> = {
  "doll/body-lo": { tris: 3168, parts: 1 },
  // hair: the strands plus the root cap they grow from (hair_roots.py)
  "doll/hair-bob-lo": { tris: 1127, parts: 2 },
  "doll/top-tee-lo": { tris: 504, parts: 1 },
  "doll/bottom-skinny-jeans-lo": { tris: 342, parts: 1 },
  "doll/shoes-platforms-lo": { tris: 1286, parts: 1 },
  "vendors/truck": { tris: 3360, parts: 1 },
  "vendors/cart": { tris: 1054, parts: 1 },
  "doll/body": { tris: 31468, parts: 4 },
  "doll/hair-bob": { tris: 5656, parts: 2 },
  "doll/top-tee": { tris: 2524, parts: 1 },
  "doll/bottom-skinny-jeans": { tris: 1712, parts: 1 },
  "doll/shoes-platforms": { tris: 6436, parts: 1 },
  "nature/real-tree-1-lo": { tris: 738, parts: 2 },
  "nature/real-tree-2-lo": { tris: 468, parts: 2 },
  "nature/real-tree-3-lo": { tris: 573, parts: 2 },
  "nature/real-tree-4-lo": { tris: 443, parts: 2 },
  "nature/real-tree-5-lo": { tris: 564, parts: 2 },
  "nature/real-tree-6-lo": { tris: 800, parts: 2 },
  "nature/real-tree-7-lo": { tris: 684, parts: 2 },
  "nature/real-tree-8-lo": { tris: 458, parts: 2 },
  "nature/grass-common-tall-lo": { tris: 118, parts: 1 },
  "nature/grass-wispy-short-lo": { tris: 210, parts: 1 },
  "nature/fern-1-lo": { tris: 96, parts: 1 },
  "nature/shrub-boxwood-lo": { tris: 869, parts: 1 },
  "nature/shrub-privet-lo": { tris: 1142, parts: 1 },
  "nature/shrub-laurel-lo": { tris: 828, parts: 1 },
  "nature/shrub-juniper-lo": { tris: 722, parts: 1 },
  "nature/shrub-flowering-lo": { tris: 1428, parts: 3 },
  "nature/shrub-rose-lo": { tris: 1358, parts: 3 },
  "nature/flower-3-group-lo": { tris: 265, parts: 2 },
  "nature/flower-4-group-lo": { tris: 800, parts: 2 },
  "nature/rock-medium-1-lo": { tris: 50, parts: 1 },
  "street/lamp": { tris: 350, parts: 3 },
  "street/hydrant": { tris: 1492, parts: 1 },
  // the Meshy street props the low tier draws: the -lo twin where there is one
  // the cute tiny props (cuteProps.ts)
  "shops/garden_gnome": { tris: 1442, parts: 1 },
  "shops/planter_pot_clay": { tris: 924, parts: 1 },
  "nightlife/planter_box_03": { tris: 1310, parts: 1 },
  "city-cute/cat-statue": { tris: 4498, parts: 1 },
  "nightlife/wine_barrel_01": { tris: 2320, parts: 1 },
  "city-cute/plastic-crate-01": { tris: 3000, parts: 1 },
  "shops/plastic_crate_02": { tris: 1460, parts: 1 },
  "city-cute/plastic-crate-03": { tris: 4074, parts: 1 },
  "city-cute/trash-bag": { tris: 2500, parts: 1 },
  "city-cute/spray-paint-bottles": { tris: 2500, parts: 2 },
  "city-cute/lpg-tank": { tris: 3500, parts: 1 },
  "water/treasure_chest": { tris: 4081, parts: 1 },
  "water/lambis_shell": { tris: 998, parts: 1 },
  "shops/rubber_duck_toy": { tris: 1286, parts: 1 },
  "shops/boombox": { tris: 2113, parts: 2 },
  "city-cute/whale-statue": { tris: 3794, parts: 1 },
  "shops/marble_bust_01": { tris: 1744, parts: 1 },
  "meshy/street/ny-hotdog-cart": { tris: 3780, parts: 2 },
  "meshy/street/ny-hotdog-cart-lo": { tris: 1384, parts: 2 },
  "meshy/street/avika-grill-lo": { tris: 1785, parts: 2 },
  "meshy/street/hotdog-van-lo": { tris: 1758, parts: 2 },
  "meshy/street/icecream-van-lo": { tris: 2445, parts: 1 },
  "meshy/street/kokorec-cart-lo": { tris: 3641, parts: 2 },
  "meshy/street/vietnam-drinks-cart-lo": { tris: 1700, parts: 4 },
  "meshy/street/simit-cart-lo": { tris: 1318, parts: 1 },
  "meshy/street/coffee-cart-lo": { tris: 4491, parts: 2 },
  "meshy/street/popcorn-vendor-lo": { tris: 957, parts: 2 },
  "meshy/street/menu-board-1-a": { tris: 152, parts: 1 },
  "meshy/street/menu-board-1-b": { tris: 152, parts: 1 },
  "meshy/street/menu-board-2-a": { tris: 152, parts: 1 },
  "meshy/street/menu-board-2-b": { tris: 152, parts: 1 },
  "meshy/street/basketball-hoop-lo": { tris: 350, parts: 1 },
  "meshy/street/beach-umbrella-lo": { tris: 349, parts: 1 },
  "meshy/street/bike-dock-lo": { tris: 579, parts: 1 },
  "meshy/street/box-truck-lo": { tris: 345, parts: 1 },
  "meshy/street/sketchfab-food-truck-lo": { tris: 83122, parts: 19 },
  "meshy/street/panipuri-cart-lo": { tris: 9802, parts: 1 },
  "meshy/street/bus-shelter-lo": { tris: 351, parts: 1 },
  "meshy/street/bus-stop-sign": { tris: 411, parts: 1 },
  "meshy/street/cobra-light-lo": { tris: 250, parts: 1 },
  "meshy/street/dumpster-lo": { tris: 899, parts: 1 },
  "meshy/street/fire-escape-lo": { tris: 350, parts: 1 },
  "meshy/street/food-truck-lo": { tris: 360, parts: 1 },
  "meshy/street/fruit-stand-lo": { tris: 1766, parts: 1 },
  "meshy/street/halal-cart-lo": { tris: 350, parts: 1 },
  "meshy/street/hotdog-cart-lo": { tris: 347, parts: 1 },
  "meshy/street/lifeguard-stand-lo": { tris: 350, parts: 1 },
  "meshy/street/litter-basket-lo": { tris: 350, parts: 1 },
  "meshy/street/mast-signal-lo": { tris: 300, parts: 1 },
  "meshy/street/newspaper-boxes-lo": { tris: 348, parts: 1 },
  "meshy/street/newsstand-lo": { tris: 429, parts: 1 },
  "meshy/street/post-mailbox": { tris: 571, parts: 1 },
  "meshy/street/sidewalk-shed-lo": { tris: 803, parts: 1 },
  "meshy/street/steam-stack-lo": { tris: 348, parts: 1 },
  "meshy/street/usps-mailbox-lo": { tris: 350, parts: 1 },
  "meshy/street/vendor-asian-dishes": { tris: 644, parts: 7 },
  "meshy/street/vendor-pepperoni-pizza-lo": { tris: 2896, parts: 1 },
  "meshy/street/vendor-croissant-tray-lo": { tris: 2376, parts: 1 },
  "meshy/street/vendor-sushi-plates-lo": { tris: 2472, parts: 6 },
  "meshy/street/vendor-bakery-case-lo": { tris: 5456, parts: 1 },
  "meshy/street/vendor-bento-lo": { tris: 2854, parts: 1 },
  "meshy/street/vendor-bread-rack-lo": { tris: 5772, parts: 1 },
  "meshy/street/vendor-donuts-lo": { tris: 1740, parts: 1 },
  "meshy/street/vendor-fruit-crate-lo": { tris: 4120, parts: 1 },
  "meshy/street/vendor-market-table": { tris: 836, parts: 2 },
  "meshy/street/vendor-market-scan-lo": { tris: 5787, parts: 1 },
  "meshy/street/vendor-vegetable-rack-lo": { tris: 6847, parts: 1 },
  "meshy/street/vendor-stool-lo": { tris: 450, parts: 1 },
  "meshy/street/vendor-cooler-lo": { tris: 832, parts: 1 },
  "meshy/street/vendor-produce-crate": { tris: 224, parts: 1 },
  "meshy/street/vendor-shallow-crate": { tris: 176, parts: 1 },
  "meshy/street/vendor-table-lo": { tris: 349, parts: 1 },
  "meshy/street/water-tank-lo": { tris: 346, parts: 1 },
  "meshy/street/wifi-kiosk-lo": { tris: 350, parts: 1 },
  "meshy/street/window-ac": { tris: 258, parts: 1 },
  "meshy/beachside/beachside-conch-shower": { tris: 7158, parts: 2 },
  "meshy/beachside/beachside-shell-seat": { tris: 7258, parts: 2 },
  "street/hydrant-lo": { tris: 636, parts: 1 },
  "street/trashcan": { tris: 739, parts: 2 },
  "street/bench": { tris: 350, parts: 2 },
  "street/boardbench": { tris: 350, parts: 2 },
  "street/mailbox": { tris: 240, parts: 1 },
  "street/newsbox": { tris: 700, parts: 2 },
  "street/vending": { tris: 262, parts: 3 },
  "street/meter": { tris: 164, parts: 3 },
  "street/bikerack": { tris: 800, parts: 1 },
  "street/planter": { tris: 7020, parts: 3 },
  "garden/ivy-arch": { tris: 892, parts: 1 },
  "garden/rose-arch": { tris: 2824, parts: 1 },
  "garden/flower-box": { tris: 3271, parts: 4 },
  "garden/herb-3": { tris: 612, parts: 1 },
  "garden/hanging-planter": { tris: 1254, parts: 1 },
  "garden/wisteria": { tris: 20032, parts: 3 },
  "garden/hedge": { tris: 280, parts: 1 },
  "garden/ivy": { tris: 82, parts: 1 },
  "garden/ivy-2": { tris: 45, parts: 1 },
  "garden/ivy-3": { tris: 31, parts: 1 },
  "yards/dumpster": { tris: 302, parts: 3 },
  "yards/fence-chain": { tris: 218, parts: 2 },
  "yards/fence-wood": { tris: 248, parts: 1 },
  "yards/bag": { tris: 187, parts: 1 },
  "yards/court": { tris: 780, parts: 1 },
  "street/palm": { tris: 472, parts: 2 },
  "street/palm-2": { tris: 344, parts: 2 },
  "street/trafficlight": { tris: 956, parts: 1 },
  "street/busstop": { tris: 300, parts: 2 },
  "street/fare-kiosk": { tris: 292, parts: 1 },
  "street/fare-kiosk-lo": { tris: 292, parts: 1 },
  "street/ticket-terminal": { tris: 1404, parts: 2 },
  "street/ticket-terminal-lo": { tris: 1053, parts: 2 },
  "street/sign-stop": { tris: 300, parts: 3 },
  "street/sign-noparking": { tris: 244, parts: 4 },
  "street/utilitypole": { tris: 100, parts: 1 },
  "street/trashbags": { tris: 300, parts: 1 },
  "street/bicycle": { tris: 1000, parts: 1 },
  "street/acunit": { tris: 249, parts: 4 },
  "street/acunit-2": { tris: 136, parts: 1 },
  "street/fireescape": { tris: 1500, parts: 1 },
  "street/fireescape-r": { tris: 1500, parts: 1 },
  "street/fireescape-lo": { tris: 250, parts: 1 },
  "street/fireescape-r-lo": { tris: 250, parts: 1 },
  "street/bicycle-lo": { tris: 200, parts: 1 },
  "street/trafficlight-lo": { tris: 200, parts: 1 },
  "street/bikerack-lo": { tris: 180, parts: 1 },
  "street/newsbox-lo": { tris: 200, parts: 2 },
  "street/planter-lo": { tris: 642, parts: 2 },
  "park/fountain-lo": { tris: 220, parts: 1 },
  "garden/wisteria-lo": { tris: 1200, parts: 2 },
  "garden/rose-arch-lo": { tris: 350, parts: 1 },
  "garden/flower-box-lo": { tris: 1054, parts: 4 },
  "garden/hanging-planter-lo": { tris: 240, parts: 1 },
  "garden/ivy-arch-lo": { tris: 200, parts: 1 },
  "garden/hedge-lo": { tris: 280, parts: 1 },
  "park/fountain": { tris: 899, parts: 1 },
  "park/gazebo": { tris: 358, parts: 1 },
  "park/rowboat": { tris: 350, parts: 1 },
  "park/duck": { tris: 250, parts: 7 },
  "butterfly/butterfly": { tris: 160, parts: 1 },
  "park/band-shell": { tris: 2208, parts: 1 },
  "park/lawn-chair": { tris: 216, parts: 1 },
  "park/band-trumpet": { tris: 1840, parts: 1 },
  "park/band-sax": { tris: 894, parts: 2 },
  "park/band-drum": { tris: 1964, parts: 2 },
  "park/band-stand": { tris: 1046, parts: 2 },
  "animals/rabbit": { tris: 2463, parts: 1 },
  "animals/deer": { tris: 2098, parts: 1 },
  "animals/fox": { tris: 1848, parts: 1 },
  "animals/labrador": { tris: 2367, parts: 2 },
  "animals/husky": { tris: 1920, parts: 1 },
  "animals/shibainu": { tris: 1950, parts: 1 },
  "park/picnic-table": { tris: 449, parts: 3 },
  "park/basket": { tris: 200, parts: 1 },
  "park/blanket": { tris: 128, parts: 2 },
  "beach/carousel": { tris: 806, parts: 5 },
  "beach/chaise": { tris: 300, parts: 2 },
  // the offshore fleet's far twins (src/game/travel/ships.ts): the liner is two parts
  // (hull, windows)
  "ships/cruise": { tris: 742, parts: 2 },
  "ships/sail-lo": { tris: 1072, parts: 1 },
  "ships/viking": { tris: 1638, parts: 1 },
  "beach/cone": { tris: 250, parts: 2 },
  "beach/hotdog-cart": { tris: 300, parts: 8 },
  "beach/lifeguard": { tris: 500, parts: 7 },
  "beach/popcorn-cart": { tris: 500, parts: 7 },
  "beach/kiosk-market": { tris: 700, parts: 4 },
  "beach/kiosk-vendor": { tris: 900, parts: 13 },
  "beach/kiosk-booth": { tris: 700, parts: 4 },
  "beach/rail": { tris: 120, parts: 1 },
  "beach/sandcastle": { tris: 249, parts: 1 },
  "beach/towel": { tris: 60, parts: 2 },
  "beach/umbrella-blue": { tris: 214, parts: 4 },
  "beach/umbrella-red": { tris: 214, parts: 4 },
  // the downloaded car bodies (src/game/driving/bodies.ts): near for the
  // player's car and low-tier cars in range, -lo for distant high-tier traffic.
  // Each file holds ONE wheel, drawn four times (WHEEL_TRIS adds the other three).
  "cars/sedan": { tris: 3419, parts: 6 },
  "cars/hatch": { tris: 3420, parts: 6 },
  "cars/suv": { tris: 3419, parts: 6 },
  "cars/coupe": { tris: 3419, parts: 6 },
  "cars/sports": { tris: 3416, parts: 6 },
  "cars/cop": { tris: 3420, parts: 6 },
  "cars/taxi": { tris: 3419, parts: 6 },
  "cars/ambulance": { tris: 5416, parts: 6 },
  "cars/schoolbus": { tris: 1254, parts: 5 },
  "cars/sedan-lo": { tris: 911, parts: 5 },
  "cars/hatch-lo": { tris: 916, parts: 5 },
  "cars/suv-lo": { tris: 916, parts: 5 },
  "cars/coupe-lo": { tris: 914, parts: 5 },
  "cars/sports-lo": { tris: 912, parts: 5 },
  "cars/cop-lo": { tris: 915, parts: 5 },
  "cars/taxi-lo": { tris: 916, parts: 5 },
  "cars/ambulance-lo": { tris: 894, parts: 5 },
  "cars/schoolbus-lo": { tris: 725, parts: 5 },
};

/** The low tier's far-twin tree model for a variant (CityTrees). */
const treeModel = (variant: number) => `nature/real-tree-${variant + 1}-lo`;
/** A furniture kind's model (CityFurniture's url). */
const furnitureModel = (kind: FurnitureKind, far = false) =>
  `${MODEL_DIR[kind] ?? "street"}/${kind}${far ? "-lo" : ""}`;
const growthModel = (kind: GrowthKind) => `nature/${GROWTH_MODELS[kind]}`;

/** Every model the low-tier cost reads. */
export function modelsInBudget(): string[] {
  return [
    "doll/body-lo",
    "doll/hair-bob-lo",
    "doll/top-tee-lo",
    "doll/bottom-skinny-jeans-lo",
    "doll/shoes-platforms-lo",
    "vendors/truck",
    "vendors/cart",
    ...Array.from({ length: TREE_VARIANTS }, (_, i) => treeModel(i)),
    ...Object.keys(MODEL_COST).filter(
      (k) =>
        k.startsWith("cars/") ||
        k.startsWith("animals/") ||
        k.startsWith("park/band-") ||
        k.startsWith("meshy/") ||
        k === "park/lawn-chair",
    ),
    "butterfly/butterfly",
    ...FURNITURE_KINDS.map((k) => furnitureModel(k, false)),
    ...FURNITURE_KINDS.filter((k) => k in FURNITURE_LOD).map((k) =>
      furnitureModel(k, true),
    ),
    ...CITY_FLEET.map((s) => shipModel(s.kind, true)),
    ...Object.keys(GROWTH_MODELS)
      .filter((k): k is GrowthKind => k in GROWTH_MODELS)
      .map(growthModel),
  ];
}

/** The city's undergrowth (growth.ts) the low tier may draw. */
const GROWTH = ALL_GROWTH;

/** What a car's wheels cost beyond the one wheel in its GLB: the file has one
 * wheel at the origin and the client draws it at all four axles. A distance
 * twin's wheel is a 10-sided disc (36 triangles); a near body's is its tire and
 * hub (420 for the dearest, the sedan's, which traffic and parked cars share).
 * carBodies.test.ts holds both to the shipped files. */
export const WHEEL_TRIS = { near: 420, lo: 36 } as const;
const EXTRA_WHEELS = 3;

/** A rolling jeepney wheel (carGeometry.ts JEEPNEY_WHEEL): tire, rim, spokes, hub caps. */
export const JEEPNEY_WHEEL_TRIS = 132;
/** A procedural jeepney as Traffic draws it: shell 156, trim 60, chrome 380 and
 * dark 36 triangles, plus four wheels and four 12-triangle lamp boxes. Six draws. */
export const JEEPNEY_TRIS = 632 + 4 * JEEPNEY_WHEEL_TRIS + 4 * 12;
const JEEPNEY_DRAWS = 6;
/** Draws for the player's own car on top of its model's parts: the underglow
 * pool and the two headlight beams. */
const OWN_CAR_EXTRAS = 3;

/** Meters from her within which the offshore fleet counts: the world camera's
 * far plane is 600 and the camera trails her by a few more. */
const SHIP_RANGE = 640;

/** Traffic.tsx draws vehicles out to this many meters on the low tier (balanced). */
const LOW_TRAFFIC_RANGE = TRAFFIC_DRAW_RANGE.balanced.low;
/** Within this many meters of a road center she may be at the wheel. */
const AT_THE_WHEEL = 6;
/** Margin over the vehicles expected in range: they queue at lights and
 * follow one another, so a bound taken at the busiest instant would never be
 * seen (as CROWD_MARGIN does for the walkers). */
const TRAFFIC_MARGIN = 2.5;
/** Every lane the city has, in meters, for the share of it that is in range. */
const CITY_LANE_METERS = laneMetersWithin([0, 0], 1e6);

/**
 * Traffic and the player's own car on the low tier, priced from where she
 * stands. The low fleet is fixed (TRAFFIC_COUNT.low vehicles from
 * TRAFFIC_SEED, plus a hailed taxi) and roams every lane evenly, so the
 * vehicles in range number the fleet times the share of the city's lanes
 * within 80 m (a park lawn's few; a crossing's more), with a margin and never
 * more than fit bumper to bumper. The dearest vehicles are the ones priced,
 * each as a jeepney or a body's full model (when NEAR_BODY.low covers the
 * range) or distance twin, with one merged draw per body model. On a road she may be at
 * the wheel of the dearest road car: its near model (six draws: paint,
 * glass, trim, tires, rims, lamps; the wheels instanced four to a car) with
 * underglow and beams.
 */
export function trafficCost(at: Vec2): {
  drawCalls: number;
  triangles: number;
} {
  const cars = createTraffic(TRAFFIC_COUNT.low, TRAFFIC_SEED).cars;
  const fleet = cars.map((c) => (c.body ? nearCarTris(c.body) : JEEPNEY_TRIS));
  fleet.push(nearCarTris("taxi"));
  fleet.sort((a, b) => b - a);
  const lanes = laneMetersWithin(at, LOW_TRAFFIC_RANGE);
  const expected = Math.ceil(
    (fleet.length * lanes * TRAFFIC_MARGIN) / CITY_LANE_METERS,
  );
  const drawn = fleet.slice(0, Math.min(expected, Math.ceil(lanes / CAR_SLOT)));
  // one draw per body model, the jeepneys' six, and the cars' shared wheels
  // plus the night glow of the lit cars (carGlow.ts), priced as if it were night
  let drawCalls =
    drawn.length > 0
      ? Math.min(drawn.length, BODY_KEYS.length) +
        JEEPNEY_DRAWS +
        1 +
        GLOW_DRAWS +
        1 + // the contact pads under every car (trafficBodies.ts)
        3 // instanced scuffs/bumpers, hazards and smoke
      : 0;
  let triangles =
    drawn.reduce((n, t) => n + t, 0) +
    drawn.length * (GLOW_TRIS_PER_CAR + 164 + PAD_TRIS); // 7 boxes and 4 smoke puffs per damaged car, a contact pad
  // NEAR_BODY.low covers LOW_TRAFFIC_RANGE plus chase-camera margin (lod.test.ts),
  // so street traffic draws from one full-body pool with no split -lo pool.
  if (laneMetersWithin(at, AT_THE_WHEEL) > 0) {
    const own = Object.values(ROSTER_BODY).map((k) => costOf(`cars/${k}`));
    const dearest = own.reduce((a, b) => (b.tris > a.tris ? b : a));
    drawCalls += dearest.parts + OWN_CAR_EXTRAS + 2; // player damage and smoke
    triangles += dearest.tris + EXTRA_WHEELS * WHEEL_TRIS.near + 116;
  }
  return { drawCalls, triangles };
}

/**
 * The park's own ground (ParkGround.tsx): the pond's lathed bank (48 x 7
 * quads), its water disc (48), the lily pads (12 each), the worn-earth decals
 * (2 each), the fountain's plaza ring (40 x 5 quads) and its basin and tier
 * (40 x 6, 32 x 14). Six draws, drawn whenever the park is within
 * PARK_GROUND_RANGE meters of her.
 */
export const PARK_GROUND = {
  drawCalls: 6,
  triangles:
    48 * 7 * 2 +
    48 +
    parkLilyPads().length * 12 +
    parkWear().length * 2 +
    40 * 5 * 2 +
    40 * 6 * 2 +
    32 * 14 * 2,
} as const;
/** Meters from the park's bounds within which its ground is drawn. */
const PARK_GROUND_RANGE = 120;

/**
 * The curb-parked cars within range of `at` on the low tier: each a body's
 * distance twin, or within NEAR_BODY.low (carDetail.ts) its full body, one
 * merged draw per body and detail level in range (their own meshes, apart from
 * the traffic's). Exact: the spots are fixed.
 */
export function parkedCost(
  at: Vec2,
  indoor: WalkIn | null = null,
): { drawCalls: number; triangles: number } {
  const far = new Set<string>();
  const near = new Set<string>();
  let triangles = 0;
  for (const car of PARKED_CARS) {
    if (indoor && !inWalkInSightline(indoor, car.x, car.z)) continue;
    const distance = Math.hypot(car.x - at[0], car.z - at[1]);
    if (distance > parkedRange(car, "low")) continue;
    const isFar = carIsFar("low", distance);
    (isFar ? far : near).add(car.body);
    triangles +=
      (isFar ? loCarTris(car.body) : nearCarTris(car.body)) + PAD_TRIS;
  }
  // plus a draw of the wheels for each detail level in use and one of the pads
  const draws = far.size + near.size;
  const wheels = (far.size > 0 ? 1 : 0) + (near.size > 0 ? 1 : 0);
  return { drawCalls: draws > 0 ? draws + wheels + 1 : 0, triangles };
}

/** The model a street prop draws on the low tier (its twin, if it has one), keyed as in MODEL_COST. */
export function streetPropModel(prop: Prop): string {
  const folder = prop.dir?.replace(/^\/models\//, "") ?? "meshy/street";
  return `${folder}/${prop.file}${MESHY_TWINS.has(prop.file) ? "-lo" : ""}`;
}

/**
 * The Meshy street props within LOW_RANGE of `at` on the low tier (the client
 * draws each prop's twin there, or its model where it has none): one draw per
 * model with a spot in range, every spot its model's triangles. Exact: the
 * spots are fixed. `props` are the layout's STREET_PROPS plus, in the client's
 * test, the facade-derived ones that live in src/client.
 */
export function meshyStreetCost(
  at: Vec2,
  props: readonly Prop[] = STREET_PROPS,
  indoor: WalkIn | null = null,
): { drawCalls: number; triangles: number; byModel: Record<string, number> } {
  const r2 = LOW_RANGE * LOW_RANGE;
  let drawCalls = 0;
  let triangles = 0;
  const byModel: Record<string, number> = {};
  for (const prop of props) {
    if (prop.highOnly) continue;
    let n = 0;
    for (const s of prop.spots)
      if (
        (s.x - at[0]) ** 2 + (s.z - at[1]) ** 2 < r2 &&
        (!indoor || inWalkInSightline(indoor, s.x, s.z))
      )
        n++;
    if (n === 0) continue;
    const model = streetPropModel(prop);
    const cost = costOf(model);
    drawCalls += cost.parts;
    triangles += cost.tris * n;
    byModel[model] = cost.tris * n;
  }
  return { drawCalls, triangles, byModel };
}

/** A contact pad is one flat quad (contactPads.ts). */
const PAD_TRIS = 2;

/** A body's distance twin as drawn: its file's wheel drawn four times. */
function loCarTris(body: string): number {
  return costOf(`cars/${body}-lo`).tris + EXTRA_WHEELS * WHEEL_TRIS.lo;
}

/** A body's full model as drawn near the camera: its wheel drawn four times. */
function nearCarTris(body: string): number {
  return costOf(`cars/${body}`).tris + EXTRA_WHEELS * WHEEL_TRIS.near;
}

/** The MODEL_COST row for `model`; throws so a missing row fails loudly. */
function costOf(model: string): { tris: number; parts: number } {
  const cost = MODEL_COST[model];
  if (!cost) throw new Error(`no cost for ${model}`);
  return cost;
}

/** The El is always drawn: four merged box meshes (trestle, stone, rails,
 * roofs) without the girder detail the low tier skips, and three train cars
 * of about 1,600 triangles each. */
const EL_TRIANGLES = elBoxes([], false).length * 12 + 3 * 1600;
const EL_DRAW_CALLS = 4 + 3;
/** The avenue's wear marks and the El's shade band (wear.ts): one draw each, always drawn. */
const WEAR_TOTAL = avenueWear().length * WEAR_TRIANGLES + 2;
const WEAR_DRAW_CALLS = 2;

/** The seasonal dressings' models (public/models/seasons/): shown only near
 * the player (NEAR_LOW in SeasonalDressing.tsx), at most 160 of each. */
export const SEASON_MODEL: Readonly<
  Record<string, { tris: number; parts: number }>
> = {
  "seasons/tree": { tris: 3504, parts: 6 },
  "seasons/pumpkin": { tris: 644, parts: 2 },
  "seasons/bat": { tris: 1046, parts: 5 },
  "seasons/lantern": { tris: 354, parts: 2 },
};
/** Meters from her within which seasonal models show on the low tier. */
const SEASON_NEAR_LOW = 60;
/** The most instances of one seasonal model drawn. */
const SEASON_CAP = 160;
/** An icosahedron bulb and a tetrahedron cord speck. */
const BULB_TRIS = 20;
const SPECK_TRIS = 4;

/** The dearest season at `at` on the low tier: the avenue's light swags (bulbs
 * and cord, always drawn) plus the Plaza tree, or the pumpkins and bats near
 * her, or the lanterns near her. June's rainbow swags equal the winter ones
 * minus the tree. Overlapping seasons never stack models of the same kind. */
export function seasonalCost(at: Vec2): {
  drawCalls: number;
  triangles: number;
} {
  const near = (p: { at: readonly [number, number, number] }) =>
    Math.hypot(p.at[0] - at[0], p.at[2] - at[1]) <= SEASON_NEAR_LOW;
  const model = (name: string, count: number) => {
    const m = SEASON_MODEL[name];
    if (!m) throw new Error(`no cost for ${name}`);
    return count === 0
      ? { drawCalls: 0, triangles: 0 }
      : { drawCalls: m.parts, triangles: m.tris * Math.min(count, SEASON_CAP) };
  };
  const swags = {
    drawCalls: 2,
    triangles:
      facadeLights(WARM_LIGHTS).length * BULB_TRIS +
      facadeCord().length * SPECK_TRIS,
  };
  const sum = (...parts: { drawCalls: number; triangles: number }[]) =>
    parts.reduce(
      (a, p) => ({
        drawCalls: a.drawCalls + p.drawCalls,
        triangles: a.triangles + p.triangles,
      }),
      { drawCalls: 0, triangles: 0 },
    );
  const winter = sum(swags, model("seasons/tree", 1), {
    drawCalls: 0,
    triangles: treeLights().length * BULB_TRIS,
  });
  const halloween = sum(
    swags,
    model("seasons/pumpkin", pumpkins().filter(near).length),
    model("seasons/bat", bats().filter(near).length),
  );
  const lanterns = lanternStrings();
  const lunar = sum(
    {
      drawCalls: 1,
      triangles: lanterns.cord.length * SPECK_TRIS,
    },
    model("seasons/lantern", lanterns.lanterns.filter(near).length),
  );
  return [winter, halloween, lunar].reduce((a, b) =>
    b.triangles > a.triangles ? b : a,
  );
}

/** The dearest far twin of any hairstyle (budget.test.ts holds every
 * shipped `hair-*-lo` file to it). */
export const FAR_HAIR_TRIS = 2_844;
/** A far NPC's doll on the low tier: the far body (3,168) in the dearest
 * far twins of hair (FAR_HAIR_TRIS), outfit (837) and shoes (1,286), plus
 * the 160-triangle paired eye proxy. About seven draw calls a doll. */
export const NPC_DOLL_TRIS = 8_300;
/** Draw calls per far NPC doll (body, hair, outfit, shoes, ...). */
const NPC_DOLL_CALLS = 6 + FAR_EYE_CALLS;
/** A crowd figure: a far-tier baked walker's ceiling (src/game/social/crowd.ts). */
export const CROWD_FIGURE_TRIS = CROWD_TRIS.far;

/** The share of a walker's strip within `radius` of `at`, sampled at nine
 * points: she paces it end to end, so it is how long she spends in range. */
function shareInRange(
  p: (typeof PEDESTRIANS)[number],
  at: Vec2,
  radius: number,
) {
  let inside = 0;
  for (let i = 0; i <= 8; i++) {
    const x = p.a[0] + ((p.b[0] - p.a[0]) * i) / 8;
    const z = p.a[1] + ((p.b[1] - p.a[1]) * i) / 8;
    if (Math.hypot(x - at[0], z - at[1]) <= radius) inside++;
  }
  return inside / 9;
}

/** Margin over the walkers' expected count in range: they are spread along
 * their strips, so a bound taken at the busiest instant would never be seen. */
const CROWD_MARGIN = 1.35;

/** The live people and animals around `at` on the low tier, priced for the
 * worst hour: the nearest walkers as dolls (and their dogs), the crowd past
 * them as instanced figures, the park's wandering wildlife and the dog yard's
 * residents. Each animal calls `add` with its model; the rest is returned. */
export function liveCost(
  at: Vec2,
  add: (model: string) => void,
  /** True when she stands inside a walk-in on the low tier: park actors and
   * sidewalk chat groups are hidden behind the walls. */
  indoor = false,
): { drawCalls: number; triangles: number } {
  const walkers = PEDESTRIANS.filter((p) => !p.bike);
  const expected = (radius: number) =>
    walkers.reduce((n, p) => n + shareInRange(p, at, radius), 0);
  const dolls = Math.min(
    PEDESTRIAN_DOLLS.low,
    Math.ceil(expected(PEDESTRIAN_DOLL_RADIUS.low) * CROWD_MARGIN),
  );
  // the dog walkers among them each bring a dog
  for (const p of walkers.filter((w) => w.dog).slice(0, dolls))
    if (p.dog && shareInRange(p, at, PEDESTRIAN_DOLL_RADIUS.low) > 0)
      add(`animals/${p.dog}`);
  const crowd = Math.min(
    CROWD_CAP * 4,
    Math.max(0, Math.ceil(expected(CROWD_RADIUS.low) * CROWD_MARGIN) - dolls),
  );
  const plazaDolls = squareFolkNear(at[0], at[1]) ? SQUARE_FOLK.length : 0;
  // the sidewalk conversations nearest her, as dolls (all out: the worst hour)
  const chatDolls = indoor
    ? 0
    : nearestChatGroups(at, CHAT_RADIUS.low, CHAT_DOLLS.low)
        .map((i) => CHAT_GROUPS[i]?.looks.length ?? 0)
        .reduce((a, b) => a + b, 0);
  // the band shell, while the park band is on (10:00 to 17:30): the stage,
  // chairs and instruments, the whole band and a few of the audience as dolls
  let bandDolls = 0;
  if (!indoor && shellNear(at[0], at[1])) {
    add("park/band-shell");
    for (const _ of CHAIRS) add("park/lawn-chair");
    for (const m of BAND) {
      if (m.instrument === "baton") continue;
      add(`park/band-${m.instrument}`);
      add("park/band-stand");
    }
    bandDolls = BAND.length + AUDIENCE_DRAWN.low;
  }
  if (!indoor && wildlifeNear(at[0], at[1]))
    for (const w of wildlifeFor("low")) add(`animals/${w.kind}`);
  if (!indoor && dogParkNear(at[0], at[1]))
    for (const r of RESIDENTS) add(`animals/${r.kind}`);
  // the park's butterflies (by day): one instanced draw, each flock near her
  let butterflies = 0;
  if (!indoor)
    for (const f of PARK_FLOCKS)
      if (flockNear(f, at[0], at[1], "low")) butterflies += f.count.low;
  const fly = costOf("butterfly/butterfly");
  return {
    // low tier: one instanced walk pose and one idle pose per look
    // a walker's doll is dressed from the wardrobe (streetLook.ts), so it
    // costs its own cap; the chat groups and the band wear the plain far outfit
    drawCalls:
      (dolls + plazaDolls) * PED_DOLL_CALLS +
      (bandDolls + chatDolls) * NPC_DOLL_CALLS +
      (crowd > 0 ? 8 : 0) +
      (butterflies > 0 ? fly.parts : 0),
    triangles:
      (dolls + plazaDolls) * PED_DOLL_TRIS +
      (bandDolls + chatDolls) * NPC_DOLL_TRIS +
      crowd * CROWD_FIGURE_TRIS +
      butterflies * fly.tris,
  };
}

/** The widest view she can have of the ground, in radians: the camera sits
 * behind her and looks ahead, so about a third of the circle is on screen. */
const VIEW_WEDGE = (2 * Math.PI) / 3;
/** Bays this near are always counted: the camera can swing round them. */
const ALWAYS_SEEN = 6;

/** Dream meshes use the same per-instance frustum culling as the old bays.
 * Count the most expensive view of their actual near/far geometry. */
export function worstViewDreamTriangles(
  dream: readonly DreamSpot[],
  at: Vec2,
): number {
  return worstView(
    dream.map((s) => ({
      x: s.x,
      z: s.z,
      cost: dreamTriangles(s),
    })),
    at,
  );
}

/** The most triangles of per-instance-culled `items` in any wedge of view. */
function worstView(
  items: readonly { x: number; z: number; cost: number }[],
  at: Vec2,
): number {
  const BINS = 36;
  const bins = new Array<number>(BINS).fill(0);
  let always = 0;
  for (const { x, z, cost } of items) {
    const dx = x - at[0];
    const dz = z - at[1];
    if (Math.hypot(dx, dz) < ALWAYS_SEEN) always += cost;
    else {
      const angle = (Math.atan2(dz, dx) + 2 * Math.PI) % (2 * Math.PI);
      bins[Math.floor((angle / (2 * Math.PI)) * BINS) % BINS] += cost;
    }
  }
  const span = Math.ceil((VIEW_WEDGE / (2 * Math.PI)) * BINS) + 1;
  let worst = 0;
  for (let start = 0; start < BINS; start++) {
    let sum = 0;
    for (let k = 0; k < span; k++) sum += bins[(start + k) % BINS];
    worst = Math.max(worst, sum);
  }
  return worst + always;
}

/** Exact maximum cost of bounding circles `{ x, z, radius, cost }` intersecting
 * any closed 120° view wedge from `at` (no center-point false negatives or
 * bin quantization error). */
export function worstViewCircles(
  items: readonly { x: number; z: number; radius: number; cost: number }[],
  at: Vec2,
): number {
  const halfWedge = VIEW_WEDGE / 2;
  const twoPi = 2 * Math.PI;
  const events: [number, number][] = [];
  let always = 0;
  for (const { x, z, radius, cost } of items) {
    const d = Math.hypot(x - at[0], z - at[1]);
    if (d <= radius) {
      always += cost;
      continue;
    }
    const half = Math.asin(Math.min(1, radius / d)) + halfWedge;
    if (half >= Math.PI) {
      always += cost;
      continue;
    }
    const center = (Math.atan2(z - at[1], x - at[0]) + twoPi) % twoPi;
    const a0 = center - half;
    const a1 = center + half;
    if (a0 < 0) {
      events.push([0, cost], [a1, -cost], [a0 + twoPi, cost], [twoPi, -cost]);
    } else if (a1 > twoPi) {
      events.push([a0, cost], [twoPi, -cost], [0, cost], [a1 - twoPi, -cost]);
    } else {
      events.push([a0, cost], [a1, -cost]);
    }
  }
  // Treat touching boundaries as intersecting (+cost before -cost at equal angle).
  events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let current = 0;
  let worst = 0;
  for (const [, delta] of events) {
    current += delta;
    if (current > worst) worst = current;
  }
  return always + worst;
}

/** Real-city facade chunks drawn by RealBuildings.tsx within FACADE_RADIUS.low.
 * Overview counts every loaded chunk; street views sweep each chunk's conservative
 * XZ bounding circle against the 120° frustum wedge. */
export function realCityCost(
  at: Vec2,
  overview = false,
): { drawCalls: number; triangles: number } {
  const near = REAL_CITY_CHUNKS.filter(
    (c) => Math.hypot(c.cx - at[0], c.cz - at[1]) < FACADE_RADIUS.low,
  );
  if (overview) {
    return {
      drawCalls: near.reduce((n, c) => n + c.calls, 0),
      triangles: near.reduce((n, c) => n + c.tris, 0),
    };
  }
  return {
    drawCalls: worstViewCircles(
      near.map((c) => ({ x: c.cx, z: c.cz, radius: c.radius, cost: c.calls })),
      at,
    ),
    triangles: worstViewCircles(
      near.map((c) => ({ x: c.cx, z: c.cz, radius: c.radius, cost: c.tris })),
      at,
    ),
  };
}

/** Walk-in shells (WalkInShells.tsx): 5 always-on merged meshes (walls, floor,
 * ceiling, glass, frames), 1 night spill mesh, and 1 merged furnishing-proxy
 * mesh (all venues' proxies batched with index-range visibility). */
const WALK_IN_MERGED_CALLS = 7;

/** Triangles of one walk-in shell's merged geometry: the wall boxes between
 * its door and window openings (the `skinBoxes`), floor, ceiling, glass and
 * frames (`shellTris`), and its furnishing proxies, one 12-triangle box each
 * plus one for the venue (`proxyTris`). Counts are upper bounds. */
function shellMeshCost(w: WalkIn): { shellTris: number; proxyTris: number } {
  const { bounds, wall, height, door, entrance, windows, props } = w.shell;
  const holes = [
    {
      a: entrance[0] - door.width / 2,
      b: entrance[0] + door.width / 2,
      sill: 0,
      top: door.height,
    },
    ...windows.map((o) => ({ a: o.x0, b: o.x1, sill: o.sill, top: o.top })),
  ].sort((p, q) => p.a - q.a);
  let skinBoxes = 0;
  let cursor = bounds.x0 + wall;
  const ix1 = bounds.x1 - wall;
  for (const h of holes) {
    if (h.a - cursor > 1e-3) skinBoxes++;
    if (h.sill > 1e-3) skinBoxes++;
    if (height - h.top > 1e-3) skinBoxes++;
    cursor = h.b;
  }
  if (ix1 - cursor > 1e-3) skinBoxes++;
  const shellTris =
    (3 + skinBoxes + 2 + windows.length * 5 + 3) * 12 +
    windows.length * 2 +
    (1 + windows.length) * 8;
  return { shellTris, proxyTris: (1 + props.length) * 12 };
}

/** The walk-in shells' cost, merged into WALK_IN_MERGED_CALLS draws; every
 * shell counts, wherever the player stands (the `_at` and `_overview`
 * parameters keep the signature in step with the other cost functions). */
export function walkInShellsCost(
  _at: Vec2,
  _overview = false,
): { drawCalls: number; triangles: number } {
  let shellTris = 0;
  let proxyTris = 0;
  for (const w of WALK_INS) {
    const cost = shellMeshCost(w);
    shellTris += cost.shellTris;
    proxyTris += cost.proxyTris;
  }
  return {
    drawCalls: WALK_IN_MERGED_CALLS,
    triangles: shellTris + proxyTris,
  };
}

/** TreePits.tsx: soil box (12), frame box (12), guard of 4 posts + 8 rails (144). */
const TREE_PIT_CAPACITY = 1024;
const TREE_PIT_TRIS = 12 + 12 + 12 * 12;

/** Cost of the tree pits for `treeCount` street trees: three instanced draws
 * (soil, frame, guard) however many, capped at TREE_PIT_CAPACITY. */
export function treePitsCost(treeCount: number): {
  drawCalls: number;
  triangles: number;
} {
  const n = Math.min(TREE_PIT_CAPACITY, Math.max(0, treeCount));
  return n === 0
    ? { drawCalls: 0, triangles: 0 }
    : { drawCalls: 3, triangles: n * TREE_PIT_TRIS };
}

/** The low-tier models the player's own doll wears (priced as STATIC_CITY_LAYERS'
 * "player-doll"). */
const PLAYER_DOLL_MODELS = [
  "doll/body-lo",
  "doll/hair-bob-lo",
  "doll/top-tee-lo",
  "doll/bottom-skinny-jeans-lo",
  "doll/shoes-platforms-lo",
] as const;

const playerDollCost = (() => {
  let drawCalls = 0;
  let triangles = 0;
  for (const m of PLAYER_DOLL_MODELS) {
    const c = MODEL_COST[m];
    if (!c) throw new Error(`no cost for ${m}`);
    drawCalls += c.parts;
    triangles += c.tris;
  }
  return { drawCalls, triangles };
})();

/** Always-mounted static city layers omitted from plan.ts:
 * regulation signs (plates + instanced 8-sided cylinder poles), street-name
 * signs (2 blades per corner + poles), curb ramps (instanced boxes), outskirts
 * (3 merged planes), city ground (1 plane), and the player doll on low tier. */
export const STATIC_CITY_LAYERS: Readonly<
  Record<string, { drawCalls: number; triangles: number }>
> = {
  "regulation-signs": {
    drawCalls: 2,
    triangles: regulationPoles().length * (4 + 32),
  },
  "street-signs": {
    drawCalls: 2,
    triangles: streetSignCorners().length * (8 + 32),
  },
  "curb-ramps": {
    drawCalls: 1,
    triangles: ROAD_NODES.length * 4 * 12,
  },
  "city-outskirts": { drawCalls: 1, triangles: 6 },
  "city-ground": { drawCalls: 1, triangles: 2 },
  "player-doll": playerDollCost,
};

/** The streamed city plan from where she stands on a tier: what CityScene
 * draws and what lowTierCost prices, so the two cannot drift apart.
 * `bays: false` is the `?bays=0` comparison view. */
export function planView(
  at: Vec2,
  tier: "low" | "high",
  bays = true,
): CityPlan {
  return planCity(
    cellsWithin(at, VIEW_RADIUS),
    POINT_LIGHTS[tier],
    at,
    bays ? BAY_RANGE[tier] : 0,
    // pulled out to the overview the bays are gone, and the yards' ground can
    // reach farther (the park gate, already near the cap there, is what sets
    // how far on the low tier); the infill range is a legacy argument
    bays ? INFILL_RANGE[tier] : OVERVIEW_INFILL_RANGE[tier],
    bays ? GROUND_RANGE[tier] : OVERVIEW_GROUND_RANGE[tier],
    // the same range CityFurniture draws the poles to (furnitureVisible)
    FURNITURE_RANGE.utilitypole[tier === "low" ? 0 : 1] *
      (bays ? 1 : OVERVIEW_RANGE_SCALE),
  );
}

/** The low tier's draw calls and triangles at `at`, plus the unculled plan
 * cost and legacy detail counts (now empty under dream architecture). */
export function lowTierCost(
  at: Vec2,
  /** `false` prices the overview, where the plan drops the bays. */
  bays = true,
  /** Street props that live outside src/game (see meshyStreetCost). */
  extraProps: readonly Prop[] = [],
): {
  drawCalls: number;
  triangles: number;
  planTriangles: number;
  /** Triangles by part (plan, dream architecture, bays, lots, models by folder, ships,
   * queues, live, seasons, traffic, curb cars, the El), to see what to trim. */
  parts: Record<string, number>;
} {
  const plan = planView(at, "low", bays);
  // Inside a walk-in venue on the low tier, drop distant/occluded exterior
  // layers and keep only street detail in front of the facade within sightline.
  const indoor = bays ? walkInAt(at[0], at[1]) : null;
  // instances per model; a model with any costs one draw call per part
  const counts = new Map<string, number>();
  const add = (model: string) =>
    counts.set(model, (counts.get(model) ?? 0) + 1);
  const away = (x: number, z: number) => Math.hypot(x - at[0], z - at[1]);
  // Worst case: truck in range. Repeated cart instances share one draw.
  add("vendors/truck");
  for (const cart of FOOD_CARTS)
    if (away(cart.at[0], cart.at[1]) <= FOOD_DRAW_RANGE)
      add(
        cart.kind === "hot-dog"
          ? "meshy/street/ny-hotdog-cart"
          : "vendors/cart",
      );
  // In performance and balanced modes, low-tier NPC dolls wear their low twin
  // at any distance (DOLL_LOD lowNpc = [0, 0]), the vendors included.
  const nearbyVendors = FOOD_CARTS.filter(
    (cart) => away(cart.at[0], cart.at[1]) < VENDOR_RANGE,
  ).length;
  for (let i = 0; i < nearbyVendors; i++) {
    for (const model of [
      "doll/body-lo",
      "doll/hair-bob-lo",
      "doll/top-tee-lo",
      "doll/bottom-skinny-jeans-lo",
      "doll/shoes-platforms-lo",
    ])
      add(model);
  }
  for (const t of plan.trees)
    if (
      away(t.x, t.z) <= TREE_LOW_FAR &&
      (!indoor || inWalkInSightline(indoor, t.x, t.z))
    )
      add(treeModel(t.variant));
  let furniturePads = 0;
  for (const f of plan.furniture) {
    if (f.detail) continue;
    if (indoor && !inWalkInSightline(indoor, f.x, f.z)) continue;
    const detail = furnitureDetail(f.kind, away(f.x, f.z), true, !bays);
    if (!detail) continue;
    add(furnitureModel(f.kind, detail === "far"));
    // CityFurniture draws at most CAPACITY pads
    if (PAD_RADIUS[f.kind] !== undefined) furniturePads++;
  }
  const grown = new Map<GrowthKind, number>();
  // pulled out to the overview, the undergrowth near her is not drawn
  for (const g of bays ? GROWTH : []) {
    const n = grown.get(g.kind) ?? 0;
    if (
      g.detail ||
      away(g.x, g.z) > GROWTH_RANGE[g.kind][0] ||
      n >= GROWTH_CAP.low
    )
      continue;
    grown.set(g.kind, n + 1);
    add(growthModel(g.kind));
  }
  // Reserve one draw for the rain batch on a wet day. It draws lines only.
  // plus one for the furniture's contact pads (CityFurniture.tsx).
  // DreamBuildings is no longer mounted in CityScene.tsx (RealBuildings replaced
  // it), so exclude its draw calls and triangles from the live total.
  const allDream = plan.dream.reduce((n, s) => n + dreamTriangles(s), 0);
  const planTriangles = trianglesOf(plan) - allDream;
  let drawCalls =
    2 +
    EL_DRAW_CALLS +
    WEAR_DRAW_CALLS +
    (drawCallsOf(plan) - dreamDrawCalls(plan.dream));
  const realCity = realCityCost(at, !bays);
  const shells = walkInShellsCost(at, !bays);
  const pits = treePitsCost(plan.trees.length);
  drawCalls += realCity.drawCalls + shells.drawCalls + pits.drawCalls;
  // The far stand-in (standIn.ts): every building's massing in 320 m sectors
  // (one draw each), priced whole on the street and hidden inside a walk-in.
  const standIn = indoor ? 0 : standInTriangles(BUILDINGS);
  if (!indoor) drawCalls += standInSectorCount(BUILDINGS);
  let triangles =
    planTriangles +
    realCity.triangles +
    shells.triangles +
    pits.triangles +
    EL_TRIANGLES +
    WEAR_TOTAL +
    standIn;
  const parts: Record<string, number> = {
    plan: planTriangles,
    "real city": realCity.triangles,
    "walk-in shells": shells.triangles,
    "tree-pits": pits.triangles,
    el: EL_TRIANGLES,
    wear: WEAR_TOTAL,
    standIn,
  };
  for (const [name, layer] of Object.entries(STATIC_CITY_LAYERS)) {
    drawCalls += layer.drawCalls;
    triangles += layer.triangles;
    parts[name] = layer.triangles;
  }
  const tally = (key: string, tris: number) => {
    parts[key] = (parts[key] ?? 0) + tris;
  };
  for (const [model, n] of counts) {
    const cost = MODEL_COST[model];
    if (!cost) throw new Error(`no cost for ${model}`);
    drawCalls += cost.parts;
    triangles += cost.tris * n;
    tally(
      model.startsWith("nature/real-tree") ? "trees" : model,
      cost.tris * n,
    );
  }
  // the horizon's ships are separate meshes (they rock), so each one costs its
  // model's parts; drawn out to the camera's far plane (600 m) however she is
  // looking, buildings or no, so counted wherever they are in range outdoors
  if (!indoor)
    for (const ship of CITY_FLEET) {
      if (away(ship.at[0], ship.at[1]) > SHIP_RANGE) continue;
      const cost = costOf(shipModel(ship.kind, true));
      drawCalls += cost.parts;
      triangles += cost.tris;
      tally("ships", cost.tris);
    }
  // the club queues: one draw call per look present, each person as dear as the dearest
  const queued = QUEUE_SPOTS.filter(
    (s) =>
      Math.hypot(s.x - at[0], s.z - at[1]) <= QUEUE_NEAR_LOW &&
      (!indoor || inWalkInSightline(indoor, s.x, s.z)),
  );
  drawCalls += new Set(queued.map((s) => s.look)).size;
  triangles += queued.length * QUEUE_PERSON_TRIS;
  tally("queues", queued.length * QUEUE_PERSON_TRIS);
  const live = liveCost(
    at,
    (model) => {
      const cost = MODEL_COST[model];
      if (!cost) throw new Error(`no cost for ${model}`);
      drawCalls += cost.parts;
      triangles += cost.tris;
      tally(`live:${model}`, cost.tris);
    },
    indoor !== null,
  );
  drawCalls += live.drawCalls;
  const padTris = Math.min(furniturePads, 256) * PAD_TRIS; // CityFurniture.tsx CAPACITY
  triangles += padTris;
  tally("furniture pads", padTris);
  triangles += live.triangles;
  tally("live", live.triangles);
  const season = indoor ? { drawCalls: 0, triangles: 0 } : seasonalCost(at);
  drawCalls += season.drawCalls;
  triangles += season.triangles;
  tally("season", season.triangles);
  const traffic = trafficCost(at);
  drawCalls += traffic.drawCalls;
  triangles += traffic.triangles;
  tally("traffic", traffic.triangles);
  const kerb = parkedCost(at, indoor);
  drawCalls += kerb.drawCalls;
  triangles += kerb.triangles;
  tally("kerb", kerb.triangles);
  const meshy = meshyStreetCost(at, [...STREET_PROPS, ...extraProps], indoor);
  drawCalls += meshy.drawCalls;
  triangles += meshy.triangles;
  tally("meshy street", meshy.triangles);
  // the park's pond bank, water, pads, worn earth and plaza
  const toPark = Math.hypot(
    Math.max(PARK.x0 - at[0], 0, at[0] - PARK.x1),
    Math.max(PARK.z0 - at[1], 0, at[1] - PARK.z1),
  );
  if (toPark <= PARK_GROUND_RANGE) {
    drawCalls += PARK_GROUND.drawCalls;
    triangles += PARK_GROUND.triangles;
    tally("park ground", PARK_GROUND.triangles);
  }
  return {
    drawCalls,
    triangles,
    planTriangles,
    parts,
  };
}

/**
 * Camera distances (meters from her) where the New York bays come and go.
 * Pulled out to the overview, the bays near her are a few pixels each yet
 * cost about a third of the frame under a software renderer, so the plan
 * drops them and the walls wear their painted windows; zooming back in
 * brings them back. Two edges, so a camera resting near one doesn't flicker.
 */
export const BAYS_CAMERA = { on: 90, off: 120 } as const;

/** Whether the plan should wear bays with the camera `distance` out, given
 * whether it wears them now. */
export function baysWanted(distance: number, wearing: boolean): boolean {
  if (distance <= BAYS_CAMERA.on) return true;
  if (distance >= BAYS_CAMERA.off) return false;
  return wearing;
}
