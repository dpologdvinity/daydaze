// Deterministic player-input rounds for the three existing public city events.
// The baseline event clock, crowd, power and attendance rules are unchanged.
import type { Vec2 } from "../../core/walk.ts";
import { cityEventAt, distanceTo, type CityEvent } from "./cityEvents.ts";
import { flashMobStart } from "./flashMob.ts";
import {
  CHALLENGES,
  isChallengeKind,
  type ChallengeKind,
} from "./challengeKinds.ts";
export {
  CHALLENGES,
  CHALLENGE_KINDS,
  isChallengeKind,
  type ChallengeKind,
} from "./challengeKinds.ts";

export const DANCE_CUES = ["groove", "two-step", "shimmy"] as const;
export type DanceCue = (typeof DANCE_CUES)[number];
export const RELAY_CUES = ["relay-a", "relay-b", "relay-c"] as const;
export type RelayCue = (typeof RELAY_CUES)[number];
export type ChallengeAction = DanceCue | RelayCue | "discover" | "photo";

const BEAT = 4;
const DANCE_WINDOW = 3;
const PERFECT = 1;
const RELAY_DELAY = 1.5;
const BLACKOUT_LIMIT = 25;
const PHOTO_LIMIT = 45;
const DISCOVERY_RADIUS = 10;
const PHOTO_RADIUS = 8;

export type ChallengeAbort = "expired" | "left" | "cancelled" | "clock-changed";
type ChallengeBase = Readonly<{
  kind: ChallengeKind;
  slot: number;
  started: number;
  deadline: number;
  preview: boolean;
  step: number;
  score: number;
  faults: number;
  /** Flash cues use the occurrence-aligned beat; relay cues use the next safe instant. */
  nextAt: number;
}>;
export type RunningChallenge = ChallengeBase & { state: "running" };
export type CompletedChallenge = ChallengeBase & {
  state: "completed";
  qualified: boolean;
  completedAt: number;
};
export type ChallengeRun =
  | RunningChallenge
  | CompletedChallenge
  | (ChallengeBase & { state: "aborted"; reason: ChallengeAbort });

/** Admit only against the current location and event, with enough time to play. */
export function admitChallenge(
  offer: CityEvent,
  at: Vec2,
  t: number,
  preview: boolean,
): RunningChallenge | null {
  if (!isChallengeKind(offer.kind) || !Number.isFinite(t)) return null;
  const live = cityEventAt(offer.kind, t);
  if (
    !live ||
    live.slot !== offer.slot ||
    !(distanceTo(live, at) <= CHALLENGES[offer.kind].radius)
  )
    return null;
  const end = t + live.left;
  const nextAt =
    offer.kind === "flashmob"
      ? flashMobStart(live.slot) +
        Math.ceil((t - flashMobStart(live.slot)) / BEAT) * BEAT
      : t + (offer.kind === "blackout" ? RELAY_DELAY : 0);
  const duration =
    offer.kind === "flashmob"
      ? nextAt - t + 4 * BEAT
      : offer.kind === "blackout"
        ? BLACKOUT_LIMIT
        : PHOTO_LIMIT;
  const minimum =
    offer.kind === "flashmob"
      ? duration
      : offer.kind === "blackout"
        ? 3 * RELAY_DELAY + 1
        : 2;
  if (end - t < minimum) return null;
  return {
    state: "running",
    kind: offer.kind,
    slot: live.slot,
    started: t,
    deadline: Math.min(t + duration, end),
    preview,
    step: 0,
    score: 0,
    faults: 0,
    nextAt,
  };
}

export function abortChallenge(
  run: ChallengeRun,
  reason: ChallengeAbort,
): ChallengeRun {
  return run.state === "running" ? { ...run, state: "aborted", reason } : run;
}

function complete(run: RunningChallenge, t: number): CompletedChallenge {
  const qualified =
    run.kind === "flashmob"
      ? run.score >= 4
      : run.kind === "blackout"
        ? run.faults <= 2
        : true;
  return { ...run, state: "completed", qualified, completedAt: t };
}

/** Time and position are checked on every input and tick. Missed dance cues
 * advance without points, and a completed or abandoned round is immutable. */
