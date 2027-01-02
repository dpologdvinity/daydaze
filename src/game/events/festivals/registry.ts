// The approved annual festival program. Every entry starts planned: content
// issues enable their own complete festival when routes, activities, decor and
// rewards are ready. Pure metadata consumed by the calendar and future slices.
// cspell:ignore patricks
import type { ContentTier } from "../../core/age.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import type { Neighborhood } from "../../city/buildings/buildingTypes.ts";
import { SHOW_LENGTH } from "../../city/events/fireworks.ts";
import { PARADE_SECONDS } from "../../city/events/parade.ts";
import type { CivilTime, WeekOrdinal } from "./civilDate.ts";
import type { DateBoundary, DateRange, DateRule } from "./dateRules.ts";

/** Stable IDs for annual passport and activity records, independent of theme versions. */
export const FESTIVAL_IDS = [
  "boardwalk-fair",
  "haunted-october",
  "halloween-night",
  "winter-rink-market",
  "lunar-new-year",
  "valentine-masquerade",
  "carnival",
  "flower-festival",
  "cherry-blossom",
  "st-patricks-hunt",
  "easter-hunt",
  "earth-day",
  "fashion-week",
  "pride",
  "beach-festival",
  "fireworks-festival",
  "mermaid-festival",
  "outdoor-music",
  "oktoberfest",
  "night-food",
  "harvest-market",
  "holiday-market",
  "city-lights",
  "new-years-eve",
  "city-anniversary",
  "yacht-week",
  "film-festival",
  "comic-convention",
  "midnight-shopping",
  "formal-weekend",
  "food-truck-championship",
  "beauty-expo",
  "car-culture",
  "pet-festival",
  "art-festival",
  "sports-championship",
  "retro-weekend",
  "mystery-weekend",
  "meteor-shower",
  "traveling-attractions",
] as const;
export type FestivalId = (typeof FESTIVAL_IDS)[number];
export type FestivalStatus = "planned" | "enabled";

/** Existing place candidates; exact entrances and footprints belong to the content slice. */
export type FestivalLocation =
  | { kind: "room"; room: RoomId }
  | { kind: "neighborhood"; neighborhood: Neighborhood };

/** A reference to a registered activity or vendor, including its own age gate. */
export type FestivalReference = { id: string; minimumTier: ContentTier };

/** Decor channels may compose; within one channel the higher priority wins. */
export type FestivalDecorChannel =
  "facade" | "street-fixtures" | "stall" | "stage" | "ambience";
export type FestivalDecor = {
  channel: FestivalDecorChannel;
  priority: number;
  minimumTier: ContentTier;
};

/** Explicit reservation of an event resource for a narrower interval. */
export type FestivalResource =
  "stage" | "procession" | "fireworks" | "market" | "sky";
export type FestivalSessionDefinition = {
  id: string;
  title: string;
  location: FestivalLocation;
  minimumTier: ContentTier;
  channel: FestivalResource;
  priority: number;
  day: { kind: "date"; boundary: DateBoundary } | { kind: "each-day" };
  startTime: CivilTime;
  /** A spectacle has a duration in real time, a market closes at local time. */
  end: { durationMs: number } | { time: CivilTime; dayOffset: number };
};

export type FestivalDefinition = {
  id: FestivalId;
  title: string;
  rule: DateRule;
  minimumTier: ContentTier;
  status: FestivalStatus;
  version: number;
  locations: readonly FestivalLocation[];
  decor: readonly FestivalDecor[];
  activities: readonly FestivalReference[];
  vendors: readonly FestivalReference[];
  sessions: readonly FestivalSessionDefinition[];
};

