// Every seat in the game (chairs, stools, sofas): where to walk to, where to
// sit, which way to face and the cushion height.
import type { RoomId } from "./rooms.ts";
import { VENUE_FOLK } from "./social/venueFolk.ts";
import { footprint, FURNITURE_CATALOG, type Furniture } from "./home/decor.ts";
import { SOFA, STOOL_XS, STOOL_Z } from "./venues/nightlife/rooftop.ts";
import {
  CHAIR_X,
  CHAIR_ZS,
  STOOL_X,
  STOOL_ZS,
} from "./venues/dining/sugarRush.ts";
import * as ARCADE from "./venues/nightlife/arcadeBar.ts";
import * as LA_NOCHE from "./venues/nightlife/laNoche.ts";
import * as HORN from "./venues/nightlife/jazzClub.ts";
import * as BACK from "./venues/nightlife/backRoom.ts";
import * as TIKI from "./venues/nightlife/tikiBar.ts";
import * as LAB from "./venues/dining/espressoLab.ts";
import * as ROOF from "./minigames/hotelRooftop.ts";
import * as BOOKS from "./venues/dining/bookshop.ts";
import * as SUCRE from "./venues/dining/patisserie.ts";
import * as SURF from "./venues/water/surfShack.ts";
import * as DRIVE from "./venues/outdoors/driveIn.ts";
import * as CELLAR from "./venues/nightlife/wineBar.ts";
import * as DOME from "./venues/outdoors/dome.ts";
import * as KAMAYAN from "./venues/outdoors/kamayanHall.ts";
import * as LUNE from "./venues/nightlife/lune.ts";
import * as GALLERIA from "./venues/outdoors/galleria.ts";
import * as RINK from "./venues/outdoors/rollerRink.ts";
import { COUCH_SEATS } from "./venues/nightlife/greenHaze.ts";
import * as SKATEPARK from "./venues/outdoors/skatepark.ts";
import * as GRIDIRON from "./minigames/gridiron.ts";
import * as RANGE from "./minigames/drivingRange.ts";
import * as GYM from "./venues/outdoors/gym.ts";
import * as MARINA from "./venues/water/marina.ts";
import * as COURTSIDE from "./venues/outdoors/courtside.ts";
import * as COVE from "./venues/water/mermaidCove.ts";
import * as DINER from "./venues/dining/skateDiner.ts";
import { PARLOR, SALON } from "./venues/dining/salon.ts";
import * as STADIUM from "./venues/outdoors/stadium.ts";
import { BENCH_SEATS as LINKS_BENCH } from "./venues/water/lagoonLinks.ts";
import {
  FOUNTAIN,
  SQUARE_BENCHES,
  SQUARE_BENCH_HEIGHT,
} from "./city/layout.ts";
import { BLANKET_SEATS } from "./city/street/blankets.ts";
import { BENCH_SEATS } from "./venues/outdoors/bowlingAlley.ts";
import { BOOTH_SEATS, MIC } from "./karaoke/karaoke.ts";
import * as WAREHOUSE from "./venues/nightlife/warehouse.ts";
import * as ORBIT from "./venues/nightlife/orbit.ts";
import {
  STOOL_XS as VELVET_STOOL_XS,
  STOOL_Z as VELVET_STOOL_Z,
} from "./venues/nightlife/velvetRoom.ts";
import { yawTowards, pointInPolygon, type Vec2 } from "./core/walk.ts";
import { areaOf, isBlocked } from "./area.ts";
import { ROOMS } from "./rooms.ts";
import {
  APPROACH_RADIUS,
  openApproach,
  walkClear,
} from "./core/seatApproach.ts";
import { portalAt } from "./portals.ts";

/**
 * Chairs, stools and sofas a player can sit on. Tapping one walks the player
 * to `approach` (on the floor, in front of the seat), then seats them at
 * `at` facing `yaw`. `height` is the top of the seat cushion in meters.
 */
export type Seat = {
  /** Unique across the game; home seats end in the furniture index. */
  id: string;
  room: RoomId;
  /** Where the seat is, in room meters, and the way she faces seated (radians). */
  at: Vec2;
  height: number;
  yaw: number;
  /** The floor spot she walks to first; `SEATS` moves it onto open floor. */
  approach: Vec2;
  /** A bed: she lies back on it instead of sitting. */
  lie?: true;
  /** The clip she holds seated here instead of her own pick: hands on the
   * table at a cafe, typing at a desk. */
  hold?: string;
};

