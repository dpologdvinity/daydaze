// A local fight or explicitly accepted room-relay challenge. Only move inputs
// cross the relay. Each client applies the checked combat rules to its own doll.
import { activeTier, allows } from "../../game/core/age.ts";
import {
  encodeStreet,
  type NpcFightReaction,
} from "../../game/city/traffic/streetNote.ts";
import { clockSynced, wallSeconds } from "../../game/core/clock.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
} from "../../game/city/crowd/pedestrians.ts";
import {
  holdForFight,
  heldForFight,
  releaseFightWatcher,
} from "../../game/city/traffic/streetKnocks.ts";
import { playSoundFile, preloadSounds } from "../../audio/soundFiles.ts";
import {
  pickLine,
  seededRng,
  type RecentLines,
} from "../../game/dialogue/pick.ts";
import {
  streetPose,
  type StreetPose,
} from "../../game/city/traffic/streetKnocks.ts";
import {
  liveStreetPose,
  encounterPose,
  streetSeconds,
  walkerState,
} from "../city/traffic/streetHits.ts";
import { cityHour } from "../city/weather/daylight.ts";
import { walkInVenueAt } from "../../game/city/buildings/walkIns.ts";
import { isOffFootAction } from "../../game/social/peerAction.ts";
import {
  beginFight,
  canMove,
  chooseMove,
  opponentOf,
  stepFight,
  type FighterIndex,
  type FightMove,
} from "../../game/fight/combat.ts";
import {
  acceptsFightMove,
  acceptsFightCommit,
  rebaseFightMoveTime,
  validFightMoveTime,
  parseFightMessage,
  receiveChallenge,
  type FightMessage,
} from "../../game/fight/consent.ts";
import { onlineSession } from "../net/session.ts";
import { peerCard } from "../net/peerCard.ts";
import { stopTogether } from "../net/together.ts";
import {
  fightHud,
  fighting,
  fightPosition,
  fightWitness,
  type Bout,
  type Opponent,
} from "./state.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { crime } from "../world/heat.ts";
import { injuryDesk } from "../world/injury.ts";
import {
  endFightReaction,
  outsideFightReaction,
  reactForFight,
} from "../world/reaction.ts";
import type { ReactionId } from "../../game/social/reactions.ts";
import { driving } from "../world/driving.ts";

const RANGE = 1.65;
const LEAVE_RANGE = 3.5;
const DELAY = 500;
const MAX_COMMIT_LAG_MS = 2_000;
const TIMEOUT = 30_000;
const FIGHT_SOUNDS = [
  "fight-punch",
  "fight-fall",
  "fight-move",
  "fight-gasp",
  "fight-block",
  "fight-bell",
  "fight-cheer",
] as const;
const clock = () => Math.round(wallSeconds() * 1000);
const distance = (x: number, z: number) =>
  Math.hypot(x - playerSpot.x, z - playerSpot.z);

let invitationAt = 0;
let lastNpc = 0;
const witnesses: number[] = [];
const witnessPose: StreetPose = {
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
};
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
const remoteName = (id: string) =>
  onlineSession()?.remotePlayers.get(id)?.name ?? "Guest";
export const fightPeerName = (id: string) => remoteName(id);
const send = (id: string, message: FightMessage) =>
  onlineSession()?.sendGame(id, JSON.stringify(message));

function peerPosition(id: string) {
  return onlineSession()?.remotePlayers.get(id)?.next;
}
function allowed(id: string): boolean {
  const peer = peerPosition(id);
  const session = onlineSession();
  return Boolean(
    clockSynced() &&
    fightPosition.eligible &&
    !outsideFightReaction() &&
    fightPosition.venue === "boxing-gym" &&
    peer &&
    session?.status() === "open" &&
    !peerCard.get().mutes.includes(id) &&
    !isOffFootAction(peer.action) &&
    distance(peer.x, peer.z) <= LEAVE_RANGE &&
    (session.room()?.roomId === "boxing-gym" ||
      walkInVenueAt(peer.x, peer.z) === "boxing-gym"),
  );
}

