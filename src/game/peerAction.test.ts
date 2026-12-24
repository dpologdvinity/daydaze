// Peer actions on the wire: dances carry their move, seated players their
// height, drivers their car and paint, and unknown input comes back safe.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buzzTier,
  decodeAction,
  encodeAction,
  shownBuzz,
  shownUnder,
  isSeatedAction,
  isOffFootAction,
} from "./peerAction.ts";

test("a dance goes out with its move, other moods plain", () => {
  assert.equal(encodeAction("dance", "salsa"), "dance:salsa");
  assert.equal(encodeAction("idle", "salsa"), "idle");
  assert.deepEqual(decodeAction("dance:salsa"), {
    mood: "dance",
    dance: "salsa",
  });
  assert.deepEqual(decodeAction("sit"), { mood: "sit" });
});

test("anything unknown comes back safe", () => {
  assert.deepEqual(decodeAction("dance:moonwalk-9000"), { mood: "dance" });
  assert.deepEqual(decodeAction("flying"), { mood: "idle" });
  assert.ok(encodeAction("dance", "salsa").length <= 24);
});

test("a seated player goes out with their height, lying or sitting", () => {
  const a = encodeAction("idle", "salsa", { pose: "sit", y: 0.38 });
  assert.equal(a, "sit@38");
  assert.deepEqual(decodeAction(a), {
    mood: "sit",
    seat: { pose: "sit", y: 0.38 },
  });
  assert.deepEqual(decodeAction("lay@60").seat, { pose: "lie", y: 0.6 });
  // standing in a ride's car, up the wheel
  assert.equal(
    encodeAction("dance", "salsa", { pose: "stand", y: 14.2 }),
    "up@1420",
  );
  assert.deepEqual(decodeAction("up@1420"), {
    mood: "idle",
    seat: { pose: "stand", y: 14.2 },
  });
  assert.deepEqual(decodeAction("sit@abc"), { mood: "idle" });
});

test("a driver goes out as their car and its paint", () => {
  const a = encodeAction("dance", "salsa", undefined, {
    id: "nova-spyder",
    color: "#FF4FB3",
  });
  assert.equal(a, "c:ff4fb300nova-spyder");
  assert.ok(a.length <= 24);
  assert.deepEqual(decodeAction(a), {
    mood: "idle",
    car: { id: "nova-spyder", color: "#ff4fb3", mods: {} },
  });
  // a car no one sells, or a paint that isn't one, draws no car
  assert.deepEqual(decodeAction("c:ff4fb300tank"), { mood: "idle" });
  assert.deepEqual(decodeAction("c:red00pebble"), { mood: "idle" });
});

test("a driver's rims, underglow, tint and wrap go along", () => {
  const mods = { rims: "gold", glow: "cyan", tint: "limo", wrap: "stripes" };
  const a = encodeAction(
    "idle",
    "salsa",
    undefined,
    {
      id: "nova-spyder",
      color: "#ff4fb3",
      mods,
    },
    3,
  );
  // the four mods pack into two base-36 characters
  assert.equal(a, "c:ff4fb332nova-spyder~3");
  assert.ok(a.length <= 24);
  assert.deepEqual(decodeAction(a).car?.mods, mods);
  // a mod code past the lists is the stock car
  assert.deepEqual(decodeAction("c:ff4fb3zzpebble").car?.mods, {});
});

test("a buzz rides along on any action, and still fits", () => {
  assert.equal(buzzTier(0.1), 0);
  assert.equal(buzzTier(0.5), 2);
  assert.equal(buzzTier(1), 3);
  assert.equal(encodeAction("idle", "salsa", undefined, undefined, 0), "idle");
  const a = encodeAction("dance", "salsa", undefined, undefined, 2);
  assert.equal(a, "dance:salsa~2");
  assert.deepEqual(decodeAction(a), { mood: "dance", dance: "salsa", buzz: 2 });
  const driving = encodeAction(
    "idle",
    "salsa",
    undefined,
    { id: "nova-spyder", color: "#ff4fb3" },
    3,
  );
  assert.ok(driving.length <= 24);
  assert.equal(decodeAction(driving).car?.id, "nova-spyder");
  assert.equal(decodeAction(driving).buzz, 3);
  assert.deepEqual(decodeAction("idle~9"), { mood: "idle" });
});