/** Hands on the table, at a cafe (Mixamo Seated-Idle-With-Hands-On-A-Table). */
const TABLE_IDLE = "sit-at-table";
/** Typing at a desk (Mixamo Typing_Sitting-At-A-Computer-And-Typing). */
const DESK_IDLE = "seat-typing";
/** Gives every seat the hands-on-table sitting pose. */
const atTable = (seats: readonly Seat[]): Seat[] =>
  seats.map((s) => ({ ...s, hold: TABLE_IDLE }));

/** A seat at `at` facing `facing`. `from` is the open side you walk up from:
 * behind a stool at a bar or table, in front of a sofa against a wall. */
function seat(
  id: string,
  room: RoomId,
  at: Vec2,
  height: number,
  facing: Vec2,
  from: "behind" | "front" = "behind",
): Seat {
  const yaw = yawTowards(at, facing);
  const out = from === "front" ? 0.5 : -0.5;
  return {
    id,
    room,
    at,
    height,
    yaw,
    approach: [at[0] + Math.sin(yaw) * out, at[1] + Math.cos(yaw) * out],
  };
}

/** Cafe table centers (room meters) shared by the three food rooms, a chair each side. */
export const FOOD_TABLES: readonly Vec2[] = [
  [-2.5, 3.4],
  [0, 4.3],
  [2.5, 3.4],
];
/** Cushion height (m) of the chairs in the three food rooms. */
export const FOOD_CHAIR_HEIGHT = 0.5;
/** Chairs a regular already sits in: one at the left table, one at the
 * right, so they aren't offered to the player. */
export const FOOD_DINERS: readonly { table: number; side: -1 | 1 }[] = [
  { table: 0, side: -1 },
  { table: 2, side: 1 },
];
/** The rooms that share the `FOOD_TABLES` layout. */
const FOOD_ROOMS: RoomId[] = ["filipino-joint", "boba-matcha", "ube-bakery"];

/** Two chairs (left and right) at each table of every food room. */
const foodSeats = FOOD_ROOMS.flatMap((room) =>
  FOOD_TABLES.flatMap(([x, z], t) =>
    ([-1, 1] as const)
      .filter(
        (side) => !FOOD_DINERS.some((d) => d.table === t && d.side === side),
      )
      .map((side) =>
        seat(
          `${room}-table${t}-${side < 0 ? "l" : "r"}`,
          room,
          [x + side * 0.75, z],
          FOOD_CHAIR_HEIGHT,
          [x, z],
        ),
      ),
  ),
);

// Velvet Room bar stools face the bar
const velvetStools = VELVET_STOOL_XS.map((x, i) =>
  seat(`velvet-stool-${i}`, "velvet-room", [x, VELVET_STOOL_Z], 0.8, [x, -5]),
);

// Pulse: two banquettes along the right wall (seat front at x = 5.85), facing into the club
const pulseBanquettes = [-2.4, 1.8].flatMap((z, b) =>
  [-0.6, 0.6].map((dz, i) =>
    seat(
      `pulse-banquette-${b}-${i}`,
      "pulse",
      [5.85, z + dz],
      0.6,
      [0, z + dz],
      "front",
    ),
  ),
);

// The Skylark: stools along the bar, and the lounge sofa facing the deck
const skylarkSeats = [
  ...STOOL_XS.map((x, i) =>
    seat(`skylark-stool-${i}`, "rooftop-bar", [x, STOOL_Z], 0.8, [x, -5]),
  ),
  ...SOFA.cushions.map((at, i) =>
    seat(`skylark-sofa-${i}`, "rooftop-bar", at, 0.45, [0, at[1]], "front"),
  ),
];

// Sugar Rush: stools at the bar on the east wall, inflatable chairs facing
// the dance floor along the west
const sugarRushSeats = [
  ...STOOL_ZS.map((z, i) =>
    seat(`sugar-rush-stool-${i}`, "sugar-rush", [STOOL_X, z], 0.8, [5.5, z]),
  ),
  ...CHAIR_ZS.map((z, i) =>
    seat(
      `sugar-rush-chair-${i}`,
      "sugar-rush",
      [CHAIR_X, z],
      0.45,
      [0, z],
      "front",
    ),
  ),
];

