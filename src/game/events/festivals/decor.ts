// Shared festival overlay selection and local scene sites. Only the calendar
// decides eligibility; scene mounts use the same channel winners and never
// introduce new walkable obstacles or NPC collision bodies.
import type { ContentTier } from "../../core/age.ts";
import { LANTERN_STRINGS, STALLS } from "../../city/events/nightMarket.ts";
import {
  FESTIVALS,
  type FestivalDefinition,
  type FestivalDecorChannel,
  type FestivalId,
  type FestivalLocation,
} from "./registry.ts";
import { festivalPreviewSchedule, festivalSchedule } from "./schedule.ts";

/** A marked date reading from the client's shared city clock. */
export type DecorClock = {
  nowMs: number;
  source: "live" | "url-preview" | "dev-preview";
};
export type DecorWinner = {
  festival: FestivalId;
  channel: FestivalDecorChannel;
  priority: number;
  occurrence: string;
};

function sameLocation(a: FestivalLocation, b: FestivalLocation): boolean {
  return a.kind === "room"
    ? b.kind === "room" && a.room === b.room
    : b.kind === "neighborhood" && a.neighborhood === b.neighborhood;
}

/** Distinct channels compose. Within a channel use priority then stable ID.
 * Stage reservations use their own priority and exact session interval. */