test("a passenger rides, out of sight, in someone's car", () => {
  const action = encodeAction(
    "idle",
    "groove",
    undefined,
    undefined,
    0,
    undefined,
    true,
  );
  assert.equal(action, "ride");
  assert.deepEqual(decodeAction(action), { mood: "sit", ride: true });
  // a few drinks in still rides
  assert.deepEqual(
    decodeAction(
      encodeAction("idle", "groove", undefined, undefined, 2, undefined, true),
    ),
    { mood: "sit", ride: true, buzz: 2 },
  );
});

test("a 13+ client never shows a peer's buzz tag", () => {
  assert.equal(shownBuzz(2, "teen"), undefined);
  assert.equal(shownBuzz(2, "adult"), 2);
  assert.equal(shownBuzz(undefined, "adult"), undefined);
});

test("a jump goes out as one word, over any mood, and comes back as a jump", () => {
  const a = encodeAction(
    "dance",
    "salsa",
    undefined,
    undefined,
    0,
    undefined,
    false,
    true,
  );
  assert.equal(a, "jump");
  assert.deepEqual(decodeAction(a), { mood: "idle", jump: true });
  // a buzz still rides along
  assert.deepEqual(decodeAction("jump~2"), {
    mood: "idle",
    jump: true,
    buzz: 2,
  });
});

test("standing up from a chair travels as its own pose, idle to a watcher", () => {
  assert.equal(
    encodeAction("idle", "salsa", { pose: "rise", y: 0.1 }),
    "rise@10",
  );
  assert.deepEqual(decodeAction("rise@10"), {
    mood: "idle",
    seat: { pose: "rise", y: 0.1 },
  });
});

test("a sitter's held clip rides along, when it fits and is a seated one", () => {
  assert.equal(
    encodeAction("idle", "salsa", { pose: "sit", y: 0.45, hold: "seat-clap" }),
    "sit@45:seat-clap",
  );
  assert.deepEqual(decodeAction("sit@45:seat-clap"), {
    mood: "sit",
    seat: { pose: "sit", y: 0.45, hold: "seat-clap" },
  });
  // a table idle and a sit pose too
  assert.equal(decodeAction("sit@45:sit-at-table").seat?.hold, "sit-at-table");
  assert.equal(decodeAction("sit@45:sit-crossed").seat?.hold, "sit-crossed");
  // too long for the 24 characters (the buzz tag takes two): the pose goes alone
  assert.equal(
    encodeAction(
      "idle",
      "salsa",
      { pose: "sit", y: -2, hold: "seat-cheer-chat" },
      undefined,
      2,
    ),
    "sit@-200~2",
  );
  // nothing a peer sends can name a clip that is not a seated one
  for (const bad of [
    "sit@45:thriller",
    "sit@45:walk-easy",
    "sit@45:nonsense",
    "sit@45:",
    "sit@45:UPPER",
    "sit@45:seat-clap:x",
    "up@45:seat-clap",
    "lay@45:seat-clap",
  ]) {
    const d = decodeAction(bad);
    assert.equal(d.seat?.hold, undefined, bad);
  }
});

test("a reaction travels as react:<id>, and only a real one is believed", () => {
  assert.equal(
    encodeAction(
      "idle",
      "salsa",
      undefined,
      undefined,
      0,
      undefined,
      false,
      false,
      "hit-left",
    ),
    "react:hit-left",
  );
  assert.deepEqual(decodeAction("react:hit-left"), {
    mood: "idle",
    react: "hit-left",
  });
  assert.deepEqual(decodeAction("react:hard-landing"), {
    mood: "idle",
    react: "hard-landing",
  });
  // fits the 24 characters, even with a buzz tag
  assert.ok(
    encodeAction(
      "idle",
      "salsa",
      undefined,
      undefined,
      3,
      undefined,
      false,
      false,
      "hard-landing",
    ).length <= 24,
  );
  for (const bad of [
    "react:",
    "react:nonsense",
    "react:thriller",
    "react:HIT-LEFT",
    "react:hit-left:x",
    "react:__proto__",
    "react:constructor",
  ])
    assert.deepEqual(decodeAction(bad), { mood: "idle" }, bad);
});

