// Recurring birds and camera evidence for the private outdoor field journal.
// The exact same perches and conditions drive the 3D birds and Safari-style
// framing. Account XP needs a server-observed photo event; this journal alone
// is collectible evidence, while guests earn the ordinary local Fame ladder.
import type { Vec2 } from "../core/walk.ts";
import { isRecord } from "../core/typed.ts";
import { framing } from "../venues/outdoors/safari.ts";

export type BirdSite = "park" | "forest" | "zoo";
export const BIRD_SITES: Record<BirdSite, string> = {
  park: "Uptown Park",
  forest: "Larkspur Forest Trail",
  zoo: "Daydaze Zoo",
};
type BirdDefinition = {
  id: string;
  label: string;
  site: BirdSite;
  at: Vec2;
  height: number;
  hours: readonly [number, number];
  weather: "any" | "dry" | "wet";
  clue: string;
  call: string;
  color: string;
  accent: string;
  form: "songbird" | "duck" | "wader" | "woodpecker" | "owl" | "peafowl";
  size: number;
};

/** Perches are alongside the normal paths, with water birds at the pond. */
export const BIRDS = [
  {
    id: "robin",
    label: "American robin",
    site: "park",
    at: [248, -292],
    height: 0.2,
    hours: [6, 18],
    weather: "dry",
    clue: "West of the fountain, near the market path. 6 AM–6 PM, dry skies.",
    call: "Cheer up, cheerily",
    color: "#514742",
    accent: "#d86d30",
    form: "songbird",
    size: 0.65,
  },
  {
    id: "mallard",
    label: "Mallard",
    site: "park",
    at: [228, -295],
    height: 0.33,
    hours: [7, 20],
    weather: "any",
    clue: "South bank of the park pond. 7 AM–8 PM, any weather.",
    call: "Quack, quack",
    color: "#655a49",
    accent: "#17634a",
    form: "duck",
    size: 0.9,
  },
  {
    id: "heron",
    label: "Great blue heron",
    site: "park",
    at: [235, -306],
    height: 0.24,
    hours: [5, 11],
    weather: "wet",
    clue: "East bank of the park pond on rainy mornings, 5–11 AM.",
    call: "Low, raspy croak",
    color: "#7190a6",
    accent: "#e0d8ba",
    form: "wader",
    size: 1.3,
  },
  {
    id: "jay",
    label: "Blue jay",
    site: "forest",
    at: [-2, 12],
    height: 0.3,
    hours: [6, 18],
    weather: "dry",
    clue: "Beside the first bend after the trailhead. 6 AM–6 PM, dry skies.",
    call: "Jay! Jay!",
    color: "#2f77be",
    accent: "#dfedf2",
    form: "songbird",
    size: 0.65,
  },
  {
    id: "woodpecker",
    label: "Downy woodpecker",
    site: "forest",
    at: [4, -8],
    height: 0.4,
    hours: [8, 18],
    weather: "any",
    clue: "At the creek approach before the bridge. 8 AM–6 PM, any weather.",
    call: "Rapid tapping",
    color: "#242b32",
    accent: "#ffffff",
    form: "woodpecker",
    size: 0.65,
  },
  {
    id: "owl",
    label: "Barn owl",
    site: "forest",
    at: [5, -40],
    height: 0.4,
    hours: [19, 5],
    weather: "dry",
    clue: "Near the upper trail and lookout. 7 PM–5 AM, dry skies.",
    call: "Long breathy screech",
    color: "#ba9363",
    accent: "#fff1dd",
    form: "owl",
    size: 1,
  },
  {
    id: "peafowl",
    label: "Indian peafowl",
    site: "zoo",
    at: [-3, 10],
    height: 0.1,
    hours: [8, 19],
    weather: "dry",
    clue: "Zoo entrance path, west of the petting farm. 8 AM–7 PM, dry skies.",
    call: "Loud mew",
    color: "#136981",
    accent: "#368a47",
    form: "peafowl",
    size: 1.2,
  },
  {
    id: "crane",
    label: "Red-crowned crane",
    site: "zoo",
    at: [0, -12],
    height: 0.15,
    hours: [7, 17],
    weather: "any",
    clue: "Northern pond beside the flamingos. 7 AM–5 PM, any weather.",
    call: "Trumpeting duet",
    color: "#ece8df",
    accent: "#d53c3c",
    form: "wader",
    size: 1.3,
  },
] as const satisfies readonly BirdDefinition[];
export type Bird = (typeof BIRDS)[number];
export type BirdId = Bird["id"];

