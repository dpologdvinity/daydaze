// The public city challenge HUD lives alongside the ordinary attendance card.
// It points players toward the event and drives the real local game, without
// changing crowd frequency, city weather, travel or attendance rewards.
import { useEffect, useRef, useState } from "react";
import { Panel } from "../../ui/kit/index.ts";
import {
  CHALLENGES,
  DANCE_CUES,
  RELAY_CUES,
  challengeDirection,
  isChallengeKind,
  type ChallengeAction,
  type ChallengeKind,
  type CompletedChallenge,
  type DanceCue,
} from "../../../game/city/events/challenges.ts";
import {
  distanceTo,
  type CityEvent,
} from "../../../game/city/events/cityEvents.ts";
import {
  challengeClaimed,
  type ChallengeJournal,
} from "../../../game/city/events/challengeJournal.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { flashMobClock, blackoutClock, celebrityClock } from "./eventClocks.ts";
import {
  createCityChallengeSession,
  challengeMapTarget,
  type ChallengeEnvironment,
  type ChallengeSound,
} from "./cityChallengeSession.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { driving } from "../../world/driving.ts";
import { walkInVenueAt } from "../../../game/city/buildings/walkIns.ts";
import { locationSearch } from "../../flags.ts";
import { takeExclusivePhoto } from "../../world/photoRequest.ts";
import { cityHour, readWeather } from "../weather/daylight.ts";
import {
  playArcadeSound,
  type ArcadeSoundId,
} from "../../../audio/arcadeSounds.ts";
import { requestCityMap } from "../../ui/state/cityMapRequest.ts";

const CLOCKS = {
  flashmob: flashMobClock,
  blackout: blackoutClock,
  celebrity: celebrityClock,
};
const SOUNDS: Record<ChallengeSound, ArcadeSoundId> = {
  select: "arcade-select",
  good: "arcade-coin",
  miss: "arcade-fail",
  success: "arcade-win",
  fail: "arcade-gameover",
};
const LABELS: Record<ChallengeAction, string> = {
  groove: "Groove",
  "two-step": "Two-step",
  shimmy: "Shimmy",
  "relay-a": "Relay A",
  "relay-b": "Relay B",
  "relay-c": "Relay C",
  discover: "Spot the star",
  photo: "Take a photo",
};

/** An event preview may be offset or frozen. It cannot award a live claim. */
function readClock(kind: ChallengeKind) {
  const seconds = CLOCKS[kind]();
  const flag = new URLSearchParams(locationSearch()).get(kind);
  return {
    seconds,
    preview:
      (flag !== null && flag.trim() !== "" && Number.isFinite(Number(flag))) ||
      Math.abs(seconds - wallSeconds()) > 1,
  };
}

const environment: Omit<ChallengeEnvironment, "complete" | "dance"> = {
  clock: readClock,
  monotonic: () => performance.now() / 1000,
  position: () =>
    driving.session ||
    driving.passenger ||
    walkInVenueAt(playerSpot.x, playerSpot.z) ||
    Math.abs(playerSpot.y) > 2
      ? null
      : [playerSpot.x, playerSpot.z],
  capture: (done) => {
    const weather = readWeather();
    return takeExclusivePhoto(
      "Celebrity sighting · Downtown Plaza",
      {
        room: "city",
        district: "downtown",
        hour: cityHour(),
        rain: weather.kind === "snow" ? 0 : weather.rain,
      },
      done,
    );
  },
  sound: (cue) => {
    playArcadeSound(SOUNDS[cue], 0.55);
  },
};

/** Opening the map highlights the live event instead of fast-traveling there. */
function showDestination(event: CityEvent) {
  challengeMapTarget.set({ event });
  requestCityMap();
}

function instructions(kind: ChallengeKind): string {
  if (kind === "flashmob")
    return "Match four dance cues as they light up. Hit in the first second for two points; later correct steps score one.";
  if (kind === "blackout")
    return "Wait for each relay to be ready, then connect the highlighted relay. Restore all three before time runs out.";
  return "Follow the star through the plaza, spot her up close, then take a real snapshot nearby.";
}

/** The preview and signed-in practice paths do not advertise a local reward. */
function rewardDescription(
  preview: boolean,
  guest: boolean,
  paid: boolean,
  coins: number,
): string {
  if (preview) return "Preview practice";
  if (!guest) return "Practice round";
  return paid
    ? "Reward already earned"
    : `${coins} coins for a qualified completion`;
}

type Props = {
  journal?: ChallengeJournal | undefined;
  guest: boolean;
  onDance(move: DanceCue): void;
  onComplete(run: CompletedChallenge): void;
  dependencies?: Omit<ChallengeEnvironment, "complete" | "dance">;
};