export function festivalDecor(
  clock: DecorClock,
  tier: ContentTier,
  location: FestivalLocation,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): DecorWinner[] {
  const localDefinitions = definitions.filter((def) =>
    def.locations.some((l) => sameLocation(l, location)),
  );
  const rows =
    clock.source === "live"
      ? festivalSchedule(clock.nowMs, tier, localDefinitions)
      : festivalPreviewSchedule(
          clock.nowMs,
          tier,
          clock.source === "dev-preview",
          localDefinitions,
        );
  const chosen = new Map<FestivalDecorChannel, DecorWinner>();
  let stageId = "";
  for (const row of rows) {
    if (!row.on || !row.locations.some((l) => sameLocation(l, location)))
      continue;
    for (const decor of row.decor) {
      const session =
        decor.channel === "stage"
          ? row.sessions
              .filter(
                (s) =>
                  s.channel === "stage" &&
                  sameLocation(s.location, location) &&
                  clock.nowMs >= s.startMs &&
                  clock.nowMs < s.endMs &&
                  (clock.source === "dev-preview" || s.verified),
              )
              .sort(
                (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
              )[0]
          : undefined;
      if (decor.channel === "stage" && !session) continue;
      const priority = session?.priority ?? decor.priority;
      const old = chosen.get(decor.channel);
      const tieId = session?.id ?? row.occurrence.definitionId;
      const oldTieId = session ? stageId : old?.festival;
      if (
        !old ||
        priority > old.priority ||
        (priority === old.priority &&
          oldTieId !== undefined &&
          tieId.localeCompare(oldTieId) < 0)
      ) {
        chosen.set(decor.channel, {
          festival: row.occurrence.definitionId,
          channel: decor.channel,
          priority,
          occurrence: row.occurrence.id,
        });
        if (session) stageId = session.id;
      }
    }
  }
  return [...chosen.values()].sort((a, b) =>
    a.channel.localeCompare(b.channel),
  );
}

export type FixtureDetail = "low" | "high";
export type Point3 = readonly [number, number, number];
/** A fixture is local to its anchor. A stall kit dresses the roof of an
 * existing reserved stall footprint; it never creates a new solid counter. */
export type FestivalSite = {
  id: string;
  festival: FestivalId;
  location: FestivalLocation;
  channel: FestivalDecorChannel;
  kit: "lanterns" | "bunting" | "stall";
  at: Point3;
  yaw: number;
  width: number;
  compact?: boolean;
  palette: readonly [string, string, string];
  sign?: string;
  /** A themed ornamental roof or sign crest, independent of the fixture kit. */
  ornament?: "rosette";
  /** Optional slow localized shimmer; reduced motion keeps it steadily lit. */
  effect?: "shimmer";
  /** Optional existing audio cue, consumed only by the room audio owner. */
  sound?: "market" | "fair";
};

const marketString = LANTERN_STRINGS[0];
const lanternPalette = ["#a62239", "#e5ae52", "#ffe5a3"] as const;
const fairPalette = ["#d93879", "#3ed1c5", "#ffe4a0"] as const;
const marketLocation = {
  kind: "neighborhood",
  neighborhood: "chinatown-koreatown",
} as const;
const fairLocation = { kind: "room", room: "amusement-park" } as const;

/** Reference placements are intentionally limited to established routes. The
 * market roof follows the existing vendor's location/facing; the ramen kit
 * fits its 2.7m shell; the fair uses its existing elevated midway strings. */
export const FESTIVAL_SITES: readonly FestivalSite[] = [
  {
    id: "lunar-market-roof",
    festival: "lunar-new-year",
    location: marketLocation,
    channel: "stall",
    kit: "stall",
    at: [STALLS[0].at[0], 3.35, STALLS[0].at[1]],
    yaw: 0,
    width: 3.0,
    palette: lanternPalette,
    sign: "LANTERN FESTIVAL",
    ornament: "rosette",
    effect: "shimmer",
    sound: "market",
  },
  {
    id: "lunar-market-lights",
    festival: "lunar-new-year",
    location: marketLocation,
    channel: "street-fixtures",
    kit: "lanterns",
    at: [
      (marketString.from[0] + marketString.to[0]) / 2,
      marketString.y,
      marketString.from[1],
    ],
    yaw: 0,
    width: marketString.to[0] - marketString.from[0],
    palette: lanternPalette,
    effect: "shimmer",
  },
  {
    id: "lunar-ramen",
    festival: "lunar-new-year",
    location: { kind: "room", room: "ramen-shop" },
    channel: "facade",
    kit: "lanterns",
    at: [0, 2.5, 2.6],
    yaw: 0,
    width: 8.2,
    compact: true,
    palette: lanternPalette,
    sound: "market",
  },
  {
    id: "fair-midway",
    festival: "boardwalk-fair",
    location: fairLocation,
    channel: "street-fixtures",
    kit: "bunting",
    at: [0, 5.2, 5.5],
    yaw: 0,
    width: 24,
    palette: fairPalette,
    sign: "SUMMER FAIR",
    effect: "shimmer",
    sound: "fair",
  },
];

/** Match the exact site/room and winning channel; city sites are streamed at
 * a bounded distance on each model detail tier. Room sites mount with rooms. */
export function visibleFestivalSites(
  winners: readonly DecorWinner[],
  location: FestivalLocation,
  detail: FixtureDetail,
  at?: readonly [number, number],
): FestivalSite[] {
  const radius = detail === "low" ? 44 : 76;
  return FESTIVAL_SITES.filter(
    (site) =>
      sameLocation(site.location, location) &&
      winners.some(
        (w) => w.festival === site.festival && w.channel === site.channel,
      ) &&
      (at === undefined
        ? site.location.kind === "room"
        : Math.hypot(at[0] - site.at[0], at[1] - site.at[2]) <= radius),
  );
}

/** The same ambience-channel winner and physical locality governs audio.
 * A room cue is heard only when that room is the player's current venue. */
export function festivalSound(
  winners: readonly DecorWinner[],
  location: FestivalLocation,
  at?: readonly [number, number],
): FestivalSite["sound"] {
  return FESTIVAL_SITES.find(
    (site) =>
      site.sound &&
      sameLocation(site.location, location) &&
      winners.some(
        (w) => w.channel === "ambience" && w.festival === site.festival,
      ) &&
      (at === undefined
        ? site.location.kind === "room"
        : Math.hypot(at[0] - site.at[0], at[1] - site.at[2]) <= 30),
  )?.sound;
}