test("the substance a player is under rides along, with a buzz, and still fits", () => {
  const a = encodeAction(
    "dance",
    "salsa",
    undefined,
    undefined,
    2,
    undefined,
    false,
    false,
    undefined,
    "acid",
  );
  assert.equal(a, "dance:salsa~2^a");
  assert.deepEqual(decodeAction(a), {
    mood: "dance",
    dance: "salsa",
    buzz: 2,
    under: "acid",
  });
  assert.deepEqual(
    decodeAction(
      encodeAction(
        "idle",
        "groove",
        undefined,
        undefined,
        0,
        undefined,
        false,
        false,
        undefined,
        "high",
      ),
    ),
    { mood: "idle", under: "high" },
  );
  // a long car action drops nothing it can't afford: it still fits 24
  const driving = encodeAction(
    "idle",
    "salsa",
    undefined,
    { id: "nova-spyder", color: "#ff4fb3" },
    3,
    undefined,
    false,
    false,
    undefined,
    "cocaine",
  );
  assert.ok(driving.length <= 24);
  assert.equal(decodeAction(driving).under, "cocaine");
  // unknown tags are ignored, never trusted
  assert.deepEqual(decodeAction("idle^z"), { mood: "idle" });
  assert.deepEqual(decodeAction("idle^"), { mood: "idle" });
});

test("long car IDs keep the car, mods and courier flag with both effect tags", () => {
  const mods = { rims: "gold", glow: "cyan", tint: "limo", wrap: "stripes" };
  const car = { id: "nova-spyder", color: "#ff4fb3", mods };
  for (const driven of [car, { ...car, courier: true as const }]) {
    const action = encodeAction(
      "idle",
      "salsa",
      undefined,
      driven,
      3,
      undefined,
      false,
      false,
      undefined,
      "cocaine",
    );
    assert.ok(action.length <= 24);
    assert.equal(isOffFootAction(action), true);
    assert.deepEqual(decodeAction(action), {
      mood: "idle",
      car: driven,
      under: "cocaine",
    });
  }
  const short = { ...car, id: "pebble" };
  const action = encodeAction(
    "idle",
    "salsa",
    undefined,
    short,
    3,
    undefined,
    false,
    false,
    undefined,
    "cocaine",
  );
  assert.deepEqual(decodeAction(action), {
    mood: "idle",
    car: short,
    buzz: 3,
    under: "cocaine",
  });
});

test("a 13+ client never shows what a peer is under", () => {
  assert.equal(shownUnder("molly", "teen"), undefined);
  assert.equal(shownUnder("molly", "adult"), "molly");
  assert.equal(shownUnder(undefined, "adult"), undefined);
});

test("a seat action is told apart without decoding it", () => {
  for (const a of ["sit@38", "lay@60", "up@1420", "sit@38:seat-clap"])
    assert.equal(isSeatedAction(a), true, a);
  for (const a of ["idle", "walk", "dance:salsa", "react:trip", "jump"])
    assert.equal(isSeatedAction(a), false, a);
});

test("seated, riding and driving players are off foot; walkers are not", () => {
  for (const a of [
    "sit@38",
    "lay@60",
    "ride",
    "ride~2",
    "ride^a",
    "ride~1^b",
    "c:ff4fb30kpebble",
  ])
    assert.equal(isOffFootAction(a), true, a);
  for (const a of [
    "idle",
    "walk",
    "dance:salsa",
    "react:trip",
    "jump",
    "rider",
    "idle~2",
  ])
    assert.equal(isOffFootAction(a), false, a);
});

test("a courier driver's activity fits the car delta without losing its mods", () => {
  const mods = { rims: "gold", glow: "cyan", tint: "limo", wrap: "stripes" };
  const a = encodeAction(
    "idle",
    "salsa",
    undefined,
    {
      id: "nova-spyder",
      color: "#ff4fb3",
      mods,
      courier: true,
    },
    3,
  );
  assert.ok(a.length <= 24);
  assert.deepEqual(decodeAction(a).car, {
    id: "nova-spyder",
    color: "#ff4fb3",
    mods,
    courier: true,
  });
  assert.equal(decodeAction(a).buzz, 3);
  assert.equal(isOffFootAction(a), true);
  assert.equal(decodeAction("c:ff4fb3zzpebble").car?.courier, undefined);
});