// Bassline: stools at the pallet bar, crate benches along the east wall
const warehouseSeats = [
  ...WAREHOUSE.STOOL_ZS.map((z, i) =>
    seat(`warehouse-stool-${i}`, "warehouse", [WAREHOUSE.STOOL_X, z], 0.8, [
      -7,
      z,
    ]),
  ),
  ...WAREHOUSE.BENCH_ZS.map((z, i) =>
    seat(
      `warehouse-bench-${i}`,
      "warehouse",
      [WAREHOUSE.BENCH_X, z],
      0.45,
      [0, z],
      "front",
    ),
  ),
];

// The Karaoke Loft: booth seats along both walls, turned to watch the stage
const karaokeSeats = BOOTH_SEATS.map((at, i) =>
  seat(`karaoke-booth-${i}`, "karaoke", at, 0.45, MIC, "front"),
);

// Glow Bowl: benches behind the approaches, facing the lanes
const bowlingSeats = BENCH_SEATS.map((at, i) =>
  seat(`bowling-bench-${i}`, "bowling", at, 0.45, [at[0], 0]),
);

// Player 2: stools at the bar
const arcadeSeats = ARCADE.STOOL_ZS.map((z, i) =>
  seat(`arcade-stool-${i}`, "arcade-bar", [ARCADE.STOOL_X, z], 0.8, [6, z]),
);

// Orbit 9: stools at the soda bar, chairs round the lounge tables
const orbitSeats = [
  ...ORBIT.STOOL_ZS.map((z, i) =>
    seat(`orbit-stool-${i}`, "orbit", [ORBIT.STOOL_X, z], 0.8, [
      ORBIT.BAR.front,
      z,
    ]),
  ),
  ...ORBIT.LOUNGE_CHAIRS.map(({ at, table }, i) =>
    seat(`orbit-chair-${i}`, "orbit", at, 0.5, ORBIT.LOUNGE_TABLES[table]),
  ),
];

// the Midnight Horn: stools at the bar, a chair at each table facing the
// stage across it
const jazzSeats = [
  ...HORN.STOOL_ZS.map((z, i) =>
    seat(`jazz-stool-${i}`, "jazz-club", [HORN.STOOL_X, z], 0.8, [
      HORN.BAR.x0,
      z,
    ]),
  ),
  ...HORN.TABLES.map(([x, z], i) =>
    seat(`jazz-chair-${i}`, "jazz-club", [x, z + 0.85], 0.45, [x, z]),
  ),
];

// Cellar 214: bar stools, and high stools either side of each barrel
const cellarSeats = [
  ...CELLAR.STOOL_XS.map((x, i) =>
    seat(`cellar-stool-${i}`, "wine-bar", [x, CELLAR.STOOL_Z], 0.8, [
      x,
      CELLAR.BAR.z1,
    ]),
  ),
  ...CELLAR.BARRELS.flatMap(([x, z], b) =>
    ([-1, 1] as const).map((side) =>
      seat(
        `cellar-barrel-${b}-${side < 0 ? "w" : "e"}`,
        "wine-bar",
        [x + side * 0.85, z],
        0.8,
        [x, z],
      ),
    ),
  ),
];

// the Starlite Drive-In: picnic benches, facing the screen side to side
const driveInSeats = DRIVE.TABLES.flatMap(([x, z], t) =>
  ([-1, 1] as const).map((side) =>
    seat(
      `drive-in-bench-${t}-${side < 0 ? "n" : "s"}`,
      "drive-in",
      [x, z + side * 0.3],
      0.45,
      [x, z],
    ),
  ),
);

// Swell Surf Co.: beach chairs facing the water
const surfSeats = SURF.CHAIRS.map(([x, z], i) =>
  seat(`surf-chair-${i}`, "surf-shack", [x, z], 0.35, [x, z - 1], "front"),
);

