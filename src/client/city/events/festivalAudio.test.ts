// Festival ambience uses the exact streamed locality and shared audio mix.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ambienceFor } from "../../../audio/ambience.ts";
import {
  festivalAudioCue,
  festivalRoomMix,
  roomFestivalCue,
} from "./festivalAudio.ts";

const lunar = {
  nowMs: Date.UTC(2027, 1, 10, 12),
  source: "dev-preview",
} as const;
const locality = {
  clock: lunar,
  tier: "teen",
  citySound: "market",
  roomCue: { room: "amusement-park", sound: "fair" },
} as const;

test("city, standalone, and walk-in cue selection clears on leaving or date reset", () => {
  assert.deepEqual(
    roomFestivalCue({ ...locality, room: "city", transportRoom: "city" }),
    festivalAudioCue("market"),
  );
  assert.deepEqual(
    roomFestivalCue({
      ...locality,
      room: "amusement-park",
      transportRoom: "amusement-park",
    }),
    festivalAudioCue("fair"),
  );
  assert.deepEqual(
    roomFestivalCue({ ...locality, room: "plaza", transportRoom: "plaza" }),
    {},
  );
  assert.deepEqual(
    roomFestivalCue({ ...locality, room: "ramen-shop", transportRoom: "city" }),
    festivalAudioCue("market"),
  );
  assert.deepEqual(
    roomFestivalCue({
      ...locality,
      room: "ramen-shop",
      transportRoom: "city",
      clock: { ...lunar, source: "live" },
    }),
    {},
  );
  assert.deepEqual(
    roomFestivalCue({
      ...locality,
      room: "ramen-shop",
      transportRoom: "city",
      clock: { ...lunar, nowMs: Date.UTC(2027, 1, 22) },
    }),
    {},
  );
  assert.deepEqual(
    roomFestivalCue({
      ...locality,
      room: "boba-matcha",
      transportRoom: "city",
    }),
    {},
  );
});

test("one music owner preserves player picks, weekly music, underwater and the existing louder bed", () => {
  const base = {
    room: "amusement-park",
    neighborhood: "fairground",
    hour: 21,
    inPark: false,
    submerged: false,
    pick: null,
    nightTrack: undefined,
    cue: festivalAudioCue("fair"),
  } as const;
  const fair = festivalRoomMix(base);
  assert.equal(fair.override, "carnival-calliope");
  assert.equal(
    fair.fileLevels.boardwalk,
    Math.max(
      ambienceFor(base.room, base.neighborhood, base.hour, false, false, true)
        .boardwalk ?? 0,
      0.18,
    ),
  );
  assert.equal(
    festivalRoomMix({ ...base, nightTrack: "roller-disco" }).override,
    "roller-disco",
  );
  assert.equal(
    festivalRoomMix({
      ...base,
      nightTrack: "roller-disco",
      pick: "player-two-chiptune",
    }).override,
    "player-two-chiptune",
  );
  assert.deepEqual(festivalRoomMix({ ...base, submerged: true }), {
    override: undefined,
    fileLevels: { underwater: 0.4 },
  });
  assert.deepEqual(festivalRoomMix({ ...base, cue: {} }), {
    override: undefined,
    fileLevels: ambienceFor(base.room, base.neighborhood, base.hour),
  });
  // A bed without a gain does not replace an ordinary ambience mix.
  assert.deepEqual(
    festivalRoomMix({ ...base, cue: { bed: "boardwalk" } }),
    festivalRoomMix({ ...base, cue: {} }),
  );
  const louder = festivalRoomMix({
    ...base,
    room: "boardwalk-arcade",
    cue: { bed: "boardwalk", gain: 0.01 },
  });
  assert.equal(
    louder.fileLevels.boardwalk,
    ambienceFor("boardwalk-arcade", base.neighborhood, base.hour).boardwalk,
  );
});
