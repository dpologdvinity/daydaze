// Client-side controller for the city's solo challenge pilots. The pure rules
// own every input and terminal result; this adapter reads clocks/position,
// requests a real photograph, plays feedback and emits a single local claim.
import { createStore } from "../../rooms/shared/store.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  cityEventAt,
  pickOffer,
  type CityEvent,
} from "../../../game/city/events/cityEvents.ts";
import {
  CHALLENGE_KINDS,
  DANCE_CUES,
  isChallengeKind,
  abortChallenge,
  admitChallenge,
  advanceChallenge,
  challengeInput,
  challengePrompt,
  type ChallengeAction,
  type ChallengeKind,
  type ChallengeRun,
  type CompletedChallenge,
  type DanceCue,
} from "../../../game/city/events/challenges.ts";

/** Location requested by the challenge panel, displayed as a map marker. */
export const challengeMapTarget = createStore<{ event: CityEvent | null }>({
  event: null,
});

export type ChallengeSound = "select" | "good" | "miss" | "success" | "fail";
export type ChallengeEnvironment = {
  clock(kind: ChallengeKind): { seconds: number; preview: boolean };
  monotonic(): number;
  position(): Vec2 | null;
  capture(done: () => void): void | (() => void);
  complete(run: CompletedChallenge): void;
  sound(cue: ChallengeSound): void;
  dance(move: DanceCue): void;
};

type View = {
  offer: CityEvent | null;
  eligible: boolean;
  preview: boolean;
  run: ChallengeRun | null;
  now: number;
  prompt: ReturnType<typeof challengePrompt>;
  photoPending: boolean;
  at: Vec2 | null;
};
const EMPTY: View = {
  offer: null,
  eligible: false,
  preview: false,
  run: null,
  now: 0,
  prompt: null,
  photoPending: false,
  at: null,
};
const CAPTURE_TIMEOUT = 12;

/** A session belongs to one mounted city panel and player identity. */
export function createCityChallengeSession(env: ChallengeEnvironment) {
  const store = createStore(EMPTY);
  const dismissed = new Set<string>();
  let startedMono = 0;
  let captureSequence = 0;
  let captureAt: number | null = null;
  let releaseCapture: (() => void) | void;
  const key = (event: Pick<CityEvent, "kind" | "slot">) =>
    `${event.kind}:${event.slot}`;
  const cancelCapture = () => {
    captureAt = null;
    captureSequence++;
    releaseCapture?.();
    releaseCapture = undefined;
  };

  function time(run: ChallengeRun): number {
    return run.preview
      ? run.started + env.monotonic() - startedMono
      : env.clock(run.kind).seconds;
  }

  function updateRun(next: ChallengeRun, now: number, at: Vec2 | null) {
    const before = store.get().run;
    if (next.state !== "running") cancelCapture();
    store.set({
      offer: cityEventAt(next.kind, now) ?? store.get().offer,
      run: next,
      now,
      at,
      prompt: challengePrompt(next, now),
      photoPending: captureAt !== null,
    });
    if (before?.state !== "running" || next.state === "running") return;
    if (next.state === "completed") {
      env.sound(next.qualified ? "success" : "fail");
      if (next.qualified && !next.preview) env.complete(next);
    } else env.sound("fail");
  }

  function tick() {
    const view = store.get();
    const at = env.position();
    const target = challengeMapTarget.get().event;
    if (target && isChallengeKind(target.kind)) {
      const current = cityEventAt(target.kind, env.clock(target.kind).seconds);
      challengeMapTarget.set({
        event: current?.slot === target.slot ? current : null,
      });
    }
    if (view.run?.state === "running") {
      const run = view.run;
      const reading = env.clock(run.kind);
      const now = time(run);
      if (captureAt !== null && env.monotonic() - captureAt >= CAPTURE_TIMEOUT)
        cancelCapture();
      const next = !at
        ? abortChallenge(run, "left")
        : reading.preview !== run.preview ||
            (run.preview &&
              cityEventAt(run.kind, reading.seconds)?.slot !== run.slot)
          ? abortChallenge(run, "clock-changed")
          : advanceChallenge(run, at, now);
      updateRun(next, now, at);
      return;
    }
    if (view.run) return;
    const events = CHALLENGE_KINDS.flatMap((kind) => {
      const reading = env.clock(kind);
      const event =
        reading.seconds >= 0 ? cityEventAt(kind, reading.seconds) : null;
      return event && !dismissed.has(key(event)) ? [event] : [];
    });
    const offer = at ? pickOffer(events, at) : null;
    const kind = CHALLENGE_KINDS.find((k) => k === offer?.kind);
    const reading = kind ? env.clock(kind) : null;
    store.set({
      offer,
      at,
      eligible: !!(
        offer &&
        at &&
        reading &&
        admitChallenge(offer, at, reading.seconds, reading.preview)
      ),
      preview: reading?.preview ?? false,
      now: reading?.seconds ?? 0,
    });
  }

  function start() {
    tick();
    const { offer, at, run: existing } = store.get();
    const kind = CHALLENGE_KINDS.find((k) => k === offer?.kind);
    if (!offer || !kind || !at || existing) return;
    const reading = env.clock(kind);
    const run = admitChallenge(offer, at, reading.seconds, reading.preview);
    if (!run) return;
    startedMono = env.monotonic();
    store.set({
      run,
      now: reading.seconds,
      preview: reading.preview,
      prompt: challengePrompt(run, reading.seconds),
    });
    env.sound("select");
  }

  function press(action: ChallengeAction) {
    tick();
    const { run, now, at } = store.get();
    if (run?.state !== "running" || !at) return;
    const next = challengeInput(run, action, at, now);
    if (next === run) return;
    if (action === "photo" && next.state === "completed") {
      if (captureAt !== null) return;
      captureAt = env.monotonic();
      const token = ++captureSequence;
      store.set({ photoPending: true });
      releaseCapture = env.capture(() => {
        if (token !== captureSequence) return;
        cancelCapture();
        tick();
        const current = store.get();
        if (current.run?.state !== "running" || !current.at) return;
        updateRun(
          challengeInput(current.run, "photo", current.at, current.now),
          current.now,
          current.at,
        );
      });
      return;
    }
    const dance = DANCE_CUES.find((cue) => cue === action);
    if (dance) env.dance(dance);
    if (next.state === "running")
      env.sound(next.score > run.score ? "good" : "miss");
    updateRun(next, now, at);
  }

  function close() {
    const { offer, run } = store.get();
    if (offer) dismissed.add(key(offer));
    if (run) dismissed.add(key(run));
    cancelCapture();
    store.set(EMPTY);
  }

  function cancel() {
    const { run, now, at } = store.get();
    if (run?.state === "running")
      updateRun(abortChallenge(run, "cancelled"), now, at);
  }

  function replay() {
    cancelCapture();
    store.set(EMPTY);
    tick();
  }

  function dispose() {
    cancelCapture();
    store.set(EMPTY);
    challengeMapTarget.set({ event: null });
  }

  return { store, tick, start, press, close, cancel, replay, dispose };
}
