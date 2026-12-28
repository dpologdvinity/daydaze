// Player-facing fight controls and the sampled city/gym interaction clock.
import { useEffect, useRef } from "react";
import { activeTier, allows } from "../../game/core/age.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
} from "../../game/city/crowd/pedestrians.ts";
import {
  streetPose,
  type StreetPose,
} from "../../game/city/traffic/streetKnocks.ts";
import { WALK_INS, cityPoint } from "../../game/city/buildings/walkIns.ts";
import { BAR_OPPONENT, BOXING_OPPONENT } from "../../game/fight/boxingGym.ts";
import {
  FIGHT_MOVES,
  canMove,
  opponentOf,
  type FightMove,
} from "../../game/fight/combat.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { Button, Panel } from "../ui/kit/index.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { driving } from "../world/driving.ts";
import {
  encounterPose,
  streetSeconds,
  walkerState,
} from "../city/traffic/streetHits.ts";
import { cityHour } from "../city/weather/daylight.ts";
import { ignoresKeys } from "../world/keyTargets.ts";
import {
  answerFight,
  fightMove,
  listenForFights,
  fightPeerName,
  startNpc,
  stopFight,
  tickFight,
  warmClips,
} from "./session.ts";
import { fightHud, fightPosition } from "./state.ts";

const LABELS: Record<FightMove, string> = {
  shove: "Shove",
  jab: "Jab",
  guard: "Guard",
  dodge: "Dodge",
};
const KEYS = ["Digit1", "Digit2", "Digit3", "Digit4"];
const gym = WALK_INS.find((w) => w.venue === "boxing-gym");
const gymCityAt = gym ? cityPoint(gym.floor, BOXING_OPPONENT) : BOXING_OPPONENT;
const bar = WALK_INS.find((w) => w.venue === "la-noche");
const barCityAt = bar ? cityPoint(bar.floor, BAR_OPPONENT) : BAR_OPPONENT;
const pose: StreetPose = { x: 0, z: 0, yaw: 0, held: false, reaction: null };

function npcAt(index: number) {
  return (
    encounterPose(index, streetSeconds()) ??
    streetPose(PEDESTRIANS[index], walkerState(index), streetSeconds(), pose)
  );
}
function provoke(index: number) {
  const at = npcAt(index);
  startNpc(index, at.x, at.z);
}

