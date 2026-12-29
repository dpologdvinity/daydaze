// The people who fill the venues dressed in #674 (hospital, jail, dealership,
// laser tag, thrift temple): staff at their posts, patrons waiting, browsing
// or chatting. Pure data, shared by the client (shared/VenuePeople.tsx draws
// each as a tappable NPC) and the test that keeps them on the floor.
// `at` is room-local [x, y, z] meters (y is 0 unless she sits on a raised
// seat); `rot` turns her about y in radians (0 faces +z, south; PI/2 faces +x,
// east; PI faces north). Their lines come from src/game/dialogue/ by role and
// VENUE_CONTEXT.

import type { DanceMoveId } from "../dance/moves.ts";
import { DEFAULT_LOOK, type Look, type Mood } from "../avatar/look.ts";
import type { DialogueContext, DialogueRole } from "../dialogue/types.ts";
import type { RoomId } from "../rooms.ts";

/** One placed venue person. */
export type VenuePerson = {
  /** Shown on her tap prompt. */
  name: string;
  /** Picks which handwritten dialogue lines she speaks. */
  role: DialogueRole;
  look: Look;
  mood: Mood;
  /** A held sit pose (STILL_CLIPS id) for `mood: "sit"`. */
  hold?: string;
  /** An emote she loops, such as "chatting". */
  move?: DanceMoveId;
  at: readonly [number, number, number];
  rot: number;
  /** Picks her face and offsets her idle timing. */
  seed: number;
  /** Full doll in front of the camera, cheap figure behind. */
  figure: "doll" | "crowd";
};

// The look fields a row sets; the rest come from DEFAULT_LOOK.
type Spec = Pick<Look, "hairStyle" | "hairColor" | "outfit" | "outfitColor"> &
  Partial<Pick<Look, "skin" | "body" | "shadow">>;

/** A full Look from a row's partial spec. */
const look = (spec: Spec): Look => ({ ...DEFAULT_LOOK, ...spec });

/** The dialogue context (venue and neighborhood) used for each venue's people. */
export const VENUE_CONTEXT: Partial<Record<RoomId, DialogueContext>> = {
  hospital: { venue: "hospital", neighborhood: "downtown" },
  jail: { venue: "jail", neighborhood: "downtown" },
  dealership: { venue: "dealership", neighborhood: "uptown" },
  "thrift-temple": { venue: "thrift-temple", neighborhood: "arts-district" },
  "laser-tag": { venue: "laser-tag", neighborhood: "arts-district" },
};

// shared outfit colors and row extras
const SCRUBS = "#3aa6a0";
const ORANGE = "#e8772e";
const COAT = "#eef2f2";
const SIT = { mood: "sit", hold: "sit-upright" } as const;
const CHAT = { move: "chatting" } as const;
const FRONT = { figure: "doll" } as const;

/** One person; keeps the rows below short. Defaults: idle mood, cheap "crowd"
 * figure; `extra` overrides mood, hold, move or figure. */
function p(
  name: string,
  role: DialogueRole,
  spec: Spec,
  at: readonly [number, number, number],
  rot: number,
  seed: number,
  extra: Partial<Pick<VenuePerson, "mood" | "hold" | "move" | "figure">> = {},
): VenuePerson {
  return {
    name,
    role,
    look: look(spec),
    mood: "idle",
    figure: "crowd",
    at,
    rot,
    seed,
    ...extra,
  };
}

/** A quarter turn: faces +x (east). -H faces -x (west). */
const H = Math.PI / 2;

