// Game-show night: the host and pad exist only in the Hotel Rooftop, only
// while the night is on, and stand on open floor clear of the furniture.
import assert from "node:assert/strict";
import test from "node:test";
import { CLUB_NIGHTS, nightsAt } from "./events.ts";
import { GAME_SHOW_HOSTS, hostedGameShow } from "./gameShowNight.ts";
import { BLOCKERS } from "./hotelRooftop.ts";
import { hotspotsIn } from "./hotspots.ts";
import { ROOMS } from "./rooms.ts";
import { pointInPolygon } from "./walk.ts";
import { must } from "./typed.ts";

// Wednesday 2026-12-16 at 23:30 UTC: game-show night is on, and nothing else is in the rooftop
const ON = Date.parse("2026-12-16T23:30:00Z");
const OFF = Date.parse("2026-12-17T12:00:00Z");

test("every venue that runs game-show night has a host spot and a pad", () => {
  const night = must(CLUB_NIGHTS.find((n) => n.id === "game-show-night"));
  for (const club of night.clubs) {
    const host = GAME_SHOW_HOSTS[club];
    assert.ok(host, `${club} has no host`);
    assert.ok(pointInPolygon(ROOMS[club].walkable, host.at), `${club} host`);
    assert.ok(pointInPolygon(ROOMS[club].walkable, host.spot), `${club} spot`);
    assert.equal(hotspotsIn(club, ON).length, 1, club);
  }
});

test("the host and pad stand clear of the rooftop's furniture", () => {
  const host = must(GAME_SHOW_HOSTS["hotel-rooftop"]);
  for (const point of [host.at, host.spot])
    for (const box of BLOCKERS) assert.equal(pointInPolygon(box, point), false);
});

test("the night shares no evening with the rooftop's other nights", () => {
  const others = CLUB_NIGHTS.filter(
    (n) => n.id !== "game-show-night" && n.clubs.includes("hotel-rooftop"),
  );
  assert.ok(others.length >= 3);
  const mine = must(CLUB_NIGHTS.find((n) => n.id === "game-show-night"));
  for (const n of others)
    for (const day of mine.days) assert.ok(!n.days.includes(day), n.id);
});

test("the pad appears only while game-show night is on", () => {
  assert.deepEqual(
    nightsAt("hotel-rooftop", ON).map((n) => n.id),
    ["game-show-night"],
  );
  assert.equal(hotspotsIn("hotel-rooftop", OFF).length, 0);
  assert.equal(hotspotsIn("hotel-rooftop").length, 0);
  const [pad] = hotspotsIn("hotel-rooftop", ON);
  assert.equal(pad?.game, "game-show");
  assert.equal(pad?.night, "game-show-night");
});

test("a hosted round is Buzzer & Wheel on the rooftop on its night", () => {
  assert.equal(hostedGameShow("hotel-rooftop", ON), true);
  assert.equal(hostedGameShow("hotel-rooftop", OFF), false);
  assert.equal(hostedGameShow("wine-bar", ON), false);
});