// Gallery 44: the bench, a seat each side facing the long walls
const gallerySeats = ([-1, 1] as const).flatMap((side) =>
  [-0.6, 0.6].map((x, i) =>
    seat(
      `gallery-bench-${side < 0 ? "n" : "s"}${i}`,
      "gallery",
      [x, side * 0.15],
      0.45,
      [x, side * 5],
      "front",
    ),
  ),
);

// Sucre: a chair either side of each cafe table
const sucreSeats = SUCRE.TABLES.flatMap(([x, z], t) =>
  ([-1, 1] as const).map((side) =>
    seat(
      `sucre-table${t}-${side < 0 ? "l" : "r"}`,
      "patisserie",
      [x + side * 0.75, z],
      FOOD_CHAIR_HEIGHT,
      [x, z],
    ),
  ),
);

// Dog-Ear Books: the armchairs by the fire
const bookshopSeats = BOOKS.ARMCHAIRS.map(({ at: [x, z], dir }, i) =>
  seat(`books-armchair-${i}`, "bookshop", [x, z], 0.45, [x, z + dir], "front"),
);

// the Marquise Rooftop: loungers to lie back on, the hot tub, the pool bar's
// stools and the cabanas' daybeds
const rooftopSeats: Seat[] = [
  ...ROOF.LOUNGERS.map((x, i): Seat => ({
    id: `roof-lounger-${i}`,
    room: "hotel-rooftop",
    at: [x, ROOF.LOUNGER_Z],
    height: 0.34, // the sun bed's seat (0.26) plus its cushion
    yaw: 0,
    approach: [x + 0.75, ROOF.LOUNGER_Z],
    lie: true,
  })),
  ...ROOF.TUB_SEATS.map((a, i) => {
    const [cx, cz] = ROOF.TUB;
    const r = ROOF.TUB_SEAT_RADIUS;
    return seat(
      `roof-tub-${i}`,
      "hotel-rooftop",
      [cx + Math.cos(a) * r, cz + Math.sin(a) * r],
      0.32,
      ROOF.TUB,
    );
  }),
  ...ROOF.STOOL_ZS.map((z, i) =>
    seat(`roof-stool-${i}`, "hotel-rooftop", [ROOF.STOOL_X, z], 0.8, [
      ROOF.BAR.x1,
      z,
    ]),
  ),
  ...ROOF.CABANAS.flatMap(([x, z], c) =>
    [-0.45, 0.45].map((dz, k) =>
      seat(
        `roof-cabana-${c}-${k}`,
        "hotel-rooftop",
        [x - 0.68, z + dz],
        0.45,
        [x - 2, z + dz],
        "front",
      ),
    ),
  ),
];

// Espresso Lab: a chair either side of each cafe table
const labSeats = LAB.TABLES.flatMap(([x, z], t) =>
  ([-1, 1] as const).map((side) =>
    seat(
      `lab-table${t}-${side < 0 ? "l" : "r"}`,
      "espresso-lab",
      [x + side * 0.75, z],
      FOOD_CHAIR_HEIGHT,
      [x, z],
    ),
  ),
);

// the Coconut Grove: bar stools, and the rattan lounges round the fire
const tikiSeats = [
  ...TIKI.STOOL_XS.map((x, i) =>
    seat(`tiki-stool-${i}`, "tiki-bar", [x, TIKI.STOOL_Z], 0.8, [
      x,
      TIKI.BAR.z1,
    ]),
  ),
  ...TIKI.LOUNGES.flatMap(({ at: [x, z] }, i) =>
    [-0.5, 0.5].map((dx, k) =>
      seat(
        `tiki-lounge-${i}-${k}`,
        "tiki-bar",
        [x + dx, z],
        0.45,
        [x + dx, TIKI.FIRE[1]],
        "front",
      ),
    ),
  ),
];

/** Seats of the back room: bar stools and booth benches. */
const backRoomSeats = [
  ...BACK.STOOL_XS.map((x, i) =>
    seat(`back-stool-${i}`, "back-room", [x, BACK.STOOL_Z], 0.8, [
      x,
      BACK.BAR.z1,
    ]),
  ),
  ...BACK.BOOTHS.flatMap(({ table: [x, z] }, i) => [
    seat(`back-booth-${i}-a`, "back-room", [x - 1.0, z - 0.6], 0.45, [
      x,
      z - 0.6,
    ]),
    seat(`back-booth-${i}-b`, "back-room", [x - 1.0, z + 0.6], 0.45, [
      x,
      z + 0.6,
    ]),
  ]),
];

