// Moves the player's doll: taps and keys feed a fixed-step walker (see
// `src/game/walker.ts`) and the drawn pose is interpolated between steps.
import { coldPaceMultiplier, coldStage, coldSway } from "../../game/cold.ts";
import { isInjured, limpAngle } from "../../game/injury.ts";
import { coldDesk } from "./cold.ts";
import { injuryDesk } from "./injury.ts";
import { useFrame } from "@react-three/fiber";
import { playerSpot } from "./playerSpot.ts";
import { liftOf, mirrored, roleMove } from "../../game/dance/together.ts";
import { faceHeight } from "../../game/dance/reach.ts";
import { onlineSession } from "../net/session.ts";
import { pairUp } from "../net/together.ts";
import { gameClip } from "../rooms/shared/game3d/gameClip.ts";
import { carrying } from "../rooms/homeUses.ts";
import {
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import * as THREE from "three";
import { clampToArea, type WalkArea } from "../../game/area.ts";
import { DEFAULT_BODY, type BodyShape } from "../../game/body.ts";
import {
  stillClipsOf,
  type DanceMoveId,
  type Holds,
} from "../../game/dance/moves.ts";

// the pose for lying on a bed
const LAY_HOLD = stillClipsOf("lay")[0]?.id ?? "built";
import {
  modelSuffix,
  type Look,
  type Mood,
  type SwimLook,
} from "../../game/look.ts";
import {
  JUMP_CODES,
  moveAction,
  MOVE_CODES,
  SPRINT_CODES,
} from "../../game/input.ts";
import type { Portal, Spawn } from "../../game/rooms.ts";
import {
  pathLength,
  POOL,
  samplePath,
  type Slide,
} from "../../game/waterPark.ts";
import {
  createWalker,
  SIM_STEP,
  setTarget,
  stepWalker,
  turnBetween,
  type Walker,
} from "../../game/walker.ts";
import { WALK_SPEED, type Vec2 } from "../../game/walk.ts";
import {
  riseFrom,
  seatPose,
  stepSeatMove,
  type RootPose,
  type SeatMove,
} from "../../game/seatMove.ts";
import { pickTransition } from "../../game/dance/transitions.ts";
import { reactionClip, type ReactionId } from "../../game/reactions.ts";
import { reactingNow, tickReactionClock } from "./reaction.ts";
import { seatedHold } from "../../game/dance/seatActions.ts";
import {
  canTriggerJump,
  endJump,
  jumpClipFor,
  jumping,
  spaceClaimed,
  startJump,
} from "./jump.ts";
import {
  getStaminaSnapshot,
  spendJumpStamina,
  tickStaminaFrame,
} from "./stamina.ts";
import {
  createShiftSprintState,
  onShiftDown,
  onShiftUp,
  resetShiftSprint,
  resolveRunMode,
  type RunMode,
} from "../../game/stamina.ts";
import { TIME_SCALE } from "../timeScale.ts";
import { naturalPace } from "../../game/dance/clips.ts";
import { createPace, groundSpeed, stepPace } from "../../game/dance/pace.ts";
import { gaitOf } from "../../game/gaits.ts";
import { paceIn, waterState, type WaterState } from "../../game/openWater.ts";
import { afloat } from "../avatar/human/afloat.ts";
import type { Water } from "./water.ts";
import { useReducedMotion } from "../motion.ts";
import type { WalkState } from "../avatar/Doll.tsx";
import { hdr } from "../rooms/shared/materials.ts";
import { driving } from "./driving.ts";
import { ignoresKeys } from "./keyTargets.ts";
import { playGlide, playStep, type Surface } from "../../audio/worldSounds.ts";
import { SKATE_SPEED, skates } from "./skates.ts";
import { groundAt } from "../../game/city/ground.ts";
import { roomSurface } from "../../game/surface.ts";
import type { RoomId } from "../../game/roomTypes.ts";
import { playStepFile } from "../../audio/soundFiles.ts";
import { submergedView } from "./submerged.ts";
import { stick } from "./joystick.ts";
import { getMeters } from "../effects/high.ts";
import { needPace } from "../../game/food/needs.ts";
import { getFoodState } from "../food/store.ts";
import { paceBoost } from "../../game/effects/substances.ts";

// The doll (and the glTF loader behind it) loads as its own chunk, not with the
// entry chunks; the room's Suspense boundary in World already waits.
const Doll = lazy(() =>
  import("../avatar/Doll.tsx").then((m) => ({ default: m.Doll })),
);

/** Frame time the simulation may catch up on; longer gaps (a hidden tab) are dropped. */
const MAX_CATCH_UP = 0.25;

/**
 * The walker is simulated at a fixed step and the drawn pose is interpolated.
 * A seat or a slide takes over the drawn pose and pauses the walker.
 */
export type Player = {
  /** Drawn position, between the last two simulation steps. */
  pos: THREE.Vector3;
  yaw: number;
  walk: Walker;
  /** The walker at the start of the last step, for interpolation. */
  before: { pos: Vec2; yaw: number };
  /** Frame time not yet simulated, in seconds. */
  acc: number;
  /** Set while a ride carries the doll; walking pauses and the seat wins. */
  seat: {
    position: THREE.Vector3;
    yaw: number;
    lie?: boolean | undefined;
    /** A ride seat (horse, cup, chair): she sits while it holds her. */
    sit?: boolean;
    /** Head over heels, radians, about her hips: flips and tumbles. */
    flip?: number;
    /** Her legs keep walking while the seat carries her (a runway strut). */
    stride?: boolean;
    /** Inside a closed vehicle (a taxi): out of sight, like her own car. */
    inside?: boolean;
    /** The clip she holds seated here instead of her own pick (a cafe table's
     * idle, typing at a desk): a chair seat's, see game/seats.ts. */
    hold?: string | undefined;
  } | null;
  /** Set while seated on a chair (not a ride): the doll sits until she moves. */
  sitting: boolean;
  /** A chair seat's sit-down or stand-up: eases her root between the spot
   * she walked to and the seat (game/seatMove.ts). Kept, settled, while she
   * sits, so standing up can run it back; null once she is on her feet. It
   * names the seat it moves, so a ride that takes her seat over is left be. */
  seatMove: { move: SeatMove; seat: NonNullable<Player["seat"]> } | null;
  /** A slide ride: `t` runs 0..1 down the slide, then `swim` counts seconds. */
  ride: { slide: Slide; length: number; t: number; swim: number } | null;
};

export function createPlayer(spawn: Spawn): Player {
  const walk = createWalker(spawn);
  const [x, z] = walk.pos;
  return {
    pos: new THREE.Vector3(x, 0, z),
    yaw: walk.yaw,
    walk,
    before: { pos: walk.pos, yaw: walk.yaw },
    acc: 0,
    seat: null,
    sitting: false,
    seatMove: null,
    ride: null,
  };
}

/** Puts the player on a point at once, without walking there. */
export function placePlayer(player: Player, x: number, z: number) {
  player.walk.pos = [x, z];
  player.before.pos = player.walk.pos;
  player.before.yaw = player.walk.yaw;
  player.pos.set(x, 0, z);
  player.acc = 0;
}

/** Puts the player at the top of a slide. Ignored mid-ride or mid-portal. */
export function startRide(player: Player, slide: Slide, t = 0) {
  if (player.ride || player.walk.leaving) return;
  player.walk.target = null;
  player.ride = { slide, length: pathLength(slide.path), t, swim: 0 };
}

/** Sends a click on the floor to the player as a walk target. */
export function walkTo(player: Player, area: WalkArea, point: Vec2) {
  setTarget(player.walk, area, point);
}

// a chair's stand-up when the clip pack isn't known: about a second
const RISE_FALLBACK = 1;
const rootPose: RootPose = { x: 0, y: 0, z: 0, yaw: 0 };

const SLIDE_SPEED = 6.5;
const SWIM_SECONDS = 1.6;
const SEAT = 0.42;

const NO_PORTALS = new WeakMap<WalkArea, WalkArea>();
function withoutPortals(area: WalkArea): WalkArea {
  let cached = NO_PORTALS.get(area);
  if (!cached) {
    cached = { ...area, portals: [] };
    NO_PORTALS.set(area, cached);
  }
  return cached;
}

/** Moves a riding player; returns how the doll should hold itself. */
function ride(
  player: Player,
  area: WalkArea,
  dt: number,
  calm: boolean,
): "sit" | "idle" | null {
  const r = player.ride;
  if (!r) return null;
  if (r.t < 1) {
    // reduced motion skips the slide and goes straight to the splash
    r.t = calm ? 1 : Math.min(1, r.t + (dt * SLIDE_SPEED) / r.length);
    const { point, yaw } = samplePath(r.slide.path, r.t);
    // the path is the rider's hips; the doll's origin is at its feet
    player.pos.set(point[0], point[1] - SEAT, point[2]);
    player.yaw = yaw;
    return "sit";
  }
  r.swim += dt;
  if (r.swim < SWIM_SECONDS) {
    // treading water: shoulders above the surface, a little bob
    const bob = calm ? 0 : Math.sin(r.swim * 5) * 0.04;
    player.pos.y = POOL.water - 1.12 + bob;
    return "idle";
  }
  const [x, z] = clampToArea(area, r.slide.exit);
  placePlayer(player, x, z);
  player.yaw = 0;
  player.walk.yaw = 0;
  player.before.yaw = 0;
  player.ride = null;
  return null;
}

/** Meters between footsteps. */
const STEP_METRES = 0.72;
const GLIDE_METRES = 2.2;
/** Where a flip pivots: about her hips. */
const HIP = 0.95;

/** One footstep: the recording for pavement, planks or sand once it has
 * loaded; otherwise the synthesized step for the material underfoot. */
function stepOn(surface: Surface): void {
  if (playStepFile(surface)) return;
  playStep(surface);
}

/** How the sea holds her at a point: dry, wading or afloat (always, diving). */
function stateIn(water: Water | null, at: Vec2): WaterState {
  if (!water) return "dry";
  return water.dive ? "swim" : waterState(water.depthAt(at[0], at[1]));
}

/** Meters of the doll's feet above the room's surface level (the sand, the
 * seabed). Wading stands on the seabed under the surface; swimming lowers
 * her until the stroke's body floats half under; treading drops her to the
 * shoulders. Diving lifts her off the bottom. */
const FLOAT_Y = -0.5;
const TREAD_Y = -1.15;
function seaLevel(
  water: Water | null,
  state: WaterState,
  at: Vec2,
  moving: boolean,
): number {
  if (!water || state === "dry") return 0;
  if (water.dive)
    return (water.floorAt?.(at[0], at[1]) ?? 0) + (moving ? 0.9 : 0.3);
  if (state === "wade") return -water.depthAt(at[0], at[1]);
  return moving ? FLOAT_Y : TREAD_Y;
}

function useHeldKeys() {
  const held = useRef(new Set<string>());
  const shiftSprint = useRef(createShiftSprintState());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tracked = MOVE_CODES.has(e.code) || SPRINT_CODES.has(e.code);
      if (!tracked || e.altKey || e.ctrlKey || e.metaKey) return;
      if (driving.session || driving.passenger) return;
      if (ignoresKeys(e.target, e.code)) return;
      if (SPRINT_CODES.has(e.code)) {
        onShiftDown(shiftSprint.current, performance.now(), e.repeat);
      }
      held.current.add(e.code);
      if (e.code.startsWith("Arrow")) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      held.current.delete(e.code);
      if (SPRINT_CODES.has(e.code))
        onShiftUp(shiftSprint.current, held.current);
    };
    const clear = () => {
      held.current.clear();
      resetShiftSprint(shiftSprint.current);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);
  return { held, shiftSprint };
}