/** Player position and facing at the moment of pressing the binocular shutter. */
export type BirdContext = {
  site: BirdSite;
  from: Vec2;
  yaw: number;
  hour: number;
  rain: number;
};
export type BirdEvidence = BirdContext & { id: BirdId };
export type BirdJournal = readonly BirdEvidence[];

/** A daily observing window, with a 0.3 rain threshold and wrapping nights. */
export function birdAvailable(bird: Bird, hour: number, rain: number): boolean {
  if (
    !Number.isFinite(hour) ||
    hour < 0 ||
    hour >= 24 ||
    !Number.isFinite(rain) ||
    rain < 0 ||
    rain > 1
  )
    return false;
  const [start, end] = bird.hours;
  const time =
    start < end ? hour >= start && hour < end : hour >= start || hour < end;
  return (
    time &&
    (bird.weather === "any" ||
      (bird.weather === "wet" ? rain >= 0.3 : rain < 0.3))
  );
}

/** No shot can succeed in the wrong venue, weather, time, range or direction. */
export function birdFrame(bird: Bird, shot: BirdContext): number | null {
  if (
    shot.site !== bird.site ||
    !birdAvailable(bird, shot.hour, shot.rain) ||
    !Number.isFinite(shot.yaw) ||
    !shot.from.every(Number.isFinite)
  )
    return null;
  return framing(shot.from, shot.yaw, bird.at);
}

function evidenceQuality(entry: BirdEvidence): number {
  const bird = BIRDS.find((b) => b.id === entry.id);
  return bird ? (birdFrame(bird, entry) ?? -1) : -1;
}

/** Union by species, keeping the best-framed authentic evidence from either tab. */
export function mergeBirdJournals(
  base: BirdJournal,
  incoming: BirdJournal,
): BirdJournal {
  let merged = base;
  for (const entry of incoming) {
    const existing = merged.find((e) => e.id === entry.id);
    if (!existing) merged = [...merged, entry];
    else if (evidenceQuality(entry) > evidenceQuality(existing))
      merged = merged.map((e) => (e.id === entry.id ? entry : e));
  }
  return merged;
}

/** The best bird in frame, including repeat shots for improving the field album. */
export function captureBird(
  journal: BirdJournal,
  shot: BirdContext,
): { journal: BirdJournal; bird: Bird | null } {
  let bird: Bird | null = null;
  let quality = -1;
  for (const candidate of BIRDS) {
    const score = birdFrame(candidate, shot);
    if (score !== null && score > quality) {
      bird = candidate;
      quality = score;
    }
  }
  return {
    journal: bird
      ? mergeBirdJournals(journal, [{ ...shot, id: bird.id }])
      : journal,
    bird,
  };
}

/** A save may contain at most one fully revalidated photo per known species. */
export function cleanBirdJournal(value: unknown): BirdJournal {
  if (!Array.isArray(value)) return [];
  const entries: BirdEvidence[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const bird = BIRDS.find((b) => b.id === entry.id);
    const { site, from, yaw, hour, rain } = entry;
    if (
      !bird ||
      site !== bird.site ||
      !Array.isArray(from) ||
      from.length !== 2 ||
      typeof from[0] !== "number" ||
      typeof from[1] !== "number" ||
      typeof yaw !== "number" ||
      typeof hour !== "number" ||
      typeof rain !== "number"
    )
      continue;
    const proof: BirdEvidence = {
      id: bird.id,
      site: bird.site,
      from: [from[0], from[1]],
      yaw,
      hour,
      rain,
    };
    if (birdFrame(bird, proof) !== null) entries.push(proof);
  }
  return mergeBirdJournals([], entries);
}
