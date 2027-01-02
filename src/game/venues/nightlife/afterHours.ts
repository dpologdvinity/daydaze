// The hidden after-hours entrances to the two existing public nightlife rooms.
// Each has a nightly recurring window and two alternating atmospheres. The
// regular entrances and existing activities remain available at all hours.
import type { RoomId, Spawn } from "../../core/roomTypes.ts";
import type { Vec2 } from "../../core/walk.ts";
import { SPAWN as BACK_SPAWN } from "./backRoom.ts";
import { SPAWN as WAREHOUSE_SPAWN } from "./warehouse.ts";

type Theme = { label: string; color: string };
type AfterHoursRoute = {
  id: string;
  room: "back-room" | "warehouse";
  title: string;
  clue: string;
  activity: string;
  door: Vec2;
  approach: Vec2;
  /** Door face rotates from +z outward toward the alley. */
  yaw: number;
  spawn: Spawn;
  opens: number;
  closes: number;
  hours: string;
  themes: readonly [Theme, Theme];
};

/** Hidden doors on the existing paved back court and Bassline's alley. */
export const AFTER_HOURS = {
  "amber-door": {
    id: "amber-door",
    room: "back-room",
    title: "The lantern entrance",
    clue: "Walk the narrow passage between the Back Room and Skylark, then turn left into the paved rear court. Look for the amber lantern.",
    activity: "Play Crazy Eights with Odette. The bar has mocktails.",
    door: [151, -60.04],
    approach: [151, -62],
    yaw: Math.PI,
    spawn: { position: BACK_SPAWN, yaw: Math.PI },
    opens: 19,
    closes: 23,
    hours: "7–11 PM",
    themes: [
      { label: "Amber card lounge", color: "#ffb84e" },
      { label: "Violet card lounge", color: "#bf89ff" },
    ],
  },
  "steel-door": {
    id: "steel-door",
    room: "warehouse",
    title: "The cobalt entrance",
    clue: "Follow the alley behind Sugar Rush past the main Bassline entrance. Look for the blue lamp on its steel wall.",
    activity: "Try Bassline at the decks or dance on the floor.",
    door: [135.96, 76],
    approach: [133.5, 76],
    yaw: -Math.PI / 2,
    spawn: { position: WAREHOUSE_SPAWN, yaw: Math.PI },
    opens: 22,
    closes: 2,
    hours: "10 PM–2 AM",
    themes: [
      { label: "Cyan deck session", color: "#56eaff" },
      { label: "Magenta deck session", color: "#ff65cf" },
    ],
  },
} as const satisfies Record<string, AfterHoursRoute>;

export type AfterHoursId = keyof typeof AFTER_HOURS;
export const AFTER_HOURS_IDS: readonly AfterHoursId[] = [
  "amber-door",
  "steel-door",
];

/** The opening window is start-inclusive, closing-exclusive, on the city clock. */
export function afterHoursStatus(
  id: AfterHoursId,
  hour: number,
): { open: boolean; theme: Theme | null } {
  const route = AFTER_HOURS[id];
  if (!Number.isFinite(hour) || hour < 0 || hour >= 24)
    return { open: false, theme: null };
  const length = (route.closes - route.opens + 24) % 24;
  const elapsed = (hour - route.opens + 24) % 24;
  return elapsed < length
    ? { open: true, theme: route.themes[elapsed < length / 2 ? 0 : 1] }
    : { open: false, theme: null };
}

/** The alternate door is a nearby street interaction, never a remote warp.
 * Both venues are ordinary 13+ rooms; no account access or reward privilege changes. */
export function canEnterAfterHours(
  id: AfterHoursId,
  room: RoomId,
  venue: RoomId,
  position: { x: number; y: number; z: number },
  hour: number,
  onFoot: boolean,
): boolean {
  return (
    afterHoursStatus(id, hour).open &&
    nearAfterHoursDoor(id, room, venue, position, onFoot)
  );
}

/** Proximity also works outside the opening window so the board can show the closing notice. */
export function nearAfterHoursDoor(
  id: AfterHoursId,
  room: RoomId,
  venue: RoomId,
  position: { x: number; y: number; z: number },
  onFoot: boolean,
): boolean {
  const { approach } = AFTER_HOURS[id];
  return (
    onFoot &&
    room === "city" &&
    venue === "city" &&
    Math.abs(position.y) <= 0.6 &&
    Math.hypot(position.x - approach[0], position.z - approach[1]) <= 2
  );
}

/** Discovery flags are strictly cosmetic, with no additional reward or access authority. */
export function cleanAfterHoursVisits(raw: unknown): AfterHoursId[] {
  return Array.isArray(raw)
    ? [
        ...new Set(
          raw.filter((id): id is AfterHoursId =>
            AFTER_HOURS_IDS.some((known) => known === id),
          ),
        ),
      ]
    : [];
}

export function mergeAfterHoursVisits(
  base: readonly AfterHoursId[],
  incoming: readonly AfterHoursId[],
): readonly AfterHoursId[] {
  const merged = [...new Set([...base, ...incoming])];
  return merged.length === base.length ? base : merged;
}

export function discoverAfterHours<
  T extends { afterHoursVisits?: readonly AfterHoursId[] },
>(save: T, id: AfterHoursId): T {
  const before = save.afterHoursVisits ?? [];
  const afterHoursVisits = mergeAfterHoursVisits(before, [id]);
  return afterHoursVisits === before ? save : { ...save, afterHoursVisits };
}