const room = (id: RoomId): FestivalLocation => ({ kind: "room", room: id });
const neighborhood = (id: Neighborhood): FestivalLocation => ({
  kind: "neighborhood",
  neighborhood: id,
});
const fixed = (month: number, day: number, yearOffset = 0): DateBoundary => ({
  kind: "fixed",
  month,
  day,
  yearOffset,
});
const fixedRange = (month: number, from: number, to: number): DateRange => ({
  start: fixed(month, from),
  end: fixed(month, to),
});
const weekday = (
  month: number,
  day: number,
  ordinal: WeekOrdinal,
  dayOffset = 0,
): DateBoundary => ({
  kind: "weekday",
  month,
  weekday: day,
  ordinal,
  dayOffset,
});
/** Most special festivals run from an ordinal Friday through Sunday. */
const weekend = (
  month: number,
  ordinal: WeekOrdinal,
  lastOffset = 2,
): DateRange => ({
  start: weekday(month, 5, ordinal),
  end: weekday(month, 5, ordinal, lastOffset),
});
const weekends = (
  months: readonly number[],
  ordinal: WeekOrdinal,
): DateRule => ({ ranges: months.map((month) => weekend(month, ordinal)) });

// Specific short reservations outrank broader festival ambience. Content slices
// can assign more specific priorities to conflicting channels at their sites.
const BROAD = 10;
const SHORT = 20;
const SESSION = 30;
const DEFAULT_DECOR: readonly FestivalDecorChannel[] = [
  "street-fixtures",
  "stall",
  "ambience",
];

/** Each approved window is initially available for inspection in a dev preview. */
function planned(
  id: FestivalId,
  title: string,
  rule: DateRule,
  locations: readonly FestivalLocation[],
  priority = SHORT,
  sessions: readonly FestivalSessionDefinition[] = [],
  channels = DEFAULT_DECOR,
): FestivalDefinition {
  return {
    id,
    title,
    rule,
    locations,
    minimumTier: "teen",
    status: "planned",
    version: 1,
    decor: channels.map((channel) => ({
      channel,
      priority,
      minimumTier: "teen",
    })),
    activities: [],
    vendors: [],
    sessions,
  };
}

/** A reserved moment on a single civil day. Its duration covers the existing
 * show, or a bounded stage program where the design specifies hours. */
function show(
  id: string,
  title: string,
  location: FestivalLocation,
  channel: FestivalResource,
  boundary: DateBoundary,
  hour: number,
  minute: number,
  durationMs: number,
): FestivalSessionDefinition {
  return {
    id,
    title,
    location,
    channel,
    minimumTier: "teen",
    priority: SESSION,
    day: { kind: "date", boundary },
    startTime: { hour, minute },
    end: { durationMs },
  };
}

const PLAZA = room("plaza");
const BEACH = neighborhood("beachside");
const DOWNTOWN = neighborhood("downtown");
const UPTOWN = neighborhood("uptown");
const NIGHT_MARKET = neighborhood("chinatown-koreatown");

