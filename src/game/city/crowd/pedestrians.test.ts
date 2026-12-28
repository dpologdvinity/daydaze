// City pedestrians: valid looks on the sidewalks, walking back and forth on
// walkable ground, nearest drawn first, men in menswear, and gait clips.
import { test } from "node:test";
import assert from "node:assert/strict";
import { naturalPace } from "../../dance/clips.ts";
import { walkRate } from "../../dance/stride.ts";
import { gaitOf } from "../../avatar/gaits.ts";
import { modelSuffix, validateLook } from "../../avatar/look.ts";
import {
  GARMENTS,
  decodeWear,
  encodeWear,
  garment,
} from "../../avatar/wardrobe.ts";
import { MEN_HAIR, WOMEN_HAIR, rand, streetLook } from "./streetLook.ts";
import { CITY_SOLIDS } from "../citySolids.ts";
import { QUEUE_SPOTS } from "./queues.ts";
import {
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../../core/solids.ts";
import { CITY_AREA, CITY_SPAWN } from "../layout.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
  pedestrianAt,
} from "./pedestrians.ts";

test("the city has people on its sidewalks, each a valid look", () => {
  assert.ok(PEDESTRIANS.length > 40, `${PEDESTRIANS.length} pedestrians`);
  for (const p of PEDESTRIANS) assert.equal(validateLook(p.look), true);
});

test("pedestrians stay on walkable ground and keep walking back and forth", () => {
  for (const [i, p] of PEDESTRIANS.entries()) {
    if (i % 5) continue;
    for (let t = 0; t < 120; t += 7.3) {
      const pose = pedestrianAt(p, t);
      for (const v of [pose.x, pose.z, pose.yaw]) assert.ok(Number.isFinite(v));
      // on a surface: clamping leaves her where she is
      assert.equal(
        CITY_AREA.surfaces.some(
          (s) =>
            pose.x >= Math.min(...s.map(([x]) => x)) - 0.01 &&
            pose.x <= Math.max(...s.map(([x]) => x)) + 0.01 &&
            pose.z >= Math.min(...s.map(([, z]) => z)) - 0.01 &&
            pose.z <= Math.max(...s.map(([, z]) => z)) + 0.01,
        ),
        true,
        `pedestrian ${i} at ${pose.x},${pose.z}`,
      );
    }
  }
  // a turn at each end: the same time a lap later is the same spot
  const p = PEDESTRIANS[0];
  const lap =
    (2 * Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])) / p.speed +
    (p.stop?.seconds ?? 0);
  const a = pedestrianAt(p, 10);
  const b = pedestrianAt(p, 10 + lap);
  assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6);
});

test("pedestrians stand in the same place for every client at the same wall time", () => {
  // wall seconds are ~1.7e9: the walk must stay exact at that size, so two
  // clients that loaded at different moments still agree
  const wall = 1_763_500_000.25;
  const p = PEDESTRIANS[3];
  const lap =
    (2 * Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])) / p.speed +
    (p.stop?.seconds ?? 0);
  const a = pedestrianAt(p, wall);
  const b = pedestrianAt(p, wall + lap * 12);
  assert.ok(Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.z - b.z) < 1e-3);
  assert.deepEqual(pedestrianAt(p, wall), a);
});

test("only the nearest few are drawn, nearest first", () => {
  const near = nearestPedestrians(CITY_SPAWN.position, 30, 4, 60);
  assert.ok(near.length <= 4);
  const d = near.map((i) => {
    const pose = pedestrianAt(PEDESTRIANS[i], 30);
    return Math.hypot(
      pose.x - CITY_SPAWN.position[0],
      pose.z - CITY_SPAWN.position[1],
    );
  });
  for (let k = 1; k < d.length; k++) assert.ok(d[k] >= d[k - 1]);
  assert.ok(d.every((v) => v <= 60));
});

test("held pedestrians are selected from their actual positions even off the scripted path", () => {
  const i = PEDESTRIANS.findIndex((p) => !p.bike);
  const at = [9999, 9999] as const;
  assert.deepEqual(nearestPedestrians(at, 30, 1, 2), []);
  assert.deepEqual(
    nearestPedestrians(at, 30, 1, 2, 0, false, (index) =>
      index === i ? { x: at[0], z: at[1], held: true } : undefined,
    ),
    [i],
  );
});

test("men walk the city too, in menswear with short cuts", () => {
  const men = PEDESTRIANS.filter((p) => p.look.body === "masculine");
  const share = men.length / PEDESTRIANS.length;
  assert.ok(share > 0.3 && share < 0.55, `${men.length}/${PEDESTRIANS.length}`);
  for (const m of men) {
    assert.ok(MEN_HAIR.includes(m.look.hairStyle), m.look.hairStyle);
    assert.ok(validateLook(m.look));
    // menswear: no dress, tights, skirt or minis
    const wear = decodeWear(m.look.wear);
    assert.ok(wear && !wear.dress && !wear.legwear, `${m.look.wear}`);
    assert.ok(!/skirt|mini/.test(wear.bottom?.id ?? ""), `${m.look.wear}`);
  }
});

