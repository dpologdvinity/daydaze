// A local police unit responds to player heat. Traffic and Chase reuse its pose
// for the cruiser body, lights and siren. Wait until the canvas renders its
// first 10 frames so players resuming a wanted courier contract aren't arrested
// during initial shader compilation.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import type { Group } from "three";
import { CITY_AREA } from "../../../game/city/layout.ts";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  CAPTURE_MS,
  captureTime,
  fledFightIntervention,
  hasPoliceSight,
  responseFor,
  starsOf,
} from "../../../game/wanted/wanted.ts";
import {
  findPursuitSpawn,
  OFFICER_STOP_DISTANCE,
  STALL_REDISPATCH_MS,
  stallMs,
} from "../../../game/wanted/pursuitSpawn.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { npcSpawnClear, stepNpcActor } from "../../world/npcSolids.ts";
import { ONLINE } from "../../net/session.ts";
import { getCityStatics } from "../cityStaticStore.ts";
import { gatePursuitTick, hasBlockingDialog } from "./pursuitPause.ts";
import { isSceneReady } from "../../world/ready.ts";
import { setData } from "../../world/dataset.ts";
import { driving } from "../../world/driving.ts";
import { fightHud } from "../../fight/state.ts";
import {
  captureWanted,
  crashHeat,
  heat,
  tickHeat,
  wantedHud,
} from "../../world/heat.ts";
import { getStaminaSnapshot } from "../../world/stamina.ts";
import type { Player } from "../../world/PlayerController.tsx";

/** Milliseconds between pursuit updates (a timer, not the render loop). */
const TICK_MS = 50;
/** Meters per second the responding officer runs on foot and the cruiser drives. */
const OFFICER_SPEED = 2.1;
const CRUISER_SPEED = 14;
/** The officer doll: the default look in navy. */
const OFFICER_LOOK = { ...DEFAULT_LOOK, outfitColor: "#172c50" };

/**
 * The responding unit's live pose, shared with Chase (siren and lights) and
 * Traffic (the cruiser body): `cruiser` is true while it comes by car, `yaw`
 * uses the traffic convention (0 faces +x), `travel` is meters moved so far.
 */
export const pursuer = { cruiser: false, x: 0, z: 0, yaw: 0, travel: 0 };

/**
 * Runs the local police response on a timer: while she has stars, a unit is
 * spawned out of sight, approaches (on foot, or by cruiser if she is driving),
 * and capture time builds while it sees her. Renders the officer doll when on
 * foot. Pauses for dialogs offline and while the tab is hidden (pursuitPause.ts).
 */