export function warmClips() {
  void import("../avatar/human/anims.ts").then(({ loadPack }) =>
    Promise.all([loadPack("", "fight"), loadPack("-m", "fight")]),
  );
}
function start(opponent: Opponent, self: FighterIndex, safe: boolean) {
  const now = clock();
  stopTogether();
  warmClips();
  const bout: Bout = {
    fight: beginFight(
      now - (opponent.kind === "peer" ? DELAY : 0),
      safe ? "sparring" : "street",
      opponent.kind === "peer",
    ),
    opponent,
    self,
    venue: fightPosition.venue,
    queue: [],
    pending: null,
    send: 0,
    receive: 0,
    nextNpc: now + 900,
  };
  fightHud.set({ bout, note: "" });
  fighting.set({
    active: true,
    npc: opponent.kind === "npc" ? opponent.index : null,
    sparring: safe,
  });
  preloadSounds(FIGHT_SOUNDS);
  if (safe) void playSoundFile("fight-bell", 0.6);
  if (!safe) {
    crime("streetFight");
    if (opponent.kind === "npc" && opponent.index >= 0) {
      const time = streetSeconds();
      const center = [opponent.x, opponent.z] as const;
      const near = nearestPedestrians(
        center,
        time,
        6,
        8,
        cityHour(),
        false,
        (i) => encounterPose(i, time),
      ).filter((i) => i !== opponent.index && !PEDESTRIANS[i].dog);
      near.forEach((index, i) => {
        const angle = (i * Math.PI * 2) / near.length;
        const point = [
          center[0] + Math.cos(angle) * 3,
          center[1] + Math.sin(angle) * 3,
        ] as const;
        const displayed = encounterPose(index, time);
        if (
          holdForFight(
            walkerState(index),
            PEDESTRIANS[index],
            time,
            point,
            center,
            displayed ? [displayed.x, displayed.z] : undefined,
          )
        )
          witnesses.push(index);
      });
    }
  }
}
export function stopFight(note = "", sendStop = true) {
  const { challenge, bout } = fightHud.get();
  if (challenge && sendStop)
    send(challenge.peer, { k: "fight-stop", bout: challenge.bout });
  fightHud.set({ challenge: null, bout: null, note, near: null });
  fighting.set({ active: false, npc: null, sparring: false });
  endFightReaction();
  for (const index of witnesses)
    releaseFightWatcher(walkerState(index), streetSeconds());
  witnesses.length = 0;
  fightWitness.set({ bubble: null });
  witnessUntil = 0;
  if (challenge || bout) lastNpc = clock();
}
export function startNpc(index: number, x: number, z: number) {
  if (
    !fightPosition.eligible ||
    outsideFightReaction() ||
    fightHud.get().bout ||
    fightHud.get().challenge ||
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
  if (index >= 0) {
    if (
      !holdForFight(
        walkerState(index),
        PEDESTRIANS[index],
        streetSeconds(),
        [x, z],
        [playerSpot.x, playerSpot.z],
        [x, z],
      )
    )
      return;
    witnesses.push(index);
  }
  start({ kind: "npc", index, x, z }, 0, safe);
}
export function askFight(id: string) {
  if (!allowed(id) || fightHud.get().bout || fightHud.get().challenge) return;
  const bout = crypto.randomUUID();
  if (send(id, { k: "fight-invite", bout })) {
    invitationAt = clock();
    warmClips();
    preloadSounds(FIGHT_SOUNDS);
    fightHud.set({ challenge: { peer: id, bout, phase: "asked" }, note: "" });
  }
}
export function answerFight(yes: boolean) {
  const challenge = fightHud.get().challenge;
  if (!challenge || challenge.phase !== "invited") return;
  if (
    !yes ||
    !allowed(challenge.peer) ||
    !send(challenge.peer, { k: "fight-accept", bout: challenge.bout })
  ) {
    stopFight();
    return;
  }
  fightHud.set({ challenge: { ...challenge, phase: "active" } });
  start({ kind: "peer", id: challenge.peer }, 1, true);
}

export function listenForFights(): () => void {
  const session = onlineSession();
  if (!session) return () => {};
  const off = [
    session.on("game", ({ from, data }) => {
      const message = parseFightMessage(data);
      if (!message) return;
      const { challenge, bout } = fightHud.get();
      if (message.k === "fight-move") {
        if (!bout || !acceptsFightMove(challenge, from, message, bout.receive))
          return;
        if (!allowed(from)) {
          stopFight("Opponent moved away.");
          return;
        }
        // The room snapshot synchronizes wallSeconds with the server; both
        // fighters submit moves on that common time base. Allow symmetric
        // MAX_COMMIT_LAG_MS skew/lag in both directions and rebase delayed
        // moves onto the receiver's clock so join-time snapshot stalls or
        // brief frame stalls do not abort the bout.
        const commitAt = rebaseFightMoveTime(
          message.at,
          bout.fight.now,
          clock(),
          MAX_COMMIT_LAG_MS,
          MAX_COMMIT_LAG_MS,
        );
        if (commitAt === null) {
          stopFight("Connection interrupted the bout.");
          return;
        }
        const peer = peerPosition(from);
        if (!peer) return;
        const inRange = message.inRange && distance(peer.x, peer.z) <= RANGE;
        if (
          !send(from, {
            k: "fight-commit",
            bout: message.bout,
            n: message.n,
            at: commitAt,
            inRange,
          })
        ) {
          stopFight("Connection interrupted the bout.");
          return;
        }
        bout.receive++;
        bout.queue.push({
          who: opponentOf(bout.self),
          move: message.move,
          at: commitAt,
          inRange,
        });
        return;
      }
      if (message.k === "fight-commit") {
        if (
          !bout ||
          !bout.pending ||
          !acceptsFightCommit(
            challenge,
            from,
            message,
            bout.pending,
            bout.send - 1,
            MAX_COMMIT_LAG_MS,
          )
        )
          return;
        if (
          !validFightMoveTime(
            message.at,
            bout.fight.now,
            clock(),
            MAX_COMMIT_LAG_MS,
            MAX_COMMIT_LAG_MS,
          )
        ) {
          stopFight("Connection interrupted the bout.");
          return;
        }
        bout.queue.push({
          ...bout.pending,
          at: message.at,
          inRange: message.inRange,
        });
        bout.pending = null;
        return;
      }
      const next = receiveChallenge(
        challenge,
        from,
        message,
        allowed(from) && !bout,
      );
      if (next === challenge) {
        if (message.k === "fight-invite")
          send(from, { k: "fight-stop", bout: message.bout });
        return;
      }
      if (!next) {
        stopFight("Challenge ended.", false);
        return;
      }
      invitationAt = clock();
      fightHud.set({ challenge: next });
      if (next.phase === "invited") {
        warmClips();
        preloadSounds(FIGHT_SOUNDS);
      }
      if (next.phase === "active") start({ kind: "peer", id: from }, 0, true);
    }),
    session.on("leave", (id) => {
      if (fightHud.get().challenge?.peer === id)
        stopFight("Opponent left.", false);
    }),
    session.on("status", (status) => {
      if (status !== "open" && fightHud.get().challenge)
        stopFight("Connection interrupted the bout.", false);
    }),
  ];
  return () => {
    off.forEach((f) => f());
    if (fightHud.get().challenge) stopFight("", false);
  };
}

export function fightMove(move: FightMove) {
  const bout = fightHud.get().bout;
  if (
    !bout ||
    bout.fight.winner !== null ||
    !fightPosition.eligible ||
    outsideFightReaction() ||
    bout.pending !== null ||
    bout.queue.some((c) => c.who === bout.self)
  )
    return;
  const now = clock();
  if (!canMove(bout.fight.fighters[bout.self], move, bout.fight.now)) return;
  const position = opponentPosition(bout);
  if (!position) return;
  const inRange = distance(position.x, position.z) <= RANGE;
  if (bout.opponent.kind === "peer") {
    const challenge = fightHud.get().challenge;
    if (
      !challenge ||
      !allowed(bout.opponent.id) ||
      !send(bout.opponent.id, {
        k: "fight-move",
        bout: challenge.bout,
        n: bout.send,
        at: now,
        move,
        inRange,
      })
    )
      return;
    bout.send++;
    bout.pending = { who: bout.self, at: now, move, inRange };
    return;
  }
  bout.queue.push({ who: bout.self, at: now, move, inRange });
}

/** The opponent's latest world position for facing and range. */
export function opponentPosition(bout: Bout) {
  const opponent = bout.opponent;
  if (opponent.kind === "peer") return peerPosition(opponent.id);
  if (opponent.index < 0) return opponent;
  const time = streetSeconds();
  return heldForFight(walkerState(opponent.index), time)
    ? liveStreetPose(opponent.index, time)
    : undefined;
}

export function tickFight() {
  const { challenge, bout } = fightHud.get();
  const now = clock();
  if (fightWitness.get().bubble && now >= witnessUntil)
    fightWitness.set({ bubble: null });
  if (!bout) {
    if (challenge && (!allowed(challenge.peer) || now - invitationAt > TIMEOUT))
      stopFight("Challenge expired.");
    return;
  }
  const at = opponentPosition(bout);
  if (!at) {
    stopFight("The fight was interrupted.");
    return;
  }
  if (
    !fightPosition.eligible ||
    outsideFightReaction() ||
    driving.session ||
    bout.venue !== fightPosition.venue ||
    distance(at.x, at.z) > LEAVE_RANGE ||
    (bout.opponent.kind === "peer" && !allowed(bout.opponent.id))
  ) {
    stopFight("You walked away.");
    return;
  }
  fightPosition.x = at.x;
  fightPosition.z = at.z;
  const time = now - (bout.opponent.kind === "peer" ? DELAY : 0);
  const inRange = distance(at.x, at.z) <= RANGE;
  const previous = bout.fight;
  if (bout.pending && now - bout.pending.at > MAX_COMMIT_LAG_MS) {
    stopFight("Connection interrupted the bout.");
    return;
  }
  // Hold the sender's simulation just behind pending.at until fight-commit
  // resolves, and never step fight.now backward if the clock jitters.
  const simTime = Math.max(
    previous.now,
    bout.pending ? Math.min(time, bout.pending.at - 1) : time,
  );
  if (previous.winner !== null) {
    const until = Math.max(...previous.fighters.map((f) => f.downUntil));
    if (simTime >= until)
      stopFight(
        previous.winner === bout.self
          ? "You won the bout."
          : "Your opponent won the bout.",
        false,
      );
    else
      fightHud.set({ bout: { ...bout, fight: { ...previous, now: simTime } } });
    return;
  }
  if (bout.opponent.kind === "npc" && now >= bout.nextNpc) {
    const other = opponentOf(bout.self);
    const rng = seededRng(now);
    const move =
      previous.fighters[bout.self].action?.move === "jab" && rng() < 0.4
        ? "guard"
        : rng() < 0.7
          ? "jab"
          : "shove";
    bout.queue.push({ who: other, at: now, move, inRange });
    bout.nextNpc = now + 750 + rng() * 500;
  }
  let next = previous;
  bout.queue.sort((a, b) => a.at - b.at || a.who - b.who);
  while (bout.queue[0] && bout.queue[0].at <= simTime) {
    const command = bout.queue.shift();
    if (command)
      next = chooseMove(
        next,
        command.who,
        command.move,
        command.at,
        bout.opponent.kind === "peer" ? command.inRange : inRange,
      );
  }
  next = stepFight(next, simTime, inRange);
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
  if (bout.opponent.kind === "npc" && bout.opponent.index >= 0) {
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
    reactForFight("trip-fall", true);
    if (after.injuries > before.injuries) injuryDesk.onImpact?.();
  } else if (after.hit > before.hit) {
    reactForFight("fight-hit", true);
  } else if (after.action && before.action?.at !== after.action.at)
    reactForFight(moveReaction[after.action.move]);
  fightHud.set({ bout: { ...bout, fight: next } });
}