test("women's hair comes from the women's list, long or short, never a man's cut", () => {
  const women = PEDESTRIANS.filter((p) => p.look.body !== "masculine");
  for (const w of women)
    assert.ok(WOMEN_HAIR.includes(w.look.hairStyle), w.look.hairStyle);
  assert.ok(!WOMEN_HAIR.includes("man-bun"));
});

test("every pedestrian is dressed from the wardrobe: a valid wear code, a few layers", () => {
  for (const [i, p] of PEDESTRIANS.entries()) {
    const wear = decodeWear(p.look.wear);
    assert.ok(wear, `pedestrian ${i}: ${p.look.wear}`);
    // nothing dropped on the way (an unknown fabric would be)
    assert.equal(encodeWear(wear), p.look.wear);
    // a one-piece, or a top and a bottom; each garment in its own slot
    assert.ok(wear.dress ? !wear.top && !wear.bottom : wear.top && wear.bottom);
    for (const [slot, worn] of Object.entries(wear))
      assert.equal(garment(worn.id)?.slot, slot);
    // meshes drawn: her garments and her shoes
    assert.ok(Object.keys(wear).length + 1 <= 6, `${p.look.wear}`);
    // A commuter can carry a briefcase if it fits the doll budget.
    assert.ok(!wear.hat && !wear.belt && !wear.scarf);
    if (wear.bag) {
      assert.equal(p.schedule, "commuter");
      assert.equal(wear.bag.id, "briefcase");
    }
  }
});

test("the street is varied: many outfits, many hairstyles, few prints", () => {
  // 200 walkers, whoever they are (the 348 the city has are drawn the same way)
  const looks = Array.from({ length: 200 }, (_, i) =>
    streetLook(i, { man: rand(i, 9) < 0.4, jogs: false, gait: "natural" }),
  );
  const outfits = new Set(looks.map((l) => l.wear));
  const hair = new Set(looks.map((l) => l.hairStyle));
  assert.ok(outfits.size > 40, `${outfits.size} outfits`);
  assert.ok(hair.size > 25, `${hair.size} hairstyles`);
  const worn = looks.flatMap((l) => Object.values(decodeWear(l.wear) ?? {}));
  // tie-dye and camo on at most one garment in twenty
  const loud = worn.filter((w) => w.fabric === "tiedye" || w.fabric === "camo");
  assert.ok(loud.length <= worn.length / 20, `${loud.length} loud garments`);
  // a fabric on about half the walkers, not on all or none
  const cloth = looks.filter((l) =>
    Object.values(decodeWear(l.wear) ?? {}).some((w) => w.fabric),
  );
  assert.ok(
    cloth.length > 60 && cloth.length < 160,
    `${cloth.length} in cloth`,
  );
  // layers on some, a dress on some, tights on a few
  const wears = looks.map((l) => decodeWear(l.wear));
  assert.ok(wears.filter((w) => w?.outer).length > 30);
  assert.ok(wears.filter((w) => w?.dress).length > 8);
  assert.ok(wears.filter((w) => w?.legwear).length > 2);
  // and a spread of shoes
  assert.ok(new Set(looks.map((l) => l.shoes)).size > 8);
});

test("the street's colors stay quiet: accents are rare, denim is blue or black", () => {
  const looks = Array.from({ length: 200 }, (_, i) =>
    streetLook(i, { man: rand(i, 9) < 0.4, jogs: false, gait: "natural" }),
  );
  const dyed = looks.filter((l) =>
    /#(ff4fb3|7b4dff|3a6bff|f1d78f|ff8a3d|c0c0c8)/.test(l.hairColor),
  );
  assert.ok(dyed.length <= looks.length / 10, `${dyed.length} dyed heads`);
  const jeans = looks.flatMap((l) =>
    Object.values(decodeWear(l.wear) ?? {}).filter((w) =>
      w.id.endsWith("jeans"),
    ),
  );
  assert.ok(jeans.length > 20);
  const quiet = new Set([
    "#3a5a8a",
    "#26334d",
    "#141018",
    "#6f8fb8",
    "#4a4a4f",
    "#e8e2d6",
  ]);
  assert.ok(jeans.every((w) => quiet.has(w.color)));
});

test("the garments pedestrians wear all exist, in one list of the wardrobe", () => {
  const ids = new Set(GARMENTS.map((g) => g.id));
  for (const p of PEDESTRIANS)
    for (const w of Object.values(decodeWear(p.look.wear) ?? {}))
      assert.ok(ids.has(w.id), w.id);
});

