// Cold desk bridge: default state, drink callback hook, and simulated sneeze
// cone placement in front of the player.
import assert from "node:assert/strict";
import test from "node:test";
import {
  coldDesk,
  collectReachCharacters,
  healNearestNpc,
  healedNpcs,
  infectNearestNpc,
  infectedNpcs,
  isNpcInfected,
  mountedBystanders,
  mountedWalkers,
  simulateSneezeOnPlayer,
  spawnGermCloud,
  type ColdSneezeEvent,
} from "./cold.ts";
import { MILD_COLD_MS } from "../../game/health/cold.ts";
import { playerSpot } from "./playerSpot.ts";
import { consumeFood } from "../food/store.ts";

test("simulateSneezeOnPlayer places the sneezer 0.8 m ahead facing the player", () => {
  const prevSpot = { x: playerSpot.x, z: playerSpot.z };
  const prevYaw = coldDesk.yaw;
  const prevExpose = coldDesk.onExpose;
  const seen: ColdSneezeEvent[] = [];
  try {
    playerSpot.x = 10;
    playerSpot.z = 20;
    coldDesk.yaw = 0;
    coldDesk.onExpose = (ev) => {
      seen.push(ev);
    };
    simulateSneezeOnPlayer(false);
    assert.equal(seen.length, 1);
    const [ev] = seen;
    assert.equal(ev.sneezerMasked, false);
    assert.ok(Math.abs(ev.fromPos[0] - 10) < 1e-6);
    assert.ok(Math.abs(ev.fromPos[1] - 20.8) < 1e-6);
    assert.ok(Math.abs(ev.fromYaw - Math.PI) < 1e-6);
  } finally {
    playerSpot.x = prevSpot.x;
    playerSpot.z = prevSpot.z;
    coldDesk.yaw = prevYaw;
    coldDesk.onExpose = prevExpose;
  }
});

test("consumeFood('drink') triggers coldDesk.onDrink when registered", () => {
  const prev = coldDesk.onDrink;
  let called = 0;
  try {
    coldDesk.onDrink = () => {
      called++;
    };
    consumeFood("food");
    assert.equal(called, 0);
    consumeFood("drink");
    assert.equal(called, 1);
  } finally {
    coldDesk.onDrink = prev;
  }
});

test("infectNearestNpc picks the closest mounted walker and returns null when empty", () => {
  const prevSpot = { x: playerSpot.x, z: playerSpot.z };
  const prevForce = coldDesk.forceNearestNpcSickAt;
  const prevForcedId = coldDesk.forcedSickNpcId;
  try {
    mountedWalkers.clear();
    mountedBystanders.clear();
    infectedNpcs.clear();
    assert.equal(infectNearestNpc(), null);
    playerSpot.x = 0;
    playerSpot.z = 0;
    mountedWalkers.set(2, { x: 10, z: 0 });
    mountedWalkers.set(7, { x: 1.5, z: 0.5 });
    const picked = infectNearestNpc();
    assert.equal(picked, 7);
    assert.equal(coldDesk.forcedSickNpcId, "ped-7");
    assert.ok(infectedNpcs.has("ped-7"));
    const firstTs = coldDesk.forceNearestNpcSickAt;
    assert.ok(firstTs > 0);
    // Standing bystander closer than any walker gets picked and bumps timestamp monotonically.
    mountedBystanders.set("queue-4", { x: 0.4, z: 0.3 });
    const pickedBystander = infectNearestNpc();
    assert.equal(pickedBystander, "queue-4");
    assert.equal(coldDesk.forcedSickNpcId, "queue-4");
    assert.ok(infectedNpcs.has("queue-4"));
    assert.ok(coldDesk.forceNearestNpcSickAt > firstTs);
  } finally {
    mountedWalkers.clear();
    mountedBystanders.clear();
    infectedNpcs.clear();
    playerSpot.x = prevSpot.x;
    playerSpot.z = prevSpot.z;
    coldDesk.forceNearestNpcSickAt = prevForce;
    coldDesk.forcedSickNpcId = prevForcedId;
  }
});

test("consumeFood('food') triggers coldDesk.onFoodExposed when food is contaminated", () => {
  const prev = coldDesk.onFoodExposed;
  const prevUntil = coldDesk.contaminatedFoodUntil;
  const prevSev = coldDesk.contaminatedSeverity;
  const seen: string[] = [];
  try {
    coldDesk.contaminatedFoodUntil = Date.now() + 30_000;
    coldDesk.contaminatedSeverity = "severe";
    coldDesk.onFoodExposed = (sev) => {
      seen.push(sev);
    };
    consumeFood("food");
    assert.deepEqual(seen, ["severe"]);
    assert.equal(coldDesk.contaminatedFoodUntil, 0);
  } finally {
    coldDesk.onFoodExposed = prev;
    coldDesk.contaminatedFoodUntil = prevUntil;
    coldDesk.contaminatedSeverity = prevSev;
  }
});