// La Noche: stools at the bar, and chairs at the tables facing the floor
const laNocheSeats = [
  ...LA_NOCHE.STOOL_ZS.map((z, i) =>
    seat(`la-noche-stool-${i}`, "la-noche", [LA_NOCHE.STOOL_X, z], 0.8, [6, z]),
  ),
  ...LA_NOCHE.TABLE_SEATS.map((at, i) =>
    seat(`la-noche-chair-${i}`, "la-noche", at, 0.45, LA_NOCHE.DANCE, "front"),
  ),
];

// Downtown Plaza: benches round the fountain, two to a bench, facing it
const squareSeats = SQUARE_BENCHES.flatMap(({ at: [x, z], yaw }, b) =>
  [-0.5, 0.5].map((along, i) => {
    // along the bench: perpendicular to the way it faces
    const at: Vec2 = [x + Math.cos(yaw) * along, z - Math.sin(yaw) * along];
    return seat(
      `square-bench-${b}-${i}`,
      "city",
      at,
      SQUARE_BENCH_HEIGHT,
      [FOUNTAIN.x, FOUNTAIN.z],
      "front",
    );
  }),
);

// The park's band shell: a spot on each picnic blanket in front of the stage
const parkSeats: Seat[] = BLANKET_SEATS.map((b) =>
  seat(b.id, "city", b.at, 0.45, [b.at[0], b.at[1] + 5]),
);

// Lagoon Links: the bench on the concourse, facing the course
const linksSeats = LINKS_BENCH.map((at, i) =>
  seat(`mini-golf-bench-${i}`, "mini-golf", at, 0.45, [at[0], 0], "front"),
);

// The Dome's courtside bench and the Stadium's dugout, facing the play
const sportsSeats = [
  ...DOME.BENCH_SEATS.map((at, i) =>
    seat(`dome-bench-${i}`, "dome", at, 0.45, [0, at[1]], "front"),
  ),
  ...STADIUM.DUGOUT_SEATS.map((at, i) =>
    seat(`stadium-dugout-${i}`, "stadium", at, 0.45, [0, at[1]], "front"),
  ),
];

// Lune Tasting Room: the chairs at its tables for two, less the date already
// under way
const luneSeats = LUNE.CHAIRS.flatMap(({ at, facing, table }, i) =>
  table === LUNE.DATE_TABLE
    ? []
    : [seat(`lune-chair-${i}`, "lune", at, LUNE.CHAIR_HEIGHT, facing)],
);

// Lechon and Kamayan Hall: the benches down both sides of the boodle table,
// and the videoke sofa
const kamayanSeats = [
  ...KAMAYAN.TABLE_SEATS.flatMap(({ at, facing }, i) =>
    KAMAYAN.DINER_SEATS.includes(i)
      ? []
      : [seat(`kamayan-bench-${i}`, "kamayan-hall", at, 0.45, facing)],
  ),
  ...[4.8, 5.6].map((x, i) =>
    seat(
      `kamayan-sofa-${i}`,
      "kamayan-hall",
      [x, KAMAYAN.SOFA.z1 - 0.1],
      0.45,
      KAMAYAN.VIDEOKE,
      "front",
    ),
  ),
];

// The Galleria: benches round the atrium fountain, chairs in the food court
const galleriaSeats = [
  ...GALLERIA.ATRIUM_BENCHES.flatMap(([x, z], b) =>
    [-0.5, 0.5].map((dx, i) =>
      seat(
        `galleria-bench-${b}-${i}`,
        "galleria",
        [x + dx, z],
        0.45,
        GALLERIA.FOUNTAIN,
      ),
    ),
  ),
  ...GALLERIA.TABLE_SEATS.flatMap(({ at, facing }, i) =>
    GALLERIA.DINER_SEATS.includes(i)
      ? []
      : [seat(`galleria-chair-${i}`, "galleria", at, 0.45, facing)],
  ),
];

// The Roller Disco: benches along the south wall, facing the rink
const rinkSeats = RINK.BENCH_SEATS.map((at, i) =>
  seat(`roller-rink-bench-${i}`, "roller-rink", at, 0.45, [at[0], 0], "front"),
);