test("every pedestrian walks at her gait clip's own pace, so it plays near 1x", () => {
  for (const p of PEDESTRIANS.filter((p) => !p.bike)) {
    const man = modelSuffix(p.look) === "-m";
    const pace = naturalPace(gaitOf(p.look.gait).clip, man);
    assert.ok(pace, `${p.look.gait} has a measured pace`);
    const rate = walkRate(p.speed, pace);
    assert.ok(rate > 0.94 && rate < 1.06, `rate ${rate}`);
  }
});

test("boardwalk strollers keep to the open deck, never through a shop, cart or the carousel", async () => {
  const { isBlocked } = await import("../../area.ts");
  const { CITY_AREA } = await import("../layout.ts");
  const { SHOP_Z1 } = await import("../buildings/boardwalk.ts");
  const deck = PEDESTRIANS.filter((p) => p.a[1] > SHOP_Z1 && p.a[1] < 292);
  assert.ok(deck.length > 5, "strollers on the deck");
  for (const p of deck)
    for (let t = 0; t <= 1; t += 0.02) {
      const at: [number, number] = [
        p.a[0] + (p.b[0] - p.a[0]) * t,
        p.a[1] + (p.b[1] - p.a[1]) * t,
      ];
      assert.equal(isBlocked(CITY_AREA, at), false, `${at}`);
    }
  // nobody is pinned on a storefront wall
  for (const p of PEDESTRIANS)
    assert.ok(
      Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) >= 20,
      `a strip of ${p.a} to ${p.b} is too short to pace`,
    );
});

test("a few joggers run the park's paths and the boardwalk's deck, none with a dog", () => {
  const joggers = PEDESTRIANS.filter((p) => p.look.gait === "jog");
  assert.ok(joggers.length >= 3, `${joggers.length} joggers`);
  assert.ok(joggers.length < PEDESTRIANS.length / 3);
  assert.ok(
    joggers.some((p) => p.a[1] > 276 && p.a[1] < 292),
    "on the deck",
  );
  assert.ok(joggers.every((p) => !p.dog));
});

test("the deck is a crowd by day, spread along it, and thins out at night", async () => {
  const { pedestrianOut } = await import("./pedestrians.ts");
  const deck = PEDESTRIANS.filter((p) => p.a[1] > 276 && p.a[1] < 292);
  assert.ok(deck.length >= 60, `${deck.length} on the deck`);
  // by day a few hundred meters of deck hold a dozen of them
  const near = deck.filter((p) => {
    const x = pedestrianAt(p, 500).x;
    return x > 0 && x < 150;
  });
  assert.ok(near.length >= 6, `${near.length} within 150 m`);
  assert.ok(deck.every((p) => pedestrianOut(p, 14)));
  const late = deck.filter((p) => pedestrianOut(p, 2)).length;
  assert.ok(late > 0 && late < deck.length / 2, `${late} out at 2 am`);
});

test("a few cyclists ride the deck, faster than walkers, and are left to the far crowd", () => {
  const bikes = PEDESTRIANS.filter((p) => p.bike);
  assert.ok(bikes.length >= 3 && bikes.length < 15, `${bikes.length} cyclists`);
  assert.ok(bikes.every((p) => p.speed > 3 && p.a[1] > 276));
  const around = nearestPedestrians([0, 283], 100, 500, 450, undefined, true);
  assert.ok(around.some((i) => PEDESTRIANS[i].bike));
  const dolls = nearestPedestrians([0, 283], 100, 500, 450);
  assert.ok(dolls.every((i) => !PEDESTRIANS[i].bike));
});

test("street hair is a natural shade, with a few dyed heads", () => {
  const dyes = new Set([
    "#ff4fb3",
    "#7b4dff",
    "#7ee8a2",
    "#ff8a3d",
    "#3a6bff",
    "#ffb3d9",
  ]);
  const shades = new Set<string>();
  let dyed = 0;
  for (const p of PEDESTRIANS) {
    if (dyes.has(p.look.hairColor)) dyed++;
    shades.add(p.look.hairColor);
  }
  assert.ok(dyed <= PEDESTRIANS.length / 10, `${dyed} dyed`);
  assert.ok(shades.size >= 6, `${shades.size} shades`);
});