export function PlayerPursuit({ player }: { player: Player }) {
  const { stars } = wantedHud.use();
  const canvas = useThree((s) => s.gl.domElement);
  const officer = useRef<Group>(null);
  const walk = useRef({ speed: 0 });

  useEffect(() => {
    let unit: [number, number] | null = null;
    let captureMs = 0;
    let respondingInCar = false;
    let nextDispatch = 0;
    let stalled = 0;
    let intervention: { start: Vec2; officer: Vec2; until: number } | null =
      null;
    let previous = performance.now();
    const tick = () => {
      const now = performance.now();
      const prev = previous;
      const frames = Number(canvas.dataset.frames ?? 0);
      const ready = isSceneReady() && Number.isFinite(frames) && frames >= 10;
      const hidden = document.hidden;
      const gate = gatePursuitTick({
        previous: prev,
        now,
        maxDtMs: 150,
        ready,
        hidden,
        online: ONLINE,
        dialogOpen: !ONLINE && hasBlockingDialog(canvas.ownerDocument),
      });
      previous = gate.previous;
      if (!gate.run) {
        if (gate.resetCapture) captureMs = 0;
        else walk.current.speed = 0;
        if (gate.pauseMs > 0) {
          if (intervention) intervention.until += gate.pauseMs;
          if (nextDispatch > prev) nextDispatch += gate.pauseMs;
        }
        return;
      }
      const { dt } = gate;
      const stars = starsOf(heat.state);
      setData(canvas.dataset, "heat", heat.state.heat.toFixed(0));
      if (stars === 0) {
        unit = null;
        intervention = null;
        captureMs = 0;
        pursuer.cruiser = false;
        if (officer.current) officer.current.visible = false;
        return;
      }
      const car = driving.session?.kind === "city" ? driving.session.car : null;
      const onWheels = car !== null;
      const target: Vec2 = car?.position ?? player.walk.pos;
      if (
        unit &&
        respondingInCar &&
        !onWheels &&
        !npcSpawnClear(CITY_AREA, getCityStatics(), unit, 0)
      ) {
        unit = null;
        nextDispatch = now;
      }
      if (intervention) {
        if (now > intervention.until) intervention = null;
        else if (
          fledFightIntervention(
            intervention.start,
            intervention.officer,
            target,
            onWheels || getStaminaSnapshot().mode !== "walk",
          )
        ) {
          crashHeat(10);
          intervention = null;
        }
      }
      if (!unit && now >= nextDispatch) {
        nextDispatch = now + 500;
        const statics = getCityStatics();
        const start = findPursuitSpawn(
          CITY_AREA,
          target,
          player.yaw,
          onWheels
            ? undefined
            : (at) => npcSpawnClear(CITY_AREA, statics, at, 0),
        );
        unit = start && [start[0], start[1]];
        stalled = 0;
      }
      if (onWheels !== respondingInCar) {
        captureMs = 0;
        stalled = 0;
      }
      respondingInCar = onWheels;

      let sees = false;
      let redispatch = false;
      let distance = Infinity;
      if (unit) {
        const dx = target[0] - unit[0];
        const dz = target[1] - unit[1];
        distance = Math.hypot(dx, dz);
        sees =
          !player.seat?.inside &&
          distance <= responseFor(stars).sightRadius &&
          hasPoliceSight(unit, target, CITY_AREA.blockers);
        const speed = respondingInCar ? CRUISER_SPEED : OFFICER_SPEED;
        const step = sees
          ? Math.min(
              Math.max(0, distance - OFFICER_STOP_DISTANCE),
              (speed * dt) / 1000,
            )
          : 0;
        if (step > 0) {
          pursuer.yaw = Math.atan2(-dz, dx);
          const next = respondingInCar
            ? ([
                unit[0] + (step * dx) / distance,
                unit[1] + (step * dz) / distance,
              ] as const)
            : stepNpcActor(
                officer.current,
                CITY_AREA,
                getCityStatics(),
                unit,
                target,
                0,
                step,
              );
          const moved = Math.hypot(next[0] - unit[0], next[1] - unit[1]);
          unit[0] = next[0];
          unit[1] = next[1];
          if (!respondingInCar) {
            stalled = stallMs(stalled, step, moved, dt);
            redispatch = stalled >= STALL_REDISPATCH_MS;
          }
          distance = Math.hypot(target[0] - unit[0], target[1] - unit[1]);
          walk.current.speed = dt > 0 ? (moved * 1000) / dt : 0;
        }
        pursuer.x = unit[0];
        pursuer.z = unit[1];
        pursuer.travel += step;
        if (step === 0) {
          walk.current.speed = 0;
          stalled = 0;
        }
        if (redispatch) {
          unit = null;
          stalled = 0;
          nextDispatch = now;
        }
      }
      pursuer.cruiser = unit !== null && respondingInCar;
      const group = officer.current;
      if (group) group.visible = unit !== null && !respondingInCar;
      tickHeat(dt, sees);
      captureMs = captureTime(
        captureMs,
        dt,
        distance,
        car?.speed ?? null,
        sees,
      );
      if (
        unit &&
        sees &&
        distance < 6 &&
        fightHud.get().bout?.fight.kind === "street"
      ) {
        intervention ??= {
          start: [target[0], target[1]],
          officer: [unit[0], unit[1]],
          until: now + 10_000,
        };
        void import("../../fight/session.ts").then(({ stopFight }) => {
          if (fightHud.get().bout?.fight.kind === "street")
            stopFight("Police broke up the fight.");
        });
      }
      if (captureMs >= CAPTURE_MS) captureWanted(Date.now());
    };
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearInterval(timer);
      pursuer.cruiser = false;
      tickHeat(0, false);
    };
  }, [canvas, player]);

  useFrame(() => {
    const group = officer.current;
    if (!group) return;
    group.position.set(pursuer.x, 0, pursuer.z);
    group.rotation.y = pursuer.yaw + Math.PI / 2;
  });

  return stars > 0 ? (
    <Suspense fallback={null}>
      <group ref={officer} visible={false}>
        <Doll
          look={OFFICER_LOOK}
          mood="idle"
          walk={walk}
          seed={78}
          scriptedNpcMotion
        />
      </group>
    </Suspense>
  ) : null;
}
