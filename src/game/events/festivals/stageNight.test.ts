// The Halloween gala owns Velvet Room's stage on the New York civil clock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { festivalSchedule } from "./schedule.ts";
import { stageNight, stageSituation } from "./stageNight.ts";
import { CLUB_NIGHTS } from "../events.ts";
import { mayEnter } from "../../core/age.ts";
import { walkInFor } from "../../city/buildings/walkIns.ts";
import { ROOMS } from "../../rooms.ts";

const weekly = Date.UTC(2027, 10, 1, 23); // Monday goth night
const start = Date.UTC(2027, 9, 31, 23);
const end = Date.UTC(2027, 10, 1, 3);

test("Halloween has its own annual calendar row and no weekly duplicate", () => {
  const row = festivalSchedule(start, "teen").find(
    (r) => r.occurrence.definitionId === "halloween-night",
  );
  assert.ok(row?.on);
  assert.equal(row.sessions[0].startMs, start);
  assert.equal(row.sessions[0].endMs, end);
  assert.equal(
    CLUB_NIGHTS.some((n) => n.label === "Halloween night"),
    false,
  );
  assert.ok(mayEnter("velvet-room", false));
  assert.ok(
    ROOMS["velvet-room"].portals.some((portal) => portal.target === "city"),
  );
  assert.equal(walkInFor("velvet-room")?.venue, "velvet-room");
});

test("Halloween overrides only its own stage, then restores the current weekly program", () => {
  for (const tier of ["teen", "adult"] as const) {
    assert.equal(
      stageNight("velvet-room", weekly, start - 1, tier)?.id,
      "goth-night",
    );
    for (const now of [start, end - 1]) {
      const program = stageNight("velvet-room", weekly, now, tier);
      assert.equal(program?.id, "halloween-night");
      assert.equal(program?.decor, "lanterns");
      assert.equal(program?.track, "warehouse-acid");
      assert.equal(program?.situation, null);
      assert.equal(program?.session?.endMs, end);
      assert.equal(
        stageNight("back-room", weekly, now, tier)?.id,
        "goth-night",
      );
      assert.equal(stageNight("ice-rink", weekly, now, tier), null);
    }
    assert.equal(
      stageNight("velvet-room", weekly, end, tier)?.id,
      "goth-night",
    );
    assert.equal(
      stageNight("velvet-room", weekly, Date.UTC(2028, 0, 1), tier)?.id,
      "goth-night",
    );
  }
  assert.equal(
    stageNight("velvet-room", Date.UTC(2027, 10, 2, 6), end, "teen"),
    null,
  );
});

test("festival dialogue owns the stage, otherwise Pride and ordinary programs retain precedence", () => {
  const gala = stageNight("velvet-room", weekly, start, "teen");
  const goth = stageNight("velvet-room", weekly, end, "teen");
  assert.equal(stageSituation(gala, true), null);
  assert.equal(stageSituation(gala, false), null);
  assert.equal(stageSituation(goth, true), "event-pride-night");
  assert.equal(stageSituation(goth, false), "event-goth-night");
  assert.equal(stageSituation(null, true), "event-pride-night");
  assert.equal(stageSituation(null, false), null);
});