export function FightPanel({ room, venue }: { room: RoomId; venue: RoomId }) {
  const gymAt = room === "city" ? gymCityAt : BOXING_OPPONENT;
  const barAt = room === "city" ? barCityAt : BAR_OPPONENT;
  const { challenge, bout, note, near } = fightHud.use();
  const active = bout !== null;
  const lastBump = useRef<number | null>(null);
  const dismissed = useRef<number | null>(null);
  useEffect(() => listenForFights(), []);
  useEffect(() => {
    fightPosition.venue = venue;
    let lastX = playerSpot.x;
    let lastZ = playerSpot.z;
    const tick = () => {
      const previousX = lastX;
      const previousZ = lastZ;
      lastX = playerSpot.x;
      lastZ = playerSpot.z;
      tickFight();
      if (fightHud.get().bout) return;
      if (!fightPosition.eligible) {
        // in a car the encounter panel would sit over the car's controls, and
        // a note from the sidewalk ("They walk away.") no longer applies
        const inCar = !!driving.session || !!driving.passenger;
        const { near, note } = fightHud.get();
        if (near !== null || (inCar && note))
          fightHud.set(inCar ? { near: null, note: "" } : { near: null });
        return;
      }
      const street = venue === "city";
      let index: number | null = null;
      if (street) {
        const time = streetSeconds();
        const candidates = nearestPedestrians(
          [playerSpot.x, playerSpot.z],
          time,
          4,
          2.5,
          cityHour(),
          false,
          (i) => encounterPose(i, time),
        );
        index =
          candidates.find((i) => !PEDESTRIANS[i].dog && !npcAt(i).held) ?? null;
        if (index !== null) {
          const at = npcAt(index);
          const gap = Math.hypot(at.x - lastX, at.z - lastZ);
          const bumped = gap < 0.5;
          const approaching =
            Math.hypot(at.x - previousX, at.z - previousZ) > gap + 0.02;
          if (
            bumped &&
            approaching &&
            lastBump.current !== index &&
            dismissed.current !== index
          ) {
            lastBump.current = index;
            provoke(index);
          } else if (!bumped) lastBump.current = null;
        } else lastBump.current = null;
      } else if (
        venue === "boxing-gym" &&
        Math.hypot(gymAt[0] - playerSpot.x, gymAt[1] - playerSpot.z) <= 3.5
      )
        index = -1;
      if (
        venue === "la-noche" &&
        allows(activeTier(), "alcohol") &&
        Math.hypot(barAt[0] - playerSpot.x, barAt[1] - playerSpot.z) <= 3.5
      )
        index = -2;
      if (index !== dismissed.current) dismissed.current = null;
      if (index === dismissed.current) index = null;
      if (index !== fightHud.get().near) {
        if (index !== null) warmClips();
        fightHud.set({ near: index });
      }
    };
    const timer = window.setInterval(tick, 75);
    return () => {
      window.clearInterval(timer);
      stopFight();
      fightPosition.venue = "city";
    };
  }, [venue, gymAt, barAt]);
  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        ignoresKeys(event.target, event.code)
      )
        return;
      const move = FIGHT_MOVES[KEYS.indexOf(event.code)];
      if (!move) return;
      event.preventDefault();
      fightMove(move);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active]);
  if (challenge && challenge.phase !== "active")
    return (
      <Panel
        title="Fight challenge"
        className="home-panel fight-panel"
        onClose={() => stopFight()}
        closeLabel="Dismiss fight challenge"
      >
        <p>
          {challenge.phase === "invited"
            ? `${fightPeerName(challenge.peer)} challenges you to spar.`
            : `Waiting for ${fightPeerName(challenge.peer)}.`}
        </p>
        {challenge.phase === "invited" && (
          <div className="game-row">
            <Button onClick={() => answerFight(true)}>Accept</Button>
            <Button onClick={() => answerFight(false)}>Decline</Button>
          </div>
        )}
      </Panel>
    );
  if (bout) {
    const me = bout.fight.fighters[bout.self];
    const other = bout.fight.fighters[opponentOf(bout.self)];
    const incoming =
      bout.queue.some(
        (c) => c.who !== bout.self && (c.move === "jab" || c.move === "shove"),
      ) ||
      (other.action &&
        !other.action.landed &&
        (other.action.move === "jab" || other.action.move === "shove"));
    return (
      <Panel
        title={bout.fight.kind === "sparring" ? "Sparring" : "Street fight"}
        className="home-panel fight-panel"
        onClose={() => stopFight("You walked away.")}
        closeLabel="Walk away from fight"
      >
        <label>
          Your stamina <meter min={0} max={100} value={me.stamina} />
        </label>
        <label>
          Opponent stamina <meter min={0} max={100} value={other.stamina} />
        </label>
        <p
          data-fight-hits={`${me.hit}:${other.hit}`}
          data-fight-contacts={me.hit + other.hit + me.blocks + other.blocks}
        >
          Knockdowns {me.knockdowns} / {other.knockdowns}
        </p>
        <p>
          {me.downUntil > bout.fight.now
            ? "Getting back up…"
            : incoming
              ? "Incoming! Guard or dodge."
              : "Move into range to land a hit."}
        </p>
        <div className="game-row" role="group" aria-label="Fight moves">
          {FIGHT_MOVES.map((move, i) => (
            <Button
              key={move}
              disabled={
                bout.fight.winner !== null || !canMove(me, move, bout.fight.now)
              }
              onClick={() => fightMove(move)}
            >
              {i + 1} {LABELS[move]}
            </Button>
          ))}
        </div>
        <Button onClick={() => stopFight("You walked away.")}>Walk away</Button>
      </Panel>
    );
  }
  if (near === null && !note) return null;
  return (
    <Panel
      title={venue === "boxing-gym" ? "Boxing" : "Street encounter"}
      className="home-panel fight-panel"
      onClose={() => {
        dismissed.current = near;
        fightHud.set({ note: "", near: null });
      }}
      closeLabel="Dismiss encounter"
    >
      {note && <p role="status">{note}</p>}
      {near !== null &&
        (near === -1 ? (
          <Button onClick={() => startNpc(-1, gymAt[0], gymAt[1])}>
            Spar with trainer
          </Button>
        ) : near === -2 ? (
          <Button onClick={() => startNpc(-2, barAt[0], barAt[1])}>
            Provoke patron
          </Button>
        ) : (
          <Button onClick={() => provoke(near)}>Provoke pedestrian</Button>
        ))}
    </Panel>
  );
}