/** The session is scoped to its venue and identity by App's mount/key. The
 * callback ref keeps the latest save handlers without resetting a playing game. */
export function CityChallengePanel({
  journal,
  guest,
  onDance,
  onComplete,
  dependencies = environment,
}: Props) {
  const callbacks = useRef({ onDance, onComplete });
  useEffect(() => {
    callbacks.current = { onDance, onComplete };
  }, [onDance, onComplete]);
  const [session] = useState(() =>
    createCityChallengeSession({
      ...dependencies,
      complete: (result) => callbacks.current.onComplete(result),
      dance: (move) => callbacks.current.onDance(move),
    }),
  );
  useEffect(() => {
    session.tick();
    const timer = window.setInterval(session.tick, 250);
    return () => {
      window.clearInterval(timer);
      session.dispose();
    };
  }, [session]);
  const view = session.store.use();
  const kind = view.run?.kind ?? view.offer?.kind;
  if (!isChallengeKind(kind)) return null;
  const challengeKind = kind;
  const def = CHALLENGES[challengeKind];
  const at = view.at,
    event = view.offer,
    run = view.run;
  const paid = challengeClaimed(
    journal,
    challengeKind,
    run?.slot ?? event?.slot ?? -1,
  );
  const reward = rewardDescription(view.preview, guest, paid, def.reward);
  const meters = at && event ? distanceTo(event, at) : 0;
  return (
    <Panel
      title={def.title}
      aria-label={def.title}
      className="home-panel city-challenge-panel"
      onClose={session.close}
      closeLabel="Close challenge"
    >
      <p className="game-call">
        {def.destination}
        {at && event
          ? ` · ${Math.round(meters)} m ${challengeDirection(at, event.where)}`
          : ""}
      </p>
      {event && (
        <button type="button" onClick={() => showDestination(event)}>
          Show on city map
        </button>
      )}
      {!run ? (
        <>
          <p>{instructions(challengeKind)}</p>
          <p>{reward}</p>
          <button
            type="button"
            className="game-main"
            disabled={!view.eligible}
            onClick={session.start}
          >
            Start challenge
          </button>
        </>
      ) : run.state === "running" ? (
        <>
          <p className="game-score" aria-label="Challenge progress">
            {run.score}/{def.maximumScore} points · {run.step}/{def.steps} steps
          </p>
          <p aria-live="off">
            {Math.max(0, Math.ceil(run.deadline - view.now))} seconds left
          </p>
          <ChallengeControls
            kind={challengeKind}
            prompt={view.prompt}
            photoPending={view.photoPending}
            meters={meters}
            press={session.press}
          />
          <button type="button" onClick={session.cancel}>
            Leave challenge
          </button>
        </>
      ) : (
        <>
          <p role="status">
            {run.state === "completed"
              ? `${run.qualified ? "Challenge completed!" : "Keep practicing."} ${run.score}/${def.maximumScore} points.`
              : run.reason === "expired"
                ? "Challenge time ran out."
                : "Challenge ended."}
          </p>
          {run.state === "completed" && (
            <p>
              {run.preview
                ? "Preview result"
                : guest
                  ? paid
                    ? "Completion reward recorded."
                    : "Practice result"
                  : "Practice result"}
            </p>
          )}
          <button type="button" onClick={session.replay}>
            Try again
          </button>
        </>
      )}
    </Panel>
  );
}

/** Explicit labels and normal buttons work for mouse, touch and keyboard. */
function ChallengeControls({
  kind,
  prompt,
  photoPending,
  meters,
  press,
}: {
  kind: ChallengeKind;
  prompt: ReturnType<
    typeof import("../../../game/city/events/challenges.ts").challengePrompt
  >;
  photoPending: boolean;
  meters: number;
  press(action: ChallengeAction): void;
}) {
  if (!prompt) return null;
  const choices: readonly ChallengeAction[] =
    kind === "flashmob"
      ? DANCE_CUES
      : kind === "blackout"
        ? RELAY_CUES
        : [prompt.action];
  const ready =
    prompt.ready &&
    (kind !== "celebrity" || meters <= (prompt.action === "discover" ? 10 : 8));
  return (
    <>
      <p role="status">
        {photoPending
          ? "Capturing photo…"
          : ready
            ? `Now: ${LABELS[prompt.action]}`
            : kind === "celebrity"
              ? "Move closer to the star."
              : `Get ready: ${LABELS[prompt.action]}`}
      </p>
      <div className="game-row" role="group" aria-label="Challenge inputs">
        {choices.map((choice) => (
          <button
            type="button"
            key={choice}
            disabled={!ready || photoPending}
            className={choice === prompt.action ? "game-main" : undefined}
            onClick={() => press(choice)}
          >
            {LABELS[choice]}
          </button>
        ))}
      </div>
    </>
  );
}