test("the street roster favors daytime recreation and late-night social walkers", async () => {
  const { pedestrianOut } = await import("./pedestrians.ts");
  const recreation = PEDESTRIANS.filter(
    (p) => p.dog || p.bike || p.look.gait === "jog",
  );
  assert.ok(recreation.every((p) => pedestrianOut(p, 14)));
  assert.equal(recreation.filter((p) => pedestrianOut(p, 23)).length, 0);
  const night = PEDESTRIANS.filter((p) => pedestrianOut(p, 23));
  const overnight = PEDESTRIANS.filter((p) => pedestrianOut(p, 4));
  assert.ok(night.length > overnight.length && overnight.length > 0);
  assert.ok(night.some((p) => p.schedule === "nightlife"));
  assert.ok(PEDESTRIANS.filter((p) => p.schedule === "commuter").length > 0);
  assert.ok(
    PEDESTRIANS.filter((p) => p.schedule === "commuter" && pedestrianOut(p, 8))
      .length >
      PEDESTRIANS.filter(
        (p) => p.schedule === "commuter" && pedestrianOut(p, 23),
      ).length,
  );
});

test("rush-hour commuters outnumber midday commuters and some carry work bags", async () => {
  const { pedestrianOut } = await import("./pedestrians.ts");
  const commuters = PEDESTRIANS.filter((p) => p.schedule === "commuter");
  const count = (hour: number) =>
    commuters.filter((p) => pedestrianOut(p, hour)).length;
  assert.ok(count(8) > count(14));
  assert.ok(count(18) > count(14));
  assert.ok(
    commuters.some((p) => decodeWear(p.look.wear)?.bag?.id === "briefcase"),
  );
});

test("pedestrians keep body clearance even when the clocks on two routes coincide", () => {
  const gap = (a: number, b: number, c: number, d: number) =>
    Math.max(
      Math.min(a, b) - Math.max(c, d),
      Math.min(c, d) - Math.max(a, b),
      0,
    );
  for (const [i, p] of PEDESTRIANS.entries())
    for (const q of PEDESTRIANS.slice(i + 1))
      assert.ok(
        Math.hypot(
          gap(p.a[0], p.b[0], q.a[0], q.b[0]),
          gap(p.a[1], p.b[1], q.a[1], q.b[1]),
        ) >= 0.74,
        `paths ${p.a}–${p.b} and ${q.a}–${q.b} overlap`,
      );
});

test("a city routine pauses in place, faces its destination, and resumes along its route", () => {
  const kinds = new Set<string>();
  for (const p of PEDESTRIANS) {
    const stop = p.stop;
    if (!stop) continue;
    kinds.add(stop.kind);
    const t = stop.distance / p.speed - p.start;
    const before = pedestrianAt(p, t - 0.1);
    const waiting = pedestrianAt(p, t + 0.1);
    const stillWaiting = pedestrianAt(p, t + stop.seconds - 0.1);
    const after = pedestrianAt(p, t + stop.seconds + 0.1);
    assert.equal(waiting.activity, stop.kind);
    assert.deepEqual(stillWaiting, waiting);
    assert.equal(before.activity, undefined);
    assert.equal(after.activity, undefined);
    assert.ok(
      Math.abs(
        Math.hypot(after.x - before.x, after.z - before.z) - 0.2 * p.speed,
      ) < 1e-6,
    );
    if (stop.target)
      assert.equal(
        waiting.yaw,
        Math.atan2(stop.target[0] - waiting.x, stop.target[1] - waiting.z),
      );
    assert.ok(!p.bike && p.look.gait !== "jog");
  }
  assert.deepEqual([...kinds].sort(), ["fountain", "phone", "shop", "transit"]);
});

test("routes leave physical space around real street furniture and queue patrons", () => {
  const near: SolidVolume[] = [];
  const mtv = { x: 0, z: 0, depth: 0 };
  for (const p of PEDESTRIANS) {
    const steps = Math.ceil(Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / 0.5);
    for (let i = 0; i <= steps; i++) {
      const x = p.a[0] + ((p.b[0] - p.a[0]) * i) / steps;
      const z = p.a[1] + ((p.b[1] - p.a[1]) * i) / steps;
      queryNearbySolids(CITY_SOLIDS, [], x, z, 0.26, near);
      assert.ok(
        near.every(
          (s) =>
            s.baseY >= 1.8 ||
            s.topY <= 0.3 ||
            !circleVsSolidMtv(x, z, 0.26, s, mtv),
        ),
        `street solid at ${x},${z}`,
      );
      assert.ok(
        QUEUE_SPOTS.every((s) => Math.hypot(s.x - x, s.z - z) >= 0.7),
        `queue at ${x},${z}`,
      );
    }
  }
});

test("tier selection includes a walker displaced far from her nominal route", () => {
  const index = PEDESTRIANS.findIndex((p) => !p.bike);
  assert.ok(index >= 0);
  const near = nearestPedestrians(
    [10000, 10000],
    0,
    1,
    2,
    undefined,
    false,
    (i) => (i === index ? { x: 10000, z: 10000 } : { x: 0, z: 0 }),
  );
  assert.deepEqual(near, [index]);
});