test("healNearestNpc clears infection and overrides natural colds", () => {
  const prevSpot = { x: playerSpot.x, z: playerSpot.z };
  try {
    mountedWalkers.clear();
    infectedNpcs.clear();
    healedNpcs.clear();
    assert.equal(healNearestNpc(), null);
    playerSpot.x = 0;
    playerSpot.z = 0;
    mountedWalkers.set(3, { x: 12, z: 0 });
    mountedWalkers.set(5, { x: 1, z: 1 });
    infectedNpcs.set("ped-5", Date.now());
    assert.equal(isNpcInfected("ped-5"), true);
    assert.equal(healNearestNpc(), 5);
    assert.equal(infectedNpcs.has("ped-5"), false);
    assert.equal(healedNpcs.has("ped-5"), true);
    assert.equal(isNpcInfected("ped-5"), false);
    assert.equal(infectNearestNpc(), 5);
    assert.equal(healedNpcs.has("ped-5"), false);
    assert.equal(infectedNpcs.has("ped-5"), true);
  } finally {
    mountedWalkers.clear();
    infectedNpcs.clear();
    healedNpcs.clear();
    playerSpot.x = prevSpot.x;
    playerSpot.z = prevSpot.z;
  }
});

test("isNpcInfected expires old NPC infections", () => {
  try {
    infectedNpcs.clear();
    infectedNpcs.set("ped-9", 10_000);
    assert.equal(isNpcInfected("ped-9", 10_000 + 5_000), true);
    assert.equal(isNpcInfected("ped-9", 10_000 + MILD_COLD_MS + 1), false);
    assert.equal(infectedNpcs.has("ped-9"), false);
  } finally {
    infectedNpcs.clear();
  }
});

test("collectReachCharacters includes mounted walkers with yaw and sick status", () => {
  try {
    mountedWalkers.clear();
    infectedNpcs.clear();
    mountedWalkers.set(4, { x: 1, z: 2, yaw: 1.5 });
    infectedNpcs.set("ped-4", 50_000);
    const out = collectReachCharacters(55_000);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0], {
      id: "ped-4",
      x: 1,
      z: 2,
      yaw: 1.5,
      sick: true,
    });
    // Reuses caller buffer.
    const same = collectReachCharacters(55_000 + MILD_COLD_MS + 1, out);
    assert.equal(same, out);
    assert.equal(out.length, 1);
    assert.equal(out[0].id, "ped-4");
    // Reuses the records too (no per-call allocation).
    const first = out[0];
    collectReachCharacters(55_000, out);
    assert.equal(out[0], first);
  } finally {
    mountedWalkers.clear();
    infectedNpcs.clear();
  }
});

test("collectReachCharacters and healNearestNpc include room and queue NPCs", () => {
  const prevSpot = { x: playerSpot.x, z: playerSpot.z };
  try {
    mountedWalkers.clear();
    mountedBystanders.clear();
    infectedNpcs.clear();
    healedNpcs.clear();
    playerSpot.x = 0;
    playerSpot.z = 0;
    mountedWalkers.set(2, { x: 9, z: 0 });
    mountedBystanders.set("npc-Ate Rosa", { x: 0.5, z: 0.2, yaw: 0.25 });
    infectedNpcs.set("npc-Ate Rosa", 50_000);
    const out = collectReachCharacters(55_000);
    assert.deepEqual(
      out.find((c) => c.id === "npc-Ate Rosa"),
      { id: "npc-Ate Rosa", x: 0.5, z: 0.2, yaw: 0.25, sick: true },
    );
    assert.equal(out.length, 2);
    assert.equal(healNearestNpc(), "npc-Ate Rosa");
    assert.equal(healedNpcs.has("npc-Ate Rosa"), true);
    assert.equal(isNpcInfected("npc-Ate Rosa", 55_000), false);
  } finally {
    mountedWalkers.clear();
    mountedBystanders.clear();
    infectedNpcs.clear();
    healedNpcs.clear();
    playerSpot.x = prevSpot.x;
    playerSpot.z = prevSpot.z;
  }
});

test("spawnGermCloud keeps unmasked clouds, drops expired ones and caps the list", () => {
  const prev = coldDesk.germClouds;
  const origin: [number, number] = [0, 0];
  const cloud = (now: number, sneezerMasked = false) => ({
    fromPos: origin,
    fromYaw: 0,
    now,
    severity: "mild" as const,
    source: "sneeze" as const,
    indoor: false,
    sneezerMasked,
  });
  try {
    coldDesk.germClouds = [];
    // a masked sneeze leaves no cloud
    spawnGermCloud(cloud(1000, true));
    assert.equal(coldDesk.germClouds.length, 0);
    spawnGermCloud(cloud(1000));
    assert.equal(coldDesk.germClouds.length, 1);
    // long after, the first has expired and only the new one stays
    const later = coldDesk.germClouds[0].expiresAt + 1;
    spawnGermCloud(cloud(later));
    assert.equal(coldDesk.germClouds.length, 1);
    assert.equal(coldDesk.germClouds[0].createdAt, later);
    // the list is capped, oldest first
    for (let i = 1; i <= 30; i++) spawnGermCloud(cloud(later + i));
    assert.equal(coldDesk.germClouds.length, 24);
    assert.equal(coldDesk.germClouds[0].createdAt, later + 7);
  } finally {
    coldDesk.germClouds = prev;
  }
});