const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const head = new THREE.Vector3();

/** A move action (right, forward) turned to the world, relative to the camera. */
function worldDirection(local: Vec2, camera: THREE.Camera): Vec2 | null {
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  right.crossVectors(forward, UP);
  const x = forward.x * local[1] + right.x * local[0];
  const z = forward.z * local[1] + right.z * local[0];
  const len = Math.hypot(x, z);
  return len > 0 ? [x / len, z / len] : null;
}

export function PlayerController({
  editing = false,
  player,
  area,
  look,
  swim,
  body,
  mood: picked,
  dance: pickedDance,
  holds,
  onMove,
  tag,
  onPortal,
  water = null,
  room,
}: {
  editing?: boolean;
  player: Player;
  area: WalkArea;
  room?: RoomId;
  look: Look;
  swim: SwimLook | null;
  body: BodyShape;
  mood: Mood;
  dance: DanceMoveId;
  /** The player's picked held pose for the Pose and Sit moods (and seats). */
  holds: Holds;
  /** Fires when the player starts walking, so a dance can end. */
  onMove: () => void;
  /** DOM name tag and chat bubble, pinned above the doll's head each frame. */
  tag: RefObject<HTMLDivElement | null>;
  onPortal: (portal: Portal) => void;
  /** In a sea room: the depth under her, which wades, swims or dives her. */
  water?: Water | null;
}) {
  // an emote with another player overrides the picked mood (see net/together.ts)
  const { pair } = pairUp.use();
  const paired = pair?.placed ? pair : null;
  // an in-world game's clip (a dig, a dive) overrides both
  const { move: gameMove } = gameClip.use();
  const mood: Mood = gameMove || paired ? "dance" : picked;
  const dance =
    gameMove ?? (paired ? roleMove(paired.e, paired.role) : pickedDance);
  // a piggyback rider is up on the lead's back, carried wherever they go
  const lift = paired?.role === "follow" ? liftOf(paired.e) : 0;
  // kissing someone: the face this doll bends or rises to meet (reach.ts); a
  // peer's doll is drawn at the default body
  // shortcut: read when the pair changes, so a partner whose look arrives
  // after that gets no reach until the next render; subscribe if seen
  const partnerLook = paired
    ? onlineSession()?.remotePlayers.get(paired.id)?.look
    : null;
  const partnerFace = partnerLook
    ? faceHeight(partnerLook, DEFAULT_BODY)
    : undefined;
  const g = useRef<THREE.Group>(null);
  const gait = useRef<WalkState>({ speed: 0 });
  // her walking speed, m/s: a stroll at her style's pace, a hurry on long trips
  // carrying apartment furniture: both hands full, so the carry walk
  const { key: carried } = carrying.use();
  const worn = useMemo(
    () => (carried ? { ...look, gait: "carrying" } : look),
    [look, carried],
  );
  const clipSpeed = naturalPace(
    gaitOf(worn.gait).clip,
    modelSuffix(look) === "-m",
  );
  const pace = useRef(createPace(clipSpeed));
  const marker = useRef<THREE.Mesh>(null);
  const { held, shiftSprint } = useHeldKeys();
  const calm = useReducedMotion();
  // "lay": lying on a bed, the Sit mood with the lying pose
  const [riding, setRiding] = useState<Mood | "lay" | null>(null);
  const shownRide = useRef<Mood | "lay" | null>(null);
  const [coughing, setCoughing] = useState<"mild" | "severe" | null>(null);
  const shownCough = useRef<"mild" | "severe" | null>(null);
  const walking = useRef(false);
  const reactShown = useRef<ReactionId | null>(null);
  const tagAt = useRef<{
    el: HTMLDivElement | null;
    shown: boolean;
    x: number;
    y: number;
  }>({ el: null, shown: false, x: NaN, y: NaN });
  const stepDist = useRef(0);
  const swimY = useRef(0);
  const lastPos = useRef(new THREE.Vector3().copy(player.pos));

  // Space jumps in any room (standing or moving) unless an active minigame claims it.
  useEffect(() => {
    if (editing) return;
    const key = (e: KeyboardEvent) => {
      const allowed = canTriggerJump({
        isJumpKey: JUMP_CODES.has(e.code),
        repeat: e.repeat,
        modified: e.altKey || e.ctrlKey || e.metaKey,
        spaceClaimed: spaceClaimed(),
        inVehicle: Boolean(driving.session || driving.passenger),
        targetIgnored:
          ignoresKeys(e.target, e.code) ||
          e.target instanceof HTMLButtonElement,
        seatedOrRiding: Boolean(player.seat || player.sitting || player.ride),
        afloat: afloat.on,
        alreadyJumping: jumping(performance.now()),
      });
      if (!allowed) return;
      if (!spendJumpStamina(getFoodState().needs)) return;
      e.preventDefault();
      // Standing Space jumps still cancel on walk; moving Space jumps play through
      const movingNow = walking.current || Boolean(player.walk.target);
      const stopOnMove = !movingNow;
      const clipId = jumpClipFor(movingNow, getStaminaSnapshot().mode);
      startJump(performance.now(), stopOnMove, clipId);
      gait.current.jumpStay = stopOnMove;
      gait.current.jumpClip = clipId;
      gait.current.jump = (gait.current.jump ?? 0) + 1;
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [player, editing]);
  // leaving the room mid-dive must not leave the next one underwater
  useEffect(() => () => submergedView.set({ on: false }), []);
  useFrame((state, rawDt) => {
    const dt = rawDt * TIME_SCALE;
    tickReactionClock(dt);
    if (editing) return;
    playerSpot.x = player.pos.x;
    playerSpot.z = player.pos.z;
    // in the city she's in the car (hers or a friend's), out of sight; at
    // the Speedway the bumper car carries her on an open seat
    const inCar =
      driving.session?.kind === "city" || driving.passenger !== null;
    const hidden = inCar || player.seat?.inside === true;
    if (g.current) g.current.visible = !hidden;
    if (hidden && tag.current && tagAt.current.shown) {
      tagAt.current.shown = false;
      tag.current.style.visibility = "hidden";
      tag.current.dataset.shown = "false";
    }
    // a driven car takes the keys; a passenger goes where the car goes
    if (
      (driving.session &&
        (driving.session.kind !== "bumpers" || !player.seat?.sit)) ||
      driving.passenger
    ) {
      return;
    }
    const local = moveAction(held.current, stick);
    const intent = local && worldDirection(local, state.camera);
    // seated on a chair: a key press or a new walk target stands her up. The
    // stand-up clip plays as her root eases back to the spot she sat from, and
    // she walks off after; a chair with no move to run back just lets her go
    if (player.sitting && (intent || player.walk.target)) {
      player.sitting = false;
      if (player.seatMove)
        riseFrom(
          player.seatMove.move,
          pickTransition("sit", "stand", 0)?.seconds ?? RISE_FALLBACK,
        );
      else player.seat = null;
    }
    // sitting down or standing up: draw her where the move has got to
    const sm = player.seatMove;
    if (sm && player.seat === sm.seat) {
      const going = stepSeatMove(sm.move, dt);
      const root = seatPose(sm.move, rootPose);
      sm.seat.position.set(root.x, root.y, root.z);
      sm.seat.yaw = root.yaw;
      if (!going && sm.move.dir === -1) {
        player.seat = null;
        player.seatMove = null;
      }
    } else if (sm) player.seatMove = null;
    const rideMood =
      ride(player, area, dt, calm) ??
      (player.sitting
        ? player.seat?.lie
          ? "lay"
          : "sit"
        : player.seat?.sit
          ? "sit"
          : null);
    if (rideMood !== shownRide.current) {
      shownRide.current = rideMood;
      setRiding(rideMood);
    }
    const coldNow = Date.now();
    const stage = coldStage(coldDesk.cold, coldNow);
    const coughNow: "mild" | "severe" | null = coldDesk.cold.passedOut
      ? "severe"
      : coldDesk.cold.resting && (stage === "mild" || stage === "severe")
        ? stage
        : null;
    if (coughNow !== shownCough.current) {
      shownCough.current = coughNow;
      setCoughing(coughNow);
    }
    // a reaction (a flinch from a tag, a trip) plays its clip on her doll and
    // holds her where she stands until it is over
    const reacting = reactingNow();
    if (reacting !== reactShown.current) {
      reactShown.current = reacting;
      // read by tests: the reaction she is playing
      if (reacting) state.gl.domElement.dataset.reaction = reacting;
      else delete state.gl.domElement.dataset.reaction;
      if (reacting)
        gait.current.react = {
          id: reactionClip(reacting),
          n: (gait.current.react?.n ?? 0) + 1,
        };
    }
    let moving = false;
    let quick = 1;
    let wet: WaterState = "dry";
    const needs = getFoodState().needs;
    let runMode: RunMode = "walk";
    if (rideMood) {
      // the slide drew the pose; the walker waits for the splash to end
      player.acc = 0;
      player.walk.target = null;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (player.seat) {
      // seated: the pose is the seat's, and the walker holds still while resting
      player.acc = 0;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (reacting || coldDesk.cold.resting || coldDesk.cold.passedOut) {
      // knocked, tripped, sneezing, or resting sick: she stays put
      player.acc = 0;
      player.walk.target = null;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (lift > 0) {
      // on someone's back: they do the walking (OnlinePeers keeps her there)
      player.acc = 0;
      player.walk.target = null;
      tickStaminaFrame("walk", false, needs, dt);
    } else {
      // cocaine quickens her, legs and all (1 when sober); an empty stomach
      // or a dry mouth trims it a little (1 when fed)
      quick = paceBoost(getMeters()) * needPace(needs);
      const wantMode = resolveRunMode(
        held.current,
        shiftSprint.current.armed,
        Boolean(carried),
      );
      const target = player.walk.target;
      runMode = tickStaminaFrame(
        wantMode,
        Boolean(intent || target),
        needs,
        dt,
      );
      // short trips stroll in her walk style; long ones ramp up to the jog; Shift runs, double-Shift + W/Up sprints
      stepPace(
        pace.current,
        {
          clipSpeed,
          remaining: target
            ? Math.hypot(
                target[0] - player.walk.pos[0],
                target[1] - player.walk.pos[1],
              )
            : null,
          held: !!intent,
          handsFull: !!carried,
          runMode,
        },
        dt,
      );
      // read by tests and the walk screenshots
      const shown = pace.current.pace.toFixed(1);
      if (state.gl.domElement.dataset.pace !== shown)
        state.gl.domElement.dataset.pace = shown;
      // simulate in fixed steps, however fast frames arrive
      player.acc = Math.min(player.acc + dt, MAX_CATCH_UP);
      while (player.acc >= SIM_STEP) {
        player.acc -= SIM_STEP;
        player.before.pos = player.walk.pos;
        player.before.yaw = player.walk.yaw;
        const stepArea =
          driving.approaching && area.portals.length > 0
            ? withoutPortals(area)
            : area;
        const step = stepWalker(
          player.walk,
          stepArea,
          intent,
          SIM_STEP,
          (skates.get().on
            ? SKATE_SPEED
            : groundSpeed(pace.current.pace, quick, !!carried) / WALK_SPEED) *
            paceIn(stateIn(water, player.walk.pos)) *
            (isInjured(injuryDesk.injury, Date.now()) ? 0.65 : 1) *
            coldPaceMultiplier(coldDesk.cold, Date.now()),
        );
        moving = moving || step.moved;
        if (step.portal) {
          // the walker is leaving; drop the rest of this frame's time
          player.acc = 0;
          onPortal(step.portal);
          break;
        }
      }
      // draw between the last two steps, so motion stays smooth at any frame rate
      const a = player.acc / SIM_STEP;
      const [bx, bz] = player.before.pos;
      const [x, z] = player.walk.pos;
      // in the sea she wades, or floats at the surface, or hangs in the deep
      wet = stateIn(water, player.walk.pos);
      // diving puts the sound under water; the store only notifies on a change
      const under = !!water?.dive;
      if (submergedView.get().on !== under) submergedView.set({ on: under });
      const rise = seaLevel(water, wet, player.walk.pos, moving || !!intent);
      swimY.current = calm
        ? rise
        : THREE.MathUtils.damp(swimY.current, rise, 5, dt);
      player.pos.set(bx + (x - bx) * a, swimY.current, bz + (z - bz) * a);
      afloat.on = wet === "swim";
      player.yaw =
        player.before.yaw + turnBetween(player.before.yaw, player.walk.yaw) * a;
    }

    const staminaNow = getStaminaSnapshot();
    const shownStamina = staminaNow.level.toFixed(2);
    if (state.gl.domElement.dataset.stamina !== shownStamina)
      state.gl.domElement.dataset.stamina = shownStamina;
    const shownEnergy = staminaNow.energy.toFixed(2);
    if (state.gl.domElement.dataset.energy !== shownEnergy)
      state.gl.domElement.dataset.energy = shownEnergy;
    const shownSprinting = runMode === "sprint" ? "true" : "false";
    if (state.gl.domElement.dataset.sprinting !== shownSprinting)
      state.gl.domElement.dataset.sprinting = shownSprinting;
    if (state.gl.domElement.dataset.runMode !== runMode)
      state.gl.domElement.dataset.runMode = runMode;

    // footsteps: one every stride's half, softer on sand and grass
    if (moving) {
      stepDist.current += Math.hypot(
        player.pos.x - lastPos.current.x,
        player.pos.z - lastPos.current.z,
      );
      // on skates: a long glide per push, and the wheels' hiss
      const skating = skates.get().on;
      if (stepDist.current > (skating ? GLIDE_METRES : STEP_METRES)) {
        stepDist.current = 0;
        if (skating) playGlide();
        else {
          const underfoot: Surface =
            wet === "wade"
              ? "puddle"
              : room && room !== "city"
                ? roomSurface(room)
                : groundAt(player.pos.x, player.pos.z);
          stepOn(underfoot);
        }
      }
    }
    lastPos.current.copy(player.pos);
    coldDesk.moving = moving;
    coldDesk.yaw = player.yaw;
    coldDesk.onBedOrCouch = riding === "lay" || player.seat !== null;

    // only the start of a walk matters, so the state is set once, not per frame
    if (moving !== walking.current) {
      walking.current = moving;
      if (moving) onMove();
    }
    gait.current.speed = THREE.MathUtils.damp(
      gait.current.speed,
      // ground speed, m/s (the doll paces its legs to it); on skates the
      // legs swing slow and long: pushes, not steps
      moving || player.seat?.stride
        ? skates.get().on
          ? WALK_SPEED * 0.3
          : groundSpeed(pace.current.pace, quick, !!carried) *
            (isInjured(injuryDesk.injury, Date.now()) ? 0.65 : 1) *
            coldPaceMultiplier(coldDesk.cold, Date.now())
        : 0,
      18,
      dt,
    );
    // read by tests: how many times she has jumped
    const jumped = String(gait.current.jump ?? 0);
    if (state.gl.domElement.dataset.jumps !== jumped)
      state.gl.domElement.dataset.jumps = jumped;
    // walking off ends a standing Space jump for the others too
    if (moving) endJump(true);
    // facing and the hurry, for her set-off and turn clips (locomotion.ts)
    gait.current.yaw = player.seat?.yaw ?? player.yaw;
    gait.current.hurry = pace.current.hurry;
    // a seated or sliding doll is drawn on the seat or the slide, feet and all
    const drawnPos = player.seat?.position ?? player.pos;
    if (g.current) {
      const yaw = player.seat?.yaw ?? player.yaw;
      const flip = player.seat?.flip ?? 0;
      g.current.position.copy(drawnPos);
      g.current.position.y += lift;
      // turn, then tumble about her own side axis, pivoting at the hips
      const limp = limpAngle(
        injuryDesk.injury,
        Date.now(),
        moving && !player.seat,
        calm,
        state.clock.elapsedTime,
      );
      const sway = calm
        ? 0
        : coldSway(
            coldDesk.cold,
            Date.now(),
            moving && !player.seat,
            state.clock.elapsedTime,
          );
      g.current.rotation.set(flip, yaw, limp + sway, "YXZ");
      if (flip !== 0) {
        const hip = player.seat?.sit ? SEAT : HIP;
        g.current.position.y += hip * (1 - Math.cos(flip));
        g.current.position.x -= hip * Math.sin(flip) * Math.sin(yaw);
        g.current.position.z -= hip * Math.sin(flip) * Math.cos(yaw);
      }
    }
    const el = tag.current;
    if (el) {
      // above the doll's feet, which sit on the seat while riding
      head.copy(drawnPos);
      head.y += 1.95;
      head.project(state.camera);
      const px = ((head.x + 1) / 2) * state.size.width;
      const py = ((1 - head.y) / 2) * state.size.height;
      const shown = head.z < 1 && player.seat?.inside !== true;
      // touch the DOM only when the tag moves, so a still frame costs no style work
      const last = tagAt.current;
      if (
        el !== last.el ||
        shown !== last.shown ||
        Math.abs(px - last.x) > 0.25 ||
        Math.abs(py - last.y) > 0.25
      ) {
        last.el = el;
        last.shown = shown;
        last.x = px;
        last.y = py;
        el.style.visibility = shown ? "visible" : "hidden";
        el.dataset.shown = shown ? "true" : "false";
        el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
      }
    }
    if (marker.current) {
      const t = player.walk.target;
      marker.current.visible = t !== null;
      if (t) marker.current.position.set(t[0], 0.02, t[1]);
      const s = 1 + Math.sin(state.clock.elapsedTime * 6) * 0.12;
      marker.current.scale.set(s, s, s);
    }
  });

  return (
    <>
      {/* named so the city can light her inside a walk-in venue */}
      <group ref={g} name="player-doll">
        <Doll
          own
          look={worn}
          swim={swim}
          body={body}
          mood={coughing ? "sit" : riding === "lay" ? "sit" : (riding ?? mood)}
          dance={dance}
          couple={paired && mirrored(paired.e) ? paired.role : undefined}
          partnerFace={partnerFace}
          hold={
            coughing
              ? coughing === "severe"
                ? "lay-cough-severe"
                : "lay-cough-mild"
              : riding === "lay"
                ? LAY_HOLD
                : (riding ?? mood) === "sit"
                  ? seatedHold({
                      mood,
                      dance,
                      picked: holds.sit,
                      seatHold: player.seat?.hold,
                    })
                  : (riding ?? mood) === "pose"
                    ? holds.pose
                    : "built"
          }
          buzzed
          joins={!player.ride}
          walk={gait}
        />
        <Skates />
      </group>
      <mesh ref={marker} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.16, 0.2, 40]} />
        <meshBasicMaterial
          color={hdr("#ff4fb3", 4)}
          toneMapped={false}
          transparent
          opacity={0.9}
        />
      </mesh>
    </>
  );
}

/** Roller skates under her feet while they're on: a pink boot plate on
 * four glowing wheels each. */
function Skates() {
  const { on } = skates.use();
  if (!on) return null;
  return (
    <group>
      {[-0.1, 0.1].map((x) => (
        <group key={x} position={[x, 0, 0.02]}>
          <mesh position-y={0.07}>
            <boxGeometry args={[0.1, 0.05, 0.26]} />
            <meshStandardMaterial color="#ff4fb3" roughness={0.4} />
          </mesh>
          {[-0.08, 0.08].flatMap((z) =>
            [-0.04, 0.04].map((wx) => (
              <mesh
                key={`${z}${wx}`}
                position={[wx, 0.03, z]}
                rotation-z={Math.PI / 2}
              >
                <cylinderGeometry args={[0.03, 0.03, 0.025, 10]} />
                <meshBasicMaterial
                  color={hdr("#4fe3ff", 2)}
                  toneMapped={false}
                />
              </mesh>
            )),
          )}
        </group>
      ))}
    </group>
  );
}
