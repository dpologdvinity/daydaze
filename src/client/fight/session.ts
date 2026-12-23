// Local NPC fights share the timed combat rules for street encounters and gym
// sparring. Nearby peers see the pedestrian reactions through the street relay.
import { activeTier, allows } from "../../game/age.ts";
import {
  encodeStreet,
  type NpcFightReaction,
} from "../../game/city/streetNote.ts";
import { wallSeconds } from "../../game/clock.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
} from "../../game/city/pedestrians.ts";
import {
  holdForFight,
  releaseFightWatcher,
} from "../../game/city/streetKnocks.ts";
import { playSoundFile, preloadSounds } from "../../audio/soundFiles.ts";
import {
  pickLine,
  seededRng,
  type RecentLines,
} from "../../game/dialogue/pick.ts";
import { streetPose, type StreetPose } from "../../game/city/streetKnocks.ts";
import { streetSeconds, walkerState } from "../city/streetHits.ts";
import { cityHour } from "../city/daylight.ts";
import type { RoomId } from "../../game/roomTypes.ts";
import {
  beginFight,
  canMove,
  chooseMove,
  opponentOf,
  stepFight,
  type Fight,
  type FighterIndex,
  type FightMove,
} from "../../game/fight/combat.ts";
import { onlineSession } from "../net/session.ts";
import { stopTogether } from "../net/together.ts";
import { createStore } from "../rooms/shared/store.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { crime, crashHeat, wantedHud } from "../world/heat.ts";
import { injuryDesk } from "../world/injury.ts";
import { react, reaction, reactingNow } from "../world/reaction.ts";
import type { ReactionId } from "../../game/reactions.ts";
import { driving } from "../world/driving.ts";

const RANGE = 1.65;
const LEAVE_RANGE = 3.5;
const clock = () => Math.round(wallSeconds() * 1000);
const distance = (x: number, z: number) =>
  Math.hypot(x - playerSpot.x, z - playerSpot.z);

type Opponent = { kind: "npc"; index: number; x: number; z: number };
type Command = { who: FighterIndex; move: FightMove; at: number };
type Bout = {
  fight: Fight;
  opponent: Opponent;
  self: FighterIndex;
  venue: RoomId;
  queue: Command[];
  nextNpc: number;
};
export const fightHud = createStore<{
  bout: Bout | null;
  note: string;
  near: number | null;
}>({ bout: null, note: "", near: null });
export const fighting = createStore<{
  active: boolean;
  npc: number | null;
  sparring: boolean;
}>({ active: false, npc: null, sparring: false });
export const fightPosition: {
  eligible: boolean;
  venue: RoomId;
  x: number;
  z: number;
} = { eligible: false, venue: "city", x: 0, z: 0 };
let lastNpc = 0;
const witnesses: number[] = [];
const witnessPose: StreetPose = {
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
};
export const fightWitness = createStore<{
  bubble: { x: number; z: number; text: string } | null;
}>({ bubble: null });
let witnessUntil = 0;
let recent: RecentLines = [];
function witnessReaction(now: number) {
  if (now < witnessUntil || witnesses.length < 2) return;
  const rng = seededRng(now);
  const index = witnesses[1 + Math.floor(rng() * (witnesses.length - 1))];
  const at = streetPose(
    PEDESTRIANS[index],
    walkerState(index),
    streetSeconds(),
    witnessPose,
  );
  const line = pickLine({
    role: "fight-witness",
    situation: "action-saw-fight",
    rng,
    recent,
  });
  recent = line.recent;
  witnessUntil = now + 3500;
  void playSoundFile("fight-gasp", 0.5);
  fightWitness.set({ bubble: { x: at.x, z: at.z, text: line.text } });
}

const moveReaction: Record<FightMove, ReactionId> = {
  jab: "fight-jab",
  shove: "fight-shove",
  guard: "fight-guard",
  dodge: "fight-dodge",
};
function warmClips() {
  void import("../avatar/human/anims.ts").then(({ loadPack }) =>
    Promise.all([loadPack("", "fight"), loadPack("-m", "fight")]),
  );
}
function start(opponent: Opponent, self: FighterIndex, safe: boolean) {
  const now = clock();
  stopTogether();
  warmClips();
  const bout: Bout = {
    fight: beginFight(now, safe ? "sparring" : "street"),
    opponent,
    self,
    venue: fightPosition.venue,
    queue: [],
    nextNpc: now + 900,
  };
  fightHud.set({ bout, note: "" });
  fighting.set({
    active: true,
    npc: opponent.index,
    sparring: safe,
  });
  preloadSounds([
    "fight-punch",
    "fight-fall",
    "fight-move",
    "fight-gasp",
    "fight-block",
    "fight-bell",
    "fight-cheer",
  ]);
  if (safe) void playSoundFile("fight-bell", 0.6);
  if (!safe) {
    crime("streetFight");
    if (opponent.index >= 0) {
      const time = streetSeconds();
      const center = [opponent.x, opponent.z] as const;
      if (
        holdForFight(
          walkerState(opponent.index),
          PEDESTRIANS[opponent.index],
          time,
          center,
          [playerSpot.x, playerSpot.z],
        )
      )
        witnesses.push(opponent.index);
      const near = nearestPedestrians(center, time, 6, 8, cityHour()).filter(
        (i) => i !== opponent.index && !PEDESTRIANS[i].dog,
      );
      near.forEach((index, i) => {
        const angle = (i * Math.PI * 2) / near.length;
        const point = [
          center[0] + Math.cos(angle) * 3,
          center[1] + Math.sin(angle) * 3,
        ] as const;
        if (
          holdForFight(
            walkerState(index),
            PEDESTRIANS[index],
            time,
            point,
            center,
          )
        )
          witnesses.push(index);
      });
    }
  }
}
export function stopFight(note = "") {
  const { bout } = fightHud.get();
  if (
    bout?.fight.kind === "street" &&
    note === "You walked away." &&
    fightPosition.eligible &&
    wantedHud.get().inSight
  )
    crashHeat(10);
  fightHud.set({ bout: null, note, near: null });
  fighting.set({ active: false, npc: null, sparring: false });
  for (const index of witnesses)
    releaseFightWatcher(walkerState(index), streetSeconds());
  witnesses.length = 0;
  fightWitness.set({ bubble: null });
  witnessUntil = 0;
  lastNpc = clock();
}
export function startNpc(index: number, x: number, z: number) {
  if (
    !fightPosition.eligible ||
    fightHud.get().bout ||
    distance(x, z) > LEAVE_RANGE
  )
    return;
  const safe = fightPosition.venue === "boxing-gym";
  if (
    !safe &&
    fightPosition.venue !== "city" &&
    !(fightPosition.venue === "la-noche" && allows(activeTier(), "alcohol"))
  )
    return;
  if (!safe && (clock() - lastNpc < 4000 || (index >= 0 && index % 5 !== 0))) {
    fightHud.set({ note: "They walk away." });
    lastNpc = clock();
    return;
  }
  start({ kind: "npc", index, x, z }, 0, safe);
}
export function fightMove(move: FightMove) {
  const bout = fightHud.get().bout;
  if (
    !bout ||
    bout.fight.winner !== null ||
    !fightPosition.eligible ||
    bout.queue.some((c) => c.who === bout.self)
  )
    return;
  const now = clock();
  if (!canMove(bout.fight.fighters[bout.self], move, bout.fight.now)) return;
  bout.queue.push({ who: bout.self, at: now, move });
}

