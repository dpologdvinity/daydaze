// Three recurring city rumors. Inspect a physical rumor card first, then its
// evidence site when the shared clock/weather permit. Permanent evidence is
// monotonic and misses never consume a chance or expire the recorded rumor.
import type { Vec2 } from "../core/walk.ts";
import type { RoomId } from "../rooms.ts";
import { isRecord } from "../core/typed.ts";

type Legend = {
  title: string;
  landmark: RoomId;
  arrival: Vec2;
  rumor: Vec2;
  evidence: Vec2;
  hint: string;
  window: string;
  souvenir: string;
};

export const LEGENDS = {
  ghost: {
    title: "The museum apparition",
    landmark: "museum",
    arrival: [-262, 9],
    rumor: [-264.7, 9],
    evidence: [-269.5, 9],
    hint: "Look west along the museum sidewalk for the pale figure.",
    window: "Every night, 9 PM–1 AM.",
    souvenir: "Moonlit apparition evidence",
  },
  signal: {
    title: "The Skylark signal",
    landmark: "rooftop-bar",
    arrival: [172, -9],
    rumor: [169.4, -9],
    evidence: [176, -9],
    hint: "The receiver east of the lift records a light from the rooftop.",
    window: "Every evening, 7–9 PM.",
    souvenir: "Rooftop signal record",
  },
  lights: {
    title: "The midnight tide lights",
    landmark: "marina",
    arrival: [40, 247.6],
    rumor: [37, 247.6],
    evidence: [44, 247.6],
    hint: "Follow the pavement east of the marina gate for the glowing rings.",
    window: "Midnight–2 AM daily, or rain/snow after 6 PM.",
    souvenir: "Tide light record",
  },
} as const satisfies Record<string, Legend>;
export type LegendId = keyof typeof LEGENDS;
export const LEGEND_IDS = ["ghost", "signal", "lights"] as const;
export type LegendJournal = {
  /** Absent means undiscovered; one is a rumor, two is confirmed evidence. */
  steps: Partial<Record<LegendId, 1 | 2>>;
  /** A calm clue marker replaces the optional ghost apparition. */
  quiet: boolean;
  /** Incremented only on an explicit preference change, for cloud/tab merges. */
  quietVersion?: number;
};
export type LegendTime = { hour: number; rain: number };
const REACH = 2;

/** Night windows use the shared city clock and repeat every day. Rain adds
 * an additional evening window without making any souvenir weather-exclusive. */
export function activeLegend(
  id: LegendId,
  { hour, rain }: LegendTime,
): boolean {
  if (
    !Number.isFinite(hour) ||
    hour < 0 ||
    hour >= 24 ||
    !Number.isFinite(rain) ||
    rain < 0 ||
    rain > 1
  )
    return false;
  switch (id) {
    case "ghost":
      return hour >= 21 || hour < 1;
    case "signal":
      return hour >= 19 && hour < 21;
    case "lights":
      return hour < 2 || (hour >= 18 && rain >= 0.35);
  }
}

export function legendPoint(
  journal: LegendJournal | undefined,
  id: LegendId,
): Vec2 {
  return journal?.steps[id] ? LEGENDS[id].evidence : LEGENDS[id].rumor;
}

/** Nearness is based on the current step's world-space point, never a stale
 * journal selection or another landmark. No allocations are needed per frame. */
export function nearbyLegend(
  journal: LegendJournal | undefined,
  position: Vec2,
  reach = REACH,
): LegendId | null {
  for (const id of LEGEND_IDS) {
    const point = legendPoint(journal, id);
    if (Math.hypot(position[0] - point[0], position[1] - point[1]) <= reach)
      return id;
  }
  return null;
}

export function inspectLegend(
  journal: LegendJournal | undefined,
  id: LegendId,
  position: Vec2,
  time: LegendTime,
): LegendJournal | undefined {
  const point = legendPoint(journal, id);
  const before = journal?.steps[id];
  if (
    !(Math.hypot(position[0] - point[0], position[1] - point[1]) <= REACH) ||
    before === 2 ||
    (before === 1 && !activeLegend(id, time))
  )
    return journal;
  return {
    ...journal,
    steps: { ...journal?.steps, [id]: before === 1 ? 2 : 1 },
    quiet: journal?.quiet ?? false,
  };
}

export function cleanLegendJournal(raw: unknown): LegendJournal | undefined {
  if (!isRecord(raw)) return undefined;
  const steps: LegendJournal["steps"] = {};
  const supplied = isRecord(raw.steps) ? raw.steps : {};
  for (const id of LEGEND_IDS) {
    const value = supplied[id];
    if (value === 1 || value === 2) steps[id] = value;
  }
  const version = raw.quietVersion;
  return {
    steps,
    quiet: raw.quiet === true,
    ...(typeof version === "number" &&
    Number.isSafeInteger(version) &&
    version > 0
      ? { quietVersion: version }
      : {}),
  };
}

/** Union of evidence, plus the latest explicit display preference. Concurrent
 * equal-version disagreement favors calm mode so a stale tab cannot reveal an
 * unwanted apparition. */
export function mergeLegends(
  base?: LegendJournal,
  incoming?: LegendJournal,
): LegendJournal | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const steps = { ...base.steps };
  for (const id of LEGEND_IDS) {
    const next = incoming.steps[id];
    if (next && next > (steps[id] ?? 0)) steps[id] = next;
  }
  const previousVersion = base.quietVersion ?? 0;
  const incomingVersion = incoming.quietVersion ?? 0;
  const preferIncoming =
    incomingVersion > previousVersion ||
    (incomingVersion === previousVersion && incoming.quiet && !base.quiet);
  const preference = preferIncoming ? incoming : base;
  return preference === base &&
    LEGEND_IDS.every((id) => steps[id] === base.steps[id])
    ? base
    : { ...preference, steps };
}

export function setQuietLegends(
  journal: LegendJournal | undefined,
  quiet: boolean,
): LegendJournal | undefined {
  if ((journal?.quiet ?? false) === quiet) return journal;
  return {
    steps: journal?.steps ?? {},
    quiet,
    quietVersion: Math.min(
      Number.MAX_SAFE_INTEGER,
      (journal?.quietVersion ?? 0) + 1,
    ),
  };
}