// Concrete Wave: the bleachers, facing the half-pipe
const skateparkSeats = SKATEPARK.BLEACHER_SEATS.map((at, i) =>
  seat(`skatepark-bleacher-${i}`, "skatepark", at, 0.45, [at[0], 0], "front"),
);

// The Gridiron's sideline bench, the range's benches behind the bays and
// the gym's benches by its door, all facing the play
const moreSportsSeats = [
  ...GRIDIRON.BENCH_SEATS.map((at, i) =>
    seat(`gridiron-bench-${i}`, "gridiron", at, 0.45, [0, at[1]], "front"),
  ),
  ...RANGE.BENCH_SEATS.map((at, i) =>
    seat(`driving-range-bench-${i}`, "driving-range", at, 0.45, [at[0], -10]),
  ),
  ...GYM.BENCH_SEATS.map((at, i) =>
    seat(`gym-bench-${i}`, "gym", at, 0.45, [at[0], 0], "front"),
  ),
  // Starboard Marina: stools at the yacht club bar, benches facing the yachts
  ...MARINA.BAR_STOOLS.map((at, i) =>
    seat(`marina-stool-${i}`, "marina", at, 0.75, [at[0], MARINA.BAR.z1]),
  ),
  // the salon's styling chairs face the mirrors; the parlor's piercing chair
  ...SALON.chairs.map((at, i) =>
    seat(
      `salon-chair-${i}`,
      "salon",
      at,
      0.55,
      [at[0], SALON.bounds.z0],
      "front",
    ),
  ),
  seat("piercing-chair", "piercing", PARLOR.chair, 0.55, [0, 0], "front"),
  // the diner's counter stools and booth benches
  ...DINER.STOOLS.map((at, i) =>
    seat(`skate-diner-stool-${i}`, "skate-diner", at, 0.75, [at[0], -5]),
  ),
  ...DINER.BOOTH_SEATS.map(({ at, facing }, i) =>
    seat(`skate-diner-booth-${i}`, "skate-diner", at, 0.45, facing),
  ),
  ...COVE.LOG_SEATS.map((at, i) =>
    seat(`mermaid-cove-log-${i}`, "mermaid-cove", at, 0.4, [at[0], 0], "front"),
  ),
  ...COURTSIDE.BENCH_SEATS.map((at, i) =>
    seat(`courtside-bench-${i}`, "courtside", at, 0.45, [0, at[1]], "front"),
  ),
  ...MARINA.BENCH_SEATS.map((at, i) =>
    seat(`marina-bench-${i}`, "marina", at, 0.45, [at[0], 0], "front"),
  ),
];

// Green Haze: the velvet couches round each table, loungers reclined
const hazeSeats = COUCH_SEATS.filter((s) => !s.taken).map((s) => ({
  ...seat(s.id, "green-haze", s.at, 0.45, s.facing, "front"),
  hold: "sit-reclined",
}));

/** Every seat before the open-approach pass (`withOpenApproach`). */
const RAW_SEATS: readonly Seat[] = [
  ...atTable(foodSeats),
  ...velvetStools,
  ...pulseBanquettes,
  ...skylarkSeats,
  ...sugarRushSeats,
  ...warehouseSeats,
  ...karaokeSeats,
  ...bowlingSeats,
  ...arcadeSeats,
  ...orbitSeats,
  ...laNocheSeats,
  ...jazzSeats,
  ...backRoomSeats,
  ...tikiSeats,
  ...atTable(labSeats),
  ...rooftopSeats,
  ...bookshopSeats,
  ...atTable(sucreSeats),
  ...gallerySeats,
  ...surfSeats,
  ...driveInSeats,
  ...cellarSeats,
  ...squareSeats,
  ...parkSeats,
  ...linksSeats,
  ...sportsSeats,
  ...kamayanSeats,
  ...atTable(luneSeats),
  ...galleriaSeats,
  ...rinkSeats,
  ...skateparkSeats,
  ...moreSportsSeats,
  ...hazeSeats,
];

/**
 * Moves each seat's approach point to open floor in front of the seat or
 * beside it, never behind (seatApproach.ts); a seat with neither keeps its
 * own. Beds are walked up to from the side already.
 */
