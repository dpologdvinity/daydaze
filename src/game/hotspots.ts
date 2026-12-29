// Minigame hotspots: floor spots in a room that open a 2D minigame over the
// world. Tapping the spot and the keyboard button both launch the same game.
import { isRoomId, type RoomId } from "./rooms.ts";
import type { Vec2 } from "./core/walk.ts";
import { DECKS_SPOT } from "./venues/nightlife/warehouse.ts";
import {
  CABINET_SPOT,
  DECKS_SPOT as ORBIT_DECKS,
} from "./venues/nightlife/orbit.ts";
import {
  LAST_CALL_SPOT,
  PLAYABLE,
  playSpot,
} from "./venues/nightlife/arcadeBar.ts";
import { TRIVIA_SPOT as REWIND_TRIVIA } from "./venues/dining/videoStore.ts";
import { nightsAt, type ClubNight } from "./events/events.ts";
import { TRIVIA_HOSTS } from "./events/triviaNight.ts";
import { GAME_SHOW_HOSTS } from "./events/gameShowNight.ts";

/** Every 2D minigame a hotspot can open. */
export const MINIGAME_IDS = [
  "bassline",
  "last-call",
  "midway",
  "gem-glam",
  "star-siege",
  "trivia",
  "game-show",
] as const;

/** One id from `MINIGAME_IDS`. */
export type MinigameId = (typeof MINIGAME_IDS)[number];

/** A floor spot in `room` (meters, room space) that opens `game`. */
export type Hotspot = {
  /** Unique across `HOTSPOTS`. */
  id: string;
  room: RoomId;
  game: MinigameId;
  /** The keyboard button's label and the spot's tooltip. */
  label: string;
  position: Vec2;
  /** How close (m) the player must stand to use the spot. */
  radius: number;
  /** The club night that has to be on in the room for the spot to exist. */
  night?: ClubNight["id"] | undefined;
};

/** Every hotspot; ids are unique, rooms and nights are checked by tests. */
export const HOTSPOTS: readonly Hotspot[] = [
  {
    // Rewind Video's counter: movie-night trivia with the clerk
    id: "rewind-trivia",
    room: "video-store",
    game: "trivia",
    label: "Play Throwback Trivia at the counter",
    position: REWIND_TRIVIA,
    radius: 1,
  },
  {
    // In front of the DJ booth, on the dance floor's back edge.
    id: "pulse-decks",
    room: "pulse",
    game: "bassline",
    label: "Play Bassline at the DJ booth",
    position: [0, -2.8],
    radius: 1,
  },
  {
    // In front of the bar counter, under the velvet arch.
    id: "velvet-bar",
    room: "velvet-room",
    game: "last-call",
    label: "Play Last Call at the bar",
    position: [-1, -3.1],
    radius: 0.9,
  },
  // Player 2's cabinets, and Last Call past the end of its bar
  {
    id: "arcade-gem-glam",
    room: "arcade-bar",
    game: "gem-glam",
    label: "Play Gem Glam on the cabinet",
    position: playSpot(PLAYABLE.gemGlam),
    radius: 0.6,
  },
  {
    id: "arcade-bassline",
    room: "arcade-bar",
    game: "bassline",
    label: "Play Bassline on the cabinet",
    position: playSpot(PLAYABLE.bassline),
    radius: 0.6,
  },
  {
    id: "arcade-midway",
    room: "arcade-bar",
    game: "midway",
    label: "Play the midway games on the cabinet",
    position: playSpot(PLAYABLE.midway),
    radius: 0.6,
  },
  {
    id: "arcade-star-siege",
    room: "arcade-bar",
    game: "star-siege",
    label: "Play Star Siege on the cabinet",
    position: playSpot(PLAYABLE.starSiege),
    radius: 0.6,
  },
  {
    id: "arcade-trivia",
    room: "arcade-bar",
    game: "trivia",
    label: "Play Throwback Trivia on the cabinet",
    position: playSpot(PLAYABLE.trivia),
    radius: 0.6,
  },
  {
    id: "arcade-last-call",
    room: "arcade-bar",
    game: "last-call",
    label: "Play Last Call at the bar",
    position: LAST_CALL_SPOT,
    radius: 0.6,
  },
  {
    // In front of Orbit 9's DJ stage, at the window
    id: "orbit-decks",
    room: "orbit",
    game: "bassline",
    label: "Play Bassline at the decks",
    position: ORBIT_DECKS,
    radius: 0.9,
  },
  {
    // Orbit 9's cabinet by the window
    id: "orbit-star-siege",
    room: "orbit",
    game: "star-siege",
    label: "Play Star Siege on the cabinet",
    position: CABINET_SPOT,
    radius: 0.7,
  },
  {
    // In front of the shipping container the DJ plays from.
    id: "warehouse-decks",
    room: "warehouse",
    game: "bassline",
    label: "Play Bassline at the decks",
    position: DECKS_SPOT,
    radius: 0.9,
  },
  {
    // At the Skylark's bar, past the last stool.
    id: "skylark-bar",
    room: "rooftop-bar",
    game: "last-call",
    label: "Play Last Call at the bar",
    position: [2.6, -3.5],
    radius: 0.8,
  },
  {
    // In front of the STEP RIGHT UP booth on the midway's west side.
    id: "carnival-midway",
    room: "amusement-park",
    game: "midway",
    label: "Play the midway games",
    position: [-8.3, 1.4],
    radius: 1,
  },
  {
    // At the Arcade's door, the first storefront on the strip's west end.
    id: "plaza-arcade",
    room: "plaza",
    game: "gem-glam",
    label: "Play Gem Glam at the arcade",
    position: [-10.1, -6],
    radius: 0.9,
  },
  // Trivia night's hosted round, in front of each quiz host (the host tables
  // are keyed by string, so the isRoomId guard drops any unknown room)
  ...Object.entries(TRIVIA_HOSTS).flatMap(([room, host]) =>
    isRoomId(room)
      ? [
          {
            id: `trivia-night-${room}`,
            room,
            game: "trivia" as const,
            label: "Play Trivia Night with the host",
            position: host.spot,
            radius: 0.9,
            night: "trivia-night" as const,
          },
        ]
      : [],
  ),
  // Game-show night's Buzzer & Wheel, in front of the host
  ...Object.entries(GAME_SHOW_HOSTS).flatMap(([room, host]) =>
    isRoomId(room)
      ? [
          {
            id: `game-show-night-${room}`,
            room,
            game: "game-show" as const,
            label: "Play Buzzer & Wheel with the host",
            position: host.spot,
            radius: 0.9,
            night: "game-show-night" as const,
          },
        ]
      : [],
  ),
];

/**
 * The spots in a room. A spot tied to a club night is listed only when `ms`
 * (epoch milliseconds) falls inside that night in the room; with no `ms`,
 * night spots are left out.
 */
export function hotspotsIn(room: RoomId, ms?: number): readonly Hotspot[] {
  return HOTSPOTS.filter(
    (spot) =>
      spot.room === room &&
      (spot.night === undefined ||
        (ms !== undefined &&
          nightsAt(room, ms).some((n) => n.id === spot.night))),
  );
}