/** The people in each venue, by room. */
export const VENUE_PEOPLE: Partial<Record<RoomId, readonly VenuePerson[]>> = {
  hospital: [
    // staff: a nurse behind the counter, a doctor reading a chart by the bed
    p(
      "Nurse Pam",
      "nurse",
      {
        hairStyle: "messy-bun",
        hairColor: "#3a2216",
        outfit: "white-tee",
        outfitColor: SCRUBS,
        skin: "#c48d68",
      },
      [3, 0, -3.65],
      0,
      9101,
      FRONT,
    ),
    p(
      "Dr. Imani",
      "nurse",
      {
        hairStyle: "afro",
        hairColor: "#1b1014",
        outfit: "suit",
        outfitColor: COAT,
        skin: "#633c29",
      },
      [-1.5, 0, -1.9],
      -H,
      9102,
      FRONT,
    ),
    // waiting: two on the sofa, one in the wheelchair, a visitor at the bed
    p(
      "Sol",
      "patient",
      {
        hairStyle: "crop",
        hairColor: "#2a1a10",
        outfit: "hoodie-bikers",
        outfitColor: "#5a6b8c",
        skin: "#e6b48e",
      },
      [4.8, 0, 0.6],
      -H,
      9103,
      { ...SIT, hold: "sit-arms-crossed" },
    ),
    p(
      "Ro",
      "patient",
      {
        hairStyle: "twin-tails",
        hairColor: "#c9a0ff",
        outfit: "denim-shirt",
        outfitColor: "#4a6fa5",
        skin: "#dfbba0",
      },
      [4.8, 0, 1.4],
      -H,
      9104,
      { ...SIT, hold: "sit-upright" },
    ),
    p(
      "Mr. Abe",
      "patient",
      {
        hairStyle: "buzz",
        hairColor: "#9aa0a6",
        outfit: "striped-shirt",
        outfitColor: "#7a8c6a",
        skin: "#94603f",
      },
      [-5.2, 0.05, 2.9],
      H,
      9105,
      { ...SIT, hold: "sit-crossed" },
    ),
    p(
      "Lena",
      "patient",
      {
        hairStyle: "braids",
        hairColor: "#1b1014",
        outfit: "sundress",
        outfitColor: "#e8b04a",
        skin: "#523b31",
      },
      [-4.5, 0, -2],
      H,
      9106,
      CHAT,
    ),
  ],
  jail: [
    // inmates at two card tables on the bolted stools, two more standing or
    // chatting along the west side, and the guard by the door
    p(
      "Tay",
      "inmate",
      {
        hairStyle: "locs",
        hairColor: "#1b1014",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#79513f",
        body: "masculine",
      },
      [-1.8, 0, -0.2],
      Math.PI,
      9201,
      SIT,
    ),
    p(
      "Gus",
      "inmate",
      {
        hairStyle: "buzz",
        hairColor: "#5a4030",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#efd0b1",
        body: "masculine",
      },
      [-0.6, 0, -1.6],
      0,
      9202,
      SIT,
    ),
    p(
      "Mina",
      "inmate",
      {
        hairStyle: "pixie",
        hairColor: "#1b1014",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#d4ac8a",
      },
      [1.2, 0, -1.6],
      0,
      9203,
      SIT,
    ),
    p(
      "Dev",
      "inmate",
      {
        hairStyle: "crew",
        hairColor: "#1b1014",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#a97154",
        body: "masculine",
      },
      [2.4, 0, -0.2],
      Math.PI,
      9204,
      SIT,
    ),
    p(
      "Cass",
      "inmate",
      {
        hairStyle: "high-pony",
        hairColor: "#7a3a1a",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#f1d8d2",
      },
      [-5.2, 0, -1.6],
      -H,
      9205,
    ),
    p(
      "Rey",
      "inmate",
      {
        hairStyle: "bald",
        hairColor: "#1b1014",
        outfit: "overalls",
        outfitColor: ORANGE,
        skin: "#835b48",
        body: "masculine",
      },
      [-4.6, 0, 1.2],
      -H,
      9206,
      CHAT,
    ),
    p(
      "Officer Ruiz",
      "guard",
      {
        hairStyle: "crew",
        hairColor: "#1b1014",
        outfit: "suit",
        outfitColor: "#1f2b46",
        skin: "#c49b72",
        body: "masculine",
      },
      [-1.8, 0, 3],
      Math.PI,
      9207,
      FRONT,
    ),
  ],
  dealership: [
    // two waiting at the coffee table, one at the sales desk, and browsers in the aisle
    p(
      "Priya",
      "car-shopper",
      {
        hairStyle: "long-waves",
        hairColor: "#1b1014",
        outfit: "blouse",
        outfitColor: "#7a3a8c",
        skin: "#c99b84",
      },
      [-10.15, 0, 6.5],
      H,
      9301,
      SIT,
    ),
    p(
      "Walt",
      "car-shopper",
      {
        hairStyle: "swept",
        hairColor: "#7a7f86",
        outfit: "puffer",
        outfitColor: "#3a4a5a",
        skin: "#e7bfb0",
        body: "masculine",
      },
      [-8.65, 0, 6.5],
      -H,
      9302,
      SIT,
    ),
    p(
      "Bea",
      "car-shopper",
      {
        hairStyle: "curl-cloud",
        hairColor: "#2a1a10",
        outfit: "tracksuit-y2k",
        outfitColor: "#e0457b",
        skin: "#6c5049",
      },
      [9.1, 0, 6.35],
      Math.PI,
      9303,
      SIT,
    ),
    p(
      "Marcus",
      "cashier",
      {
        hairStyle: "quiff",
        hairColor: "#1b1014",
        outfit: "suit",
        outfitColor: "#2e7dff",
        skin: "#af7e63",
        body: "masculine",
      },
      [-5.4, 0, -2.4],
      H,
      9304,
      FRONT,
    ),
    p(
      "Jonah",
      "car-shopper",
      {
        hairStyle: "mop",
        hairColor: "#1b1014",
        outfit: "jeans",
        outfitColor: "#d8d4c8",
        skin: "#efd0b1",
        body: "masculine",
      },
      [-4.4, 0, -2.4],
      -H,
      9305,
      FRONT,
    ),
    p(
      "Nadia",
      "car-shopper",
      {
        hairStyle: "hijab",
        hairColor: "#2f6a5a",
        outfit: "sundress",
        outfitColor: "#e8d8a8",
        skin: "#c48d68",
      },
      [2, 0, -2.5],
      Math.PI,
      9306,
    ),
    p(
      "Thomas",
      "car-shopper",
      {
        hairStyle: "textured",
        hairColor: "#1b1014",
        outfit: "denim-shirt",
        outfitColor: "#6a8cc0",
        skin: "#633c29",
        body: "masculine",
      },
      [9, 0, -2.7],
      0.55,
      9307,
    ),
  ],
  "thrift-temple": [
    // a friend waiting on the sofa, a queue at the counter, browsers at the racks
    p(
      "Ollie",
      "thrift-shopper",
      {
        hairStyle: "shag",
        hairColor: "#c9507a",
        outfit: "striped-shirt",
        outfitColor: "#b9a06a",
        skin: "#f3d4c4",
      },
      [7.35, 0, -2.6],
      -H,
      9401,
      { ...SIT, hold: "sit-arms-crossed" },
    ),
    p(
      "Kit",
      "thrift-shopper",
      {
        hairStyle: "puffs",
        hairColor: "#1b1014",
        outfit: "baby-tee-mini",
        outfitColor: "#7dd6c0",
        skin: "#79513f",
      },
      [-5.3, 0, -5.9],
      -H,
      9402,
    ),
    p(
      "Lou",
      "thrift-shopper",
      {
        hairStyle: "mohawk",
        hairColor: "#36c2c9",
        outfit: "hoodie-bikers",
        outfitColor: "#3a2a5a",
        skin: "#e6b48e",
        body: "masculine",
      },
      [-5.3, 0, -4.9],
      -H,
      9403,
    ),
    p(
      "Wren",
      "thrift-shopper",
      {
        hairStyle: "locs",
        hairColor: "#3a2216",
        outfit: "fur",
        outfitColor: "#c8a45a",
        skin: "#523b31",
      },
      [-1.0, 0, -2.0],
      -H,
      9404,
      FRONT,
    ),
    p(
      "Sam",
      "thrift-shopper",
      {
        hairStyle: "bob",
        hairColor: "#1b1014",
        outfit: "puffer",
        outfitColor: "#c85a3a",
        skin: "#dfbba0",
      },
      [3.2, 0, -0.4],
      H,
      9405,
    ),
    p(
      "Dani",
      "thrift-shopper",
      {
        hairStyle: "twist-out",
        hairColor: "#1b1014",
        outfit: "cargo-crop",
        outfitColor: "#8a7a4a",
        skin: "#94603f",
      },
      [0.8, 0, 1.4],
      H,
      9406,
    ),
  ],
  "laser-tag": [
    // the desk by the door and players in glowing vests waiting for the next round
    p(
      "Vee",
      "ticket-cashier",
      {
        hairStyle: "high-pony",
        hairColor: "#ff4fb3",
        outfit: "white-tee",
        outfitColor: "#7a3cff",
        skin: "#d4ac8a",
      },
      [-5, 0, 7.1],
      0,
      9501,
      FRONT,
    ),
    p(
      "Jax",
      "tag-player",
      {
        hairStyle: "spiky-crop",
        hairColor: "#7dff6b",
        outfit: "tracksuit-y2k",
        outfitColor: "#1a1a2e",
        skin: "#a97154",
        body: "masculine",
      },
      [-8.4, 0, 5.8],
      H,
      9502,
      { ...CHAT, ...FRONT },
    ),
    p(
      "Mo",
      "tag-player",
      {
        hairStyle: "buns",
        hairColor: "#4fe3ff",
        outfit: "hoodie-bikers",
        outfitColor: "#ff4fb3",
        skin: "#f3d4c4",
      },
      [-7.4, 0, 6.1],
      -H,
      9503,
      CHAT,
    ),
    p(
      "Zed",
      "tag-player",
      {
        hairStyle: "mop",
        hairColor: "#ffd84f",
        outfit: "white-tee",
        outfitColor: "#4fe3ff",
        skin: "#c48d68",
        body: "masculine",
      },
      [8.2, 0, 5.6],
      -H,
      9504,
      CHAT,
    ),
    p(
      "Pia",
      "tag-player",
      {
        hairStyle: "twin-tails",
        hairColor: "#ff2f9a",
        outfit: "cargo-crop",
        outfitColor: "#7dff6b",
        skin: "#835b48",
      },
      [7.4, 0, 6.3],
      H,
      9505,
    ),
  ],
};
