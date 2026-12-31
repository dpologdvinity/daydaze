// La Noche: the Meshy proscenium stands on the stage, its plinths are
// blockers, and the floor, the bar and the performers' places stay clear.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../area.ts";
import {
  BAR,
  DANCE,
  PLINTHS,
  EXIT,
  PROSCENIUM,
  SPAWN,
  STAGE,
  STOOL_X,
  STOOL_ZS,
  TABLE_SEATS,
} from "./laNoche.ts";
import { ROOMS } from "../../rooms.ts";
import type { Vec2 } from "../../core/walk.ts";

const area = areaOf(ROOMS["la-noche"]);
const blocked = (at: Vec2) => isBlocked(area, at);
const clear = (a: Vec2, b: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (blocked([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
      return false;
  }
  return true;
};

test("the proscenium's plinths are blockers on the stage's front edge", () => {
  const [px, pz] = PROSCENIUM.at;
  assert.ok(pz > STAGE.z0 && pz < STAGE.z1);
  assert.ok(blocked([px + 1.43, pz]));
  assert.ok(blocked([px - 1.43, pz]));
  for (const plinth of PLINTHS)
    for (const [, z] of plinth) assert.ok(z > STAGE.z0 && z < STAGE.z1);
});

test("the proscenium fits under the ceiling and inside the stage's width", () => {
  // 5.45 m model, standing on the stage deck, under a 4.4 m ceiling
  assert.ok(STAGE.height + 5.45 * PROSCENIUM.scale < 4.4);
  assert.ok(3 * PROSCENIUM.scale < (STAGE.x1 - STAGE.x0) / 2);
});

test("the door, the dance floor, the bar and the tables stay reachable", () => {
  for (const at of [SPAWN, EXIT, DANCE, ...TABLE_SEATS])
    assert.ok(!blocked(at));
  assert.ok(clear(SPAWN, DANCE));
  for (const z of STOOL_ZS) assert.ok(clear(SPAWN, [STOOL_X, z]));
  for (const seat of TABLE_SEATS) assert.ok(clear(SPAWN, seat));
  // the whole front of the stage, where a dancer stands to watch
  for (let x = -3.5; x <= 3.5; x += 0.1) assert.ok(!blocked([x, -3.4]));
  assert.ok(BAR.front > STOOL_X);
});

test("the singer's and the band's places on the stage are clear of the plinths", () => {
  const stageMid = (STAGE.z0 + STAGE.z1) / 2;
  const places: Vec2[] = [
    [0, STAGE.z1 - 0.15],
    [-2.6, stageMid + 0.45],
    [2.6, stageMid + 0.3],
  ];
  for (const [x, z] of places)
    for (const plinth of PLINTHS) {
      const xs = plinth.map(([px]) => px);
      assert.ok(
        x < Math.min(...xs) - 0.2 ||
          x > Math.max(...xs) + 0.2 ||
          z > STAGE.z1 - 0.2 ||
          z < Math.min(...plinth.map(([, pz]) => pz)) - 0.2,
        `a performer at ${x}, ${z} stands in a plinth`,
      );
    }
});

test("Yara stands between the counter and the back-bar cabinet (#1917)", async () => {
  const { BAR, BARTENDER_X } = await import("./laNoche.ts");
  assert.ok(BARTENDER_X > BAR.back, "clear of the counter");
  assert.ok(BARTENDER_X < 5.92, "clear of the cabinet");
});