export function advanceChallenge(
  run: ChallengeRun,
  at: Vec2,
  t: number,
): ChallengeRun {
  if (run.state !== "running") return run;
  if (!Number.isFinite(t) || t < run.started)
    return abortChallenge(run, "clock-changed");
  const event = cityEventAt(run.kind, t);
  if (!event || event.slot !== run.slot || t >= run.deadline)
    return abortChallenge(run, "expired");
  if (!(distanceTo(event, at) <= CHALLENGES[run.kind].radius))
    return abortChallenge(run, "left");
  if (run.kind !== "flashmob" || t < run.nextAt + DANCE_WINDOW) return run;
  const missed = Math.min(
    4 - run.step,
    Math.floor((t - run.nextAt - DANCE_WINDOW) / BEAT) + 1,
  );
  const next: RunningChallenge = {
    ...run,
    step: run.step + missed,
    faults: run.faults + missed,
    nextAt: run.nextAt + missed * BEAT,
  };
  return next.step === 4 ? complete(next, t) : next;
}

/** Current cue is deterministic from the active occurrence and step. */
export function challengePrompt(
  run: ChallengeRun,
  t: number,
): { action: ChallengeAction; ready: boolean } | null {
  if (run.state !== "running") return null;
  const ready = t >= run.nextAt;
  if (run.kind === "flashmob") {
    const beat = Math.round((run.nextAt - flashMobStart(run.slot)) / BEAT);
    return {
      action: DANCE_CUES[(run.slot + beat) % DANCE_CUES.length] ?? "groove",
      ready: ready && t < run.nextAt + DANCE_WINDOW,
    };
  }
  if (run.kind === "blackout")
    return {
      action:
        RELAY_CUES[(run.slot + run.step) % RELAY_CUES.length] ?? "relay-a",
      ready,
    };
  return { action: run.step === 0 ? "discover" : "photo", ready };
}

/** A press only advances its own cue. Wrong dance steps miss, wrong relay
 * connections incur a fault and reset the short safety wait. Photos require
 * a fresh capture callback in proximity to the moving star. */
export function challengeInput(
  run: ChallengeRun,
  action: ChallengeAction,
  at: Vec2,
  t: number,
): ChallengeRun {
  const current = advanceChallenge(run, at, t);
  if (current.state !== "running") return current;
  const prompt = challengePrompt(current, t);
  if (!prompt?.ready) return current;
  if (current.kind === "flashmob") {
    if (!DANCE_CUES.some((cue) => cue === action)) return current;
    const points =
      action === prompt.action ? (t - current.nextAt < PERFECT ? 2 : 1) : 0;
    const next: RunningChallenge = {
      ...current,
      step: current.step + 1,
      score: current.score + points,
      faults: current.faults + Number(points === 0),
      nextAt: current.nextAt + BEAT,
    };
    return next.step === 4 ? complete(next, t) : next;
  }
  if (current.kind === "blackout") {
    if (!RELAY_CUES.some((cue) => cue === action)) return current;
    if (action !== prompt.action)
      return {
        ...current,
        faults: current.faults + 1,
        nextAt: t + RELAY_DELAY,
      };
    const next: RunningChallenge = {
      ...current,
      step: current.step + 1,
      score: current.score + 1,
      nextAt: t + RELAY_DELAY,
    };
    return next.step === 3 ? complete(next, t) : next;
  }
  const event = cityEventAt("celebrity", t);
  if (
    action !== prompt.action ||
    !event ||
    distanceTo(event, at) >
      (action === "discover" ? DISCOVERY_RADIUS : PHOTO_RADIUS)
  )
    return current;
  const next: RunningChallenge = {
    ...current,
    step: current.step + 1,
    score: current.score + 1,
    nextAt: t,
  };
  return next.step === 2 ? complete(next, t) : next;
}

/** Compass directions use the map's north-up coordinate system. */
export function challengeDirection(from: Vec2, to: Vec2): string {
  const dx = to[0] - from[0],
    dz = to[1] - from[1];
  if (Math.hypot(dx, dz) < 0.5) return "here";
  const directions = [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest",
  ];
  return (
    directions[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8] ??
    "here"
  );
}