/** The complete annual calendar in the approved design, sections 3 and 4. */
export const FESTIVALS: readonly FestivalDefinition[] = [
  planned(
    "boardwalk-fair",
    "Summer boardwalk fair",
    fixedRange(7, 1, 31),
    [
      room("boardwalk-arcade"),
      room("amusement-park"),
      neighborhood("fairground"),
    ],
    BROAD,
  ),
  planned(
    "haunted-october",
    "Haunted October",
    fixedRange(10, 15, 31),
    [room("haunted-house"), neighborhood("fairground")],
    BROAD,
  ),
  {
    ...planned(
      "halloween-night",
      "Halloween night",
      fixedRange(10, 31, 31),
      [room("velvet-room")],
      SESSION,
      [
        show(
          "costume-gala",
          "Costume gala",
          room("velvet-room"),
          "stage",
          fixed(10, 31),
          19,
          0,
          4 * 3_600_000,
        ),
      ],
      ["stage", "ambience"],
    ),
    status: "enabled",
  },
  planned(
    "winter-rink-market",
    "Winter rink market",
    {
      start: fixed(12, 21),
      end: { kind: "end-of-month", month: 2, yearOffset: 1 },
    },
    [room("ice-rink"), UPTOWN],
    BROAD,
  ),
  planned(
    "lunar-new-year",
    "Lunar New Year lantern festival",
    {
      start: { kind: "lunar-new-year" },
      end: { kind: "lunar-new-year", dayOffset: 14 },
    },
    [NIGHT_MARKET, room("boba-matcha"), room("ramen-shop")],
    BROAD,
    [],
    ["facade", ...DEFAULT_DECOR],
  ),
  planned(
    "valentine-masquerade",
    "Valentine's masquerade",
    fixedRange(2, 10, 14),
    [PLAZA, room("velvet-room"), room("catwalk")],
  ),
  planned(
    "carnival",
    "Carnival and Mardi Gras",
    {
      start: { kind: "easter", dayOffset: -51 },
      end: { kind: "easter", dayOffset: -47 },
    },
    [BEACH, UPTOWN, DOWNTOWN],
  ),
  planned("flower-festival", "Spring flower festival", fixedRange(4, 1, 7), [
    room("garden"),
    room("florist"),
    UPTOWN,
  ]),
  planned("cherry-blossom", "Cherry blossom festival", fixedRange(4, 8, 14), [
    room("garden"),
    UPTOWN,
    BEACH,
  ]),
  planned(
    "st-patricks-hunt",
    "St. Patrick's treasure hunt",
    fixedRange(3, 15, 17),
    [PLAZA, DOWNTOWN],
  ),
  planned(
    "easter-hunt",
    "Easter egg hunt",
    {
      start: { kind: "easter", dayOffset: -2 },
      end: { kind: "easter", dayOffset: 1 },
    },
    [PLAZA, UPTOWN],
  ),
  planned("earth-day", "Earth Day", fixedRange(4, 22, 24), [
    UPTOWN,
    room("garden"),
  ]),
  planned("fashion-week", "Fashion week", weekend(9, 2, 6), [
    room("catwalk"),
    room("galleria"),
    room("thrift-temple"),
  ]),
  planned(
    "pride",
    "Pride festival",
    fixedRange(6, 1, 30),
    [
      BEACH,
      room("roller-rink"),
      room("hotel-rooftop"),
      neighborhood("nightlife-row"),
    ],
    BROAD,
    [
      show(
        "headline-parade",
        "Pride parade",
        BEACH,
        "procession",
        weekday(6, 6, "last"),
        18,
        0,
        PARADE_SECONDS * 1000,
      ),
    ],
    ["facade", ...DEFAULT_DECOR],
  ),
  planned(
    "beach-festival",
    "Beach festival",
    fixedRange(8, 1, 15),
    [BEACH, room("surf-shack")],
    BROAD,
  ),
  planned(
    "fireworks-festival",
    "Fireworks festival",
    fixedRange(7, 3, 5),
    [BEACH],
    SHORT,
    [
      show(
        "waterfront-show",
        "Waterfront fireworks",
        BEACH,
        "fireworks",
        fixed(7, 4),
        21,
        0,
        SHOW_LENGTH * 1000,
      ),
    ],
  ),
  planned("mermaid-festival", "Mermaid festival", fixedRange(8, 16, 22), [
    room("mermaid-cove"),
    room("open-water"),
    room("reef-dive"),
  ]),
  planned("outdoor-music", "Outdoor music festival", weekend(8, 3), [
    UPTOWN,
    room("music-studio"),
  ]),
  planned(
    "oktoberfest",
    "Oktoberfest",
    { start: fixed(9, 20), end: fixed(10, 5) },
    [room("market"), UPTOWN],
    BROAD,
  ),
  planned("night-food", "Night food festival", fixedRange(10, 8, 10), [
    NIGHT_MARKET,
    neighborhood("little-manila"),
    room("market"),
  ]),
  planned("harvest-market", "Autumn harvest market", fixedRange(11, 1, 9), [
    room("farm"),
    UPTOWN,
    room("market"),
  ]),
  planned(
    "holiday-market",
    "Holiday market",
    { start: fixed(12, 1), end: fixed(1, 6, 1) },
    [PLAZA],
    BROAD,
  ),
  planned(
    "city-lights",
    "City light festival",
    { start: fixed(12, 15), end: fixed(1, 6, 1) },
    [DOWNTOWN, PLAZA],
    BROAD,
    [],
    ["facade", "street-fixtures", "ambience"],
  ),
  planned(
    "new-years-eve",
    "New Year's Eve",
    { start: fixed(12, 31), end: fixed(1, 1, 1) },
    [PLAZA, BEACH],
    SESSION,
    [
      show(
        "countdown",
        "Midnight countdown",
        PLAZA,
        "stage",
        fixed(12, 31),
        23,
        59,
        60_000,
      ),
      show(
        "midnight-fireworks",
        "Midnight fireworks",
        BEACH,
        "fireworks",
        fixed(1, 1, 1),
        0,
        0,
        SHOW_LENGTH * 1000,
      ),
    ],
  ),
  planned(
    "city-anniversary",
    "Daydaze city anniversary",
    fixedRange(10, 13, 14),
    [PLAZA, DOWNTOWN, BEACH],
    SESSION,
    [
      show(
        "anniversary-fireworks",
        "Anniversary fireworks",
        BEACH,
        "fireworks",
        fixed(10, 14),
        21,
        0,
        SHOW_LENGTH * 1000,
      ),
    ],
  ),
  planned("yacht-week", "Luxury yacht week", weekend(5, 1, 6), [
    room("marina"),
    room("yacht"),
  ]),
  planned("film-festival", "Film festival", weekend(2, 1), [
    room("drive-in"),
    room("video-store"),
  ]),
  planned("comic-convention", "Comic convention", weekend(11, 1), [
    room("galleria"),
    room("boardwalk-arcade"),
  ]),
  planned(
    "midnight-shopping",
    "Midnight shopping festival",
    { ...weekend(12, 1), endTime: { hour: 2, minute: 0 } },
    [NIGHT_MARKET, room("galleria"), room("thrift-temple")],
    SHORT,
    [
      {
        id: "night-market",
        title: "Midnight market",
        location: NIGHT_MARKET,
        channel: "market",
        minimumTier: "teen",
        priority: SESSION,
        day: { kind: "each-day" },
        startTime: { hour: 22, minute: 0 },
        end: { time: { hour: 2, minute: 0 }, dayOffset: 1 },
      },
    ],
  ),
  planned("formal-weekend", "Formal weekend", weekend(1, 3), [
    room("velvet-room"),
    room("rooftop-bar"),
  ]),
  planned("food-truck-championship", "Food truck championship", weekend(5, 2), [
    neighborhood("little-manila"),
    NIGHT_MARKET,
    room("market"),
  ]),
  planned("beauty-expo", "Beauty expo", weekend(3, 1), [
    room("salon"),
    room("piercing"),
    room("catwalk"),
  ]),
  planned("car-culture", "Car culture festival", weekend(5, 3), [
    room("dealership"),
    room("speedway"),
  ]),
  planned("pet-festival", "Pet festival", weekend(5, 4), [UPTOWN, room("zoo")]),
  planned("art-festival", "Art festival", weekend(4, 3), [
    room("gallery"),
    room("museum"),
    room("pottery"),
    neighborhood("arts-district"),
  ]),
  planned(
    "sports-championship",
    "Seasonal sports championship",
    weekends([1, 4, 7, 10], 1),
    [room("boxing-gym"), room("courtside"), room("skatepark"), UPTOWN],
  ),
  planned("retro-weekend", "Retro weekend", weekends([3, 6, 9, 12], 3), [
    room("roller-rink"),
    room("warehouse"),
    room("sugar-rush"),
    room("arcade-bar"),
  ]),
  planned("mystery-weekend", "Mystery weekend", weekend(10, 3), [
    PLAZA,
    DOWNTOWN,
    room("back-room"),
  ]),
  planned(
    "meteor-shower",
    "Meteor shower",
    fixedRange(8, 11, 13),
    [room("orbit"), room("hotel-rooftop")],
    SHORT,
    [
      show(
        "meteor-viewing",
        "Meteor viewing",
        room("hotel-rooftop"),
        "sky",
        fixed(8, 12),
        22,
        0,
        15 * 60_000,
      ),
    ],
  ),
  planned(
    "traveling-attractions",
    "Traveling attractions",
    weekends([2, 5, 8, 11], 2),
    [neighborhood("fairground"), UPTOWN, DOWNTOWN, room("drive-in")],
  ),
];