function withOpenApproach(
  seats: readonly Seat[],
  /** More floor she can't stand on: the apartment's furniture. */
  covered: (p: Vec2, seat: Seat) => boolean = () => false,
): Seat[] {
  return seats.map((s) => {
    const room = ROOMS[s.room];
    const area = areaOf(room);
    const others = seats
      .filter((o) => o !== s && o.room === s.room)
      .map((o) => o.at);
    const stand = (p: Vec2): boolean =>
      pointInPolygon(room.walkable, p) &&
      !isBlocked(area, p) &&
      !portalAt(area, p) &&
      !covered(p, s);
    // the walker steers straight, so a spot is only any use if it is a clear
    // walk from the seat's own approach (which every room's tests reach)
    if (s.lie) {
      // a bed keeps its side unless another piece crowds it, then the far side
      const far: Vec2 = [
        2 * s.at[0] - s.approach[0],
        2 * s.at[1] - s.approach[1],
      ];
      const side = [s.approach, far].find(stand);
      return side ? { ...s, approach: side } : s;
    }
    const clearFrom = s.approach;
    const approach = openApproach(
      s.at,
      s.yaw,
      others,
      (p) => stand(p) && walkClear(clearFrom, p, stand),
    );
    return approach ? { ...s, approach } : s;
  });
}

// Hand overrides where the generic search picks an unreachable spot. For
// these seats the open aisle is 90 degrees clockwise from the seated yaw.
const AISLE_APPROACHES = new Set([
  "skylark-stool-0", // The lounge chair blocks the west side.
  "lab-table0-l", // The table blocks the back aisle from spawn.
  "lune-chair-4", // The adjacent table blocks the outside aisle.
]);

/** All seats, each with a walk-up point that is open floor. */
export const SEATS: readonly Seat[] = withOpenApproach(RAW_SEATS).map((s) => {
  if (!AISLE_APPROACHES.has(s.id)) return s;
  const yaw = s.yaw - Math.PI / 2;
  return {
    ...s,
    approach: [
      s.at[0] + Math.sin(yaw) * APPROACH_RADIUS,
      s.at[1] + Math.cos(yaw) * APPROACH_RADIUS,
    ],
  };
});

/** A folk NPC this close (m) to a seat counts as sitting on it. */
const OCCUPIED_RADIUS = 0.45;

/** True if a seated background NPC (venueFolk.ts) is already sitting on this seat. */
export function isSeatOccupiedByFolk(room: RoomId, at: Vec2): boolean {
  const folk = VENUE_FOLK[room];
  if (!folk) return false;
  return folk.some(
    (f) =>
      f.seat !== undefined &&
      Math.hypot(f.at[0] - at[0], f.at[1] - at[1]) < OCCUPIED_RADIUS,
  );
}

/** The seats in `room` that no background NPC already occupies. */
export function seatsIn(room: RoomId): readonly Seat[] {
  return SEATS.filter(
    (s) => s.room === room && !isSeatOccupiedByFolk(room, s.at),
  );
}

/** Where the apartment's grid starts on the floor (matches Apartment.tsx). */
export const HOME_ORIGIN: Vec2 = [-4, -3];

/**
 * The unit direction (x, z) a placed piece faces, by its quarter-turn
 * `rotation` 0 to 3; rotation 0 faces +z. Sofas seat two places along it.
 */
