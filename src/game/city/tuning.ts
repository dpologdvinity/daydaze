// Values to tune by ear and by profile. Components and pure modules read
// these; nothing else hardcodes them.
import {
  CHAT_DOLL_COUNT,
  CHAT_DOLL_RADIUS,
  CROWD_DRAW_RADIUS,
  PED_DOLL_COUNT,
  PED_DOLL_RADIUS,
  TREE_LOW_RANGE,
} from "./lod.ts";

/** Side of a streaming cell, in meters. */
export const CELL_SIZE = 64;
/** Cells within this many meters of the player are loaded. */
export const VIEW_RADIUS = 160;
/** The loaded set is rebuilt after the player moves this far, in meters. */
export const RELOAD_DISTANCE = 16;
/** Real neon point lights per quality tier; the world's key light is extra. */
export const POINT_LIGHTS = { low: 2, high: 4 } as const;
/** Intensity of each real neon point light (three.js units). */
export const LIGHT_INTENSITY = 6;
/** Reach (m) of each neon point light before it falls to zero. */
export const LIGHT_DISTANCE = 34;
/** Simulation rate for walking, in steps per second. */
export const SIM_HZ = 50;
/** New York bays are drawn on buildings this near the player, per tier. */
export const BAY_RANGE = { low: 50, high: 90 } as const;
/** On the low tier, street trees past this many meters are left out (balanced). */
export const TREE_LOW_FAR = TREE_LOW_RANGE.balanced;
/** At most this many walkers are drawn as dolls (Pedestrians.tsx), per tier
 * (performance defaults); balanced/visuals widen these via lod.ts. */
export const PEDESTRIAN_DOLLS = PED_DOLL_COUNT.performance;
/** How far (m) from the player the walkers' dolls are picked, per tier. */
export const PEDESTRIAN_DOLL_RADIUS = PED_DOLL_RADIUS.performance;
/** People in sidewalk conversations drawn as dolls (game/city/crowd/chatGroups.ts),
 * per tier (performance defaults), and pick radius (m). */
export const CHAT_DOLLS = CHAT_DOLL_COUNT.performance;
/** Pick radius (m) for those chat-group dolls. */
export const CHAT_RADIUS = CHAT_DOLL_RADIUS.performance;
/** Beyond the dolls: the rest of the crowd within this far, as small people. */
export const CROWD_RADIUS = CROWD_DRAW_RADIUS.balanced;
/** The crowd's cap per look (four looks), so at most four times this many. */
export const CROWD_CAP = 24;