export function tickFight() {
  const { bout } = fightHud.get();
  const now = clock();
  if (fightWitness.get().bubble && now >= witnessUntil)
    fightWitness.set({ bubble: null });
  if (!bout) return;
  const at = bout.opponent;
  if (
    !fightPosition.eligible ||
    driving.session ||
    bout.venue !== fightPosition.venue ||
    distance(at.x, at.z) > LEAVE_RANGE
  ) {
    stopFight("You walked away.");
    return;
  }
  fightPosition.x = at.x;
  fightPosition.z = at.z;
  const time = now;
  const inRange = distance(at.x, at.z) <= RANGE;
  const previous = bout.fight;
  if (previous.winner !== null) {
    const until = Math.max(...previous.fighters.map((f) => f.downUntil));
    if (time >= until)
      stopFight(
        previous.winner === bout.self
          ? "You won the bout."
          : "Your opponent won the bout.",
      );
    else fightHud.set({ bout: { ...bout, fight: { ...previous, now: time } } });
    return;
  }
  if (now >= bout.nextNpc) {
    const other = opponentOf(bout.self);
    const rng = seededRng(now);
    const move =
      previous.fighters[bout.self].action?.move === "jab" && rng() < 0.4
        ? "guard"
        : rng() < 0.7
          ? "jab"
          : "shove";
    bout.queue.push({ who: other, at: now, move });
    bout.nextNpc = now + 750 + rng() * 500;
  }
  let next = previous;
  bout.queue.sort((a, b) => a.at - b.at || a.who - b.who);
  while (bout.queue[0] && bout.queue[0].at <= time) {
    const command = bout.queue.shift();
    if (command)
      next = chooseMove(next, command.who, command.move, command.at, inRange);
  }
  next = stepFight(next, time, inRange);
  for (const who of [0, 1] as const) {
    const old = previous.fighters[who];
    const current = next.fighters[who];
    if (current.knockdowns > old.knockdowns) {
      void playSoundFile("fight-fall", 0.8);
      if (witnesses.length > 1) void playSoundFile("fight-cheer", 0.4);
      witnessReaction(now);
    } else if (current.hit > old.hit) {
      void playSoundFile("fight-punch", 0.75);
      witnessReaction(now);
    } else if (current.blocks > old.blocks) {
      void playSoundFile("fight-block", 0.7);
    } else if (current.action && old.action?.at !== current.action.at) {
      if (
        current.action.move === "dodge" ||
        current.action.move === "jab" ||
        current.action.move === "shove"
      ) {
        void playSoundFile("fight-move", 0.6);
      }
    }
  }
  if (next.winner !== null && previous.kind === "sparring")
    void playSoundFile("fight-bell", 0.6);
  if (bout.opponent.index >= 0) {
    const who = opponentOf(bout.self);
    const old = previous.fighters[who];
    const current = next.fighters[who];
    let animation: NpcFightReaction | null = null;
    if (current.knockdowns > old.knockdowns) animation = "trip-fall";
    else if (current.hit > old.hit) animation = "fight-hit";
    else if (current.action && old.action?.at !== current.action.at)
      animation = `fight-${current.action.move}`;
    if (animation)
      onlineSession()?.sendStreet(
        encodeStreet({
          k: "fight",
          i: bout.opponent.index,
          t: wallSeconds(),
          reaction: animation,
        }),
      );
  }
  const before = previous.fighters[bout.self];
  const after = next.fighters[bout.self];
  if (after.knockdowns > before.knockdowns) {
    reaction.playing = null;
    react("trip-fall");
    if (after.injuries > before.injuries) injuryDesk.onImpact?.();
  } else if (after.hit > before.hit) {
    if (reactingNow()?.startsWith("fight-")) reaction.playing = null;
    react("fight-hit");
  } else if (after.action && before.action?.at !== after.action.at)
    react(moveReaction[after.action.move]);
  fightHud.set({ bout: { ...bout, fight: next } });
}
