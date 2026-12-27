// The venue people (#674) stand on the floor, never block the way in, keep
// their seeds distinct and each have a dialogue bank to speak from.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../world/area.ts";
import { LINE_BANKS } from "../dialogue/index.ts";
import { isRoomId, ROOMS } from "../core/rooms.ts";
import { stillClipsOf } from "../dance/moves.ts";
import type { DialogueSituation, LineEntry } from "../dialogue/types.ts";
import { VENUE_CONTEXT, VENUE_PEOPLE } from "./venuePeople.ts";
import { pointInPolygon } from "../world/walk.ts";

test("every venue person stands on the floor, off the blockers unless seated", () => {
  let n = 0;
  for (const [id, people] of Object.entries(VENUE_PEOPLE)) {
    assert.ok(isRoomId(id), id);
    const room = ROOMS[id];
    const area = areaOf(room);
    for (const person of people ?? []) {
      n++;
      const at: [number, number] = [person.at[0], person.at[2]];
      assert.ok(
        pointInPolygon(room.walkable, at),
        `${id}/${person.name} is off the floor`,
      );
      if (person.mood !== "sit")
        assert.equal(
          isBlocked(area, at),
          false,
          `${id}/${person.name} blocked`,
        );
      // never on the doorway or the spawn
      assert.ok(
        Math.hypot(
          at[0] - room.spawn.position[0],
          at[1] - room.spawn.position[1],
        ) > 1,
        `${id}/${person.name} on the spawn`,
      );
      assert.ok(LINE_BANKS[person.role], `${person.role} has no bank`);
    }
  }
  assert.ok(n >= 25);
});

test("venue people have distinct seeds and every venue has a context", () => {
  const seeds = new Set<number>();
  for (const [id, people] of Object.entries(VENUE_PEOPLE)) {
    assert.ok(isRoomId(id), id);
    assert.equal(
      VENUE_CONTEXT[id]?.venue,
      id,
      `${id} context names another venue`,
    );
    for (const person of people ?? []) {
      assert.ok(!seeds.has(person.seed), `seed ${person.seed} repeats`);
      seeds.add(person.seed);
    }
  }
});

test("seated people hold a real sit pose, standing ones none", () => {
  const sits = new Set<string>(stillClipsOf("sit").map((c) => c.id));
  for (const people of Object.values(VENUE_PEOPLE))
    for (const person of people ?? [])
      if (person.mood === "sit")
        assert.ok(
          person.hold !== undefined && sits.has(person.hold),
          `${person.name} has no sit pose`,
        );
      else assert.equal(person.hold, undefined, person.name);
});

const MIN = 10;
const SITUATIONS: DialogueSituation[] = [
  "greeting-first",
  "tapped",
  "idle",
  "goodbye",
];

/** Whether a line may be said in `venue` (untagged lines always may). */
function sayable(entry: LineEntry, venue: string): boolean {
  if (typeof entry === "string") return true;
  const v = entry.when?.venue;
  if (v === undefined) return true;
  return typeof v === "string" ? v === venue : v.includes(venue);
}

test("every role a venue person plays has enough lines for that venue", () => {
  for (const [id, people] of Object.entries(VENUE_PEOPLE)) {
    const venue = VENUE_CONTEXT[isRoomId(id) ? id : "plaza"]?.venue ?? id;
    for (const role of new Set((people ?? []).map((p) => p.role)))
      for (const situation of SITUATIONS) {
        const n = (LINE_BANKS[role][situation] ?? []).filter((e) =>
          sayable(e, venue),
        ).length;
        assert.ok(n >= MIN, `${id}/${role}/${situation} has ${n} lines`);
      }
  }
});