export const FACINGS: readonly Vec2[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** The floor point at the middle of a placed piece. */
export function centerOf(item: Furniture): Vec2 {
  const size = footprint(item.id, item.rotation);
  return [
    HOME_ORIGIN[0] + item.cell[0] + size.w / 2,
    HOME_ORIGIN[1] + item.cell[1] + size.d / 2,
  ];
}

/** How far (m) she stays from another piece of furniture when walking up to a seat. */
const PIECE_MARGIN = 0.3;

/** An office chair within this many meters of a desk's middle is pulled up to it. */
const DESK_REACH = 1.6;

/** How high a one-seat piece's seat is, meters. */
const SINGLE_SEAT_HEIGHT = { armchair: 0.5, stool: 0.6 } as const;

/** The beds you can lie on. */
const isBed = (id: Furniture["id"]): boolean =>
  id === "bed" || id === "bed-single";

/**
 * Seats for the apartment's furniture, wherever decorating put each piece:
 * sofas (two places each, facing out from the back), beds, desk chairs and
 * armchairs. Ids end in the piece's index, which the approach pass relies on.
 */
export function homeSeats(furniture: readonly Furniture[]): Seat[] {
  const out: Seat[] = [];
  const desks = furniture.filter((f) => f.id === "desk").map(centerOf);
  furniture.forEach((item, n) => {
    if (item.id === "office-chair") {
      // she sits facing the nearest desk and types; with none near, the way
      // the chair was turned
      const c = centerOf(item);
      const desk = desks
        .filter((d) => Math.hypot(d[0] - c[0], d[1] - c[1]) <= DESK_REACH)
        .sort(
          (a, b) =>
            Math.hypot(a[0] - c[0], a[1] - c[1]) -
            Math.hypot(b[0] - c[0], b[1] - c[1]),
        )[0];
      const face = FACINGS[item.rotation];
      const chair = seat(
        `home-chair-${n}`,
        "apartment",
        c,
        0.5,
        desk ?? [c[0] + face[0], c[1] + face[1]],
      );
      out.push(desk ? { ...chair, hold: DESK_IDLE } : chair);
      return;
    }
    if (item.id === "armchair" || item.id === "stool") {
      // one seat in the middle, facing the way the piece was turned
      const c = centerOf(item);
      const face = FACINGS[item.rotation];
      out.push(
        seat(
          `home-${item.id}-${n}`,
          "apartment",
          c,
          SINGLE_SEAT_HEIGHT[item.id],
          [c[0] + face[0], c[1] + face[1]],
          "front",
        ),
      );
      return;
    }
    if (item.id !== "sofa" && item.id !== "sofa-small" && !isBed(item.id))
      return;
    const size = footprint(item.id, item.rotation);
    const [cx, cz] = centerOf(item);
    const facing = FACINGS[item.rotation];
    const along: Vec2 = [facing[1], -facing[0]];
    if (isBed(item.id)) {
      // lie down the middle, head to the headboard, feet toward the facing
      // side; walk up from whichever long side is nearer the room's middle
      const half = Math.min(size.w, size.d) / 2 + 0.35;
      const side = along[0] * cx + along[1] * cz > 0 ? -1 : 1;
      out.push({
        id: `home-bed-${n}`,
        room: "apartment",
        at: [cx, cz],
        height: 0.6,
        yaw: yawTowards([cx, cz], [cx + facing[0], cz + facing[1]]),
        approach: [cx + along[0] * half * side, cz + along[1] * half * side],
        lie: true,
      });
      return;
    }
    // two places along a sofa; a loveseat is narrower
    const reach = item.id === "sofa" ? 0.6 : 0.45;
    for (const k of [-reach, reach]) {
      const at: Vec2 = [cx + along[0] * k, cz + along[1] * k];
      out.push(
        seat(
          `home-sofa-${n}-${k < 0 ? "l" : "r"}`,
          "apartment",
          at,
          0.5,
          [at[0] + facing[0], at[1] + facing[1]],
          "front",
        ),
      );
    }
  });
  // she can't stand within a step of another piece (a desk in front of its chair)
  const rects = furniture
    .map((f, n) => ({ f, n }))
    .filter(
      ({ f }) =>
        !FURNITURE_CATALOG[f.id].wall && FURNITURE_CATALOG[f.id].height >= 0.3,
    )
    .map(({ f, n }) => {
      const size = footprint(f.id, f.rotation);
      const [cx, cz] = centerOf(f);
      return {
        n,
        cx,
        cz,
        hw: size.w / 2 + PIECE_MARGIN,
        hd: size.d / 2 + PIECE_MARGIN,
      };
    });
  return withOpenApproach(out, (p, s) => {
    // a seat's own piece is no obstacle (ids end `-<piece>` or `-<piece>-l`)
    const own = Number(/^home-[a-z]+-(\d+)/.exec(s.id)?.[1]);
    return rects.some(
      (r) =>
        r.n !== own &&
        Math.abs(p[0] - r.cx) < r.hw &&
        Math.abs(p[1] - r.cz) < r.hd,
    );
  });
}
