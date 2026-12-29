// Moves the player's doll: taps and keys feed a fixed-step walker (see
// `src/game/walker.ts`) and the drawn pose is interpolated between steps.
// Also owns sitting and standing, slide rides, jumps, stamina, footsteps and
// the published readouts (playerSpot, data-* attributes on the canvas) that
// other systems read. Mounted once per room by World.tsx; `createPlayer`,
// `walkTo`, `placePlayer` and `sitInSeat` are the entry points other code uses.
import {
  coldPaceMultiplier,
  coldStage,
  coldSway,
} from "../../game/health/cold.ts";
import { isInjured, limpAngle } from "../../game/social/injury.ts";
import { coldDesk } from "./cold.ts";
import { getDevWalkSpeed } from "./dev/store.ts";
import { injuryDesk } from "./injury.ts";
import { useFrame } from "@react-three/fiber";
import { fightPosition, fighting } from "../fight/state.ts";
import { playerSpot } from "./playerSpot.ts";
import { liftOf, mirrored, roleMove } from "../../game/dance/together.ts";
import { faceHeight } from "../../game/dance/reach.ts";
import { onlineSession } from "../net/session.ts";
import { pairUp } from "../net/together.ts";
import { gameClip } from "../rooms/shared/game3d/gameClip.ts";
import { carrying } from "../rooms/home/homeUses.ts";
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
import { DEFAULT_BODY, type BodyShape } from "../../game/avatar/body.ts";
import {
  stillClipsOf,
  type DanceMoveId,
  type Holds,
} from "../../game/dance/moves.ts";

// the clip id held while lying on a bed (the first "lay" still pose)
const LAY_HOLD = stillClipsOf("lay")[0]?.id ?? "built";
import {
  modelSuffix,
  shoesOf,
  type Look,
  type Mood,
  type SwimLook,
} from "../../game/avatar/look.ts";
import {
  JUMP_CODES,
  moveAction,
  MOVE_CODES,
  SPRINT_CODES,
} from "../../game/core/input.ts";
import type { Portal, Spawn } from "../../game/rooms.ts";
import {
  pathLength,
  POOL,
  samplePath,
  type Slide,
} from "../../game/venues/water/waterPark.ts";
import {
  createWalker,
  markSeatExit,
  SIM_STEP,
  setTarget,
  stepWalker,
  turnBetween,
  type Step3DOptions,
  type Walker,
} from "../../game/walker.ts";
import { collectNpcBodies, syncNpcPlayerPosition } from "./npcSolids.ts";
import {
  blocksNpcStep,
  npcOccupies,
  type NpcBody,
} from "../../game/core/npcBodies.ts";
import type { SolidVolume } from "../../game/core/solids.ts";

/** Tallest ledge (meters) a walker steps onto without a jump. */
const KNEE_STEP_HEIGHT = 0.5;
import type { Seat } from "../../game/seats.ts";
import type { HomeSave } from "../../game/home/home.ts";
import { WALK_SPEED, type Vec2 } from "../../game/core/walk.ts";
import {
  riseFrom,
  seatPose,
  startSit,
  stepSeatMove,
  type RootPose,
  type SeatMove,
} from "../../game/seatMove.ts";
import { pickTransition } from "../../game/dance/transitions.ts";
import { reactionClip, type ReactionId } from "../../game/social/reactions.ts";
import {
  outsideFightReaction,
  reactingNow,
  tickReactionClock,
} from "./reaction.ts";
import { seatedHold } from "../../game/dance/seatActions.ts";
import { setData } from "./dataset.ts";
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
} from "../../game/dance/stamina.ts";
import { TIME_SCALE } from "../timeScale.ts";
import { naturalPace } from "../../game/dance/clips.ts";
import { createPace, groundSpeed, stepPace } from "../../game/dance/pace.ts";
import { gaitOf } from "../../game/avatar/gaits.ts";
import {
  paceIn,
  waterState,
  type WaterState,
} from "../../game/venues/water/openWater.ts";
import { afloat } from "../avatar/human/afloat.ts";
import type { Water } from "./water.ts";
import { useReducedMotion } from "../motion.ts";
import type { WalkState } from "../avatar/Doll.tsx";
import { hdr } from "../rooms/shared/materials.ts";
import { driving } from "./driving.ts";
import { ignoresKeys } from "./keyTargets.ts";
import { playGlide, type Surface } from "../../audio/worldSounds.ts";
import { SKATE_SPEED, skates } from "./skates.ts";
import { CITY_AREA } from "../../game/city/layout.ts";
import { groundAt, surfaceHeightAt } from "../../game/city/buildings/ground.ts";
import {
  collectCityDynamicSolids,
  getApartmentSeatById,
  getApartmentStatics,
  getApartmentStep3D,
  getCityGroundHeightAt,
  getCityParkedSolids,
  getCitySeatById,
  getCityStatics,
  getCityStep3D,
} from "../city/cityStaticStore.ts";
import { roomSurface } from "../../game/core/surface.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { playCachedSound } from "../../audio/soundFiles.ts";
import { footstepContact, footstepId } from "../../audio/footstepIds.ts";
import {
  createShorelineTracker,
  playShorelineCue,
  shorelineSurface,
} from "../../audio/shorelineAudio.ts";
import { useVenue } from "../city/here.ts";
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

// Buffers reused every frame, refilled by the collectors, so the walk allocates nothing.
// The step options below point at them: statics and ground height are swapped
// in per frame by the active room (city or apartment).
const dynamicCitySolids: SolidVolume[] = [];
const npcBodies: NpcBody[] = [];
const NO_WORLD_SOLIDS: readonly SolidVolume[] = [];
const cityStepOptions: Step3DOptions = {
  statics: [],
  dynamics: dynamicCitySolids,
  people: npcBodies,
  groundHeightAt: () => 0,
  jumpPressed: false,
};
const apartmentStepOptions: Step3DOptions = {
  statics: [],
  dynamics: npcBodies,
  people: npcBodies,
  jumpPressed: false,
};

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
  before: { pos: Vec2; yaw: number; y: number };
  /** Frame time not yet simulated, in seconds. */
  acc: number;
  /** Incremented by `placePlayer` so PlayerController resets step damping and queued jumps. */
  placeSeq: number;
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
    /** Id of the chair/bench seat (game/seats.ts), used for markSeatExit. */
    seatId?: string | undefined;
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

/** A fresh player standing at `spawn`, not seated or riding. */
export function createPlayer(spawn: Spawn): Player {
  const walk = createWalker(spawn);
  const [x, z] = walk.pos;
  return {
    pos: new THREE.Vector3(x, walk.y, z),
    yaw: walk.yaw,
    walk,
    before: { pos: walk.pos, yaw: walk.yaw, y: walk.y },
    acc: 0,
    placeSeq: 0,
    seat: null,
    sitting: false,
    seatMove: null,
    ride: null,
  };
}

/** Puts the player on a point at once, without walking there. */
export function placePlayer(player: Player, x: number, z: number) {
  player.walk.pos = [x, z];
  player.walk.y = 0;
  player.walk.vy = 0;
  player.walk.grounded = true;
  player.walk.supportId = null;
  player.walk.climb = null;
  player.before.pos = player.walk.pos;
  player.before.yaw = player.walk.yaw;
  player.before.y = 0;
  player.pos.set(x, 0, z);
  player.acc = 0;
  player.placeSeq++;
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

// seconds a chair's stand-up takes when the clip pack isn't known
const RISE_FALLBACK = 1;
// a sit-down's length when its clip isn't known
const SIT_FALLBACK_SECONDS = 1;
// the sit pose puts the underside of the thighs this far (meters) above the feet
const THIGH_HEIGHT = 0.48;
// scratch for the seat transition math (no allocation per frame)
const rootPose: RootPose = { x: 0, y: 0, z: 0, yaw: 0 };
const seatFrom: [number, number] = [0, 0];
const seatTo: [number, number] = [0, 0];

/** Shared sit-down transition used by click/nearest seating and front-side auto-sit. */
export function sitInSeat(
  player: Player,
  seat: Seat,
  gl: { domElement: { dataset: DOMStringMap } },
  baseY = 0,
): void {
  player.walk.target = null;
  if (
    npcOccupies(npcBodies, seat.at, baseY) ||
    blocksNpcStep(npcBodies, player.walk.pos, seat.at, baseY)
  )
    return;
  const down = pickTransition("stand", "sit", 0);
  const move = startSit({
    // where she actually stopped, within a step of the approach point
    approach: [player.walk.pos[0], player.walk.pos[1]],
    at: seat.at,
    fromY: baseY,
    // lying, she rests on the mattress; sitting, on her thighs
    rootY: baseY + seat.height - (seat.lie ? 0 : THIGH_HEIGHT),
    yaw: seat.yaw,
    fromYaw: player.walk.yaw,
    reach: seat.lie ? 0 : (down?.reach ?? 0),
    seconds: down?.seconds ?? SIT_FALLBACK_SECONDS,
  });
  const start = seatPose(move, rootPose);
  player.seat = {
    position: new THREE.Vector3(start.x, start.y, start.z),
    yaw: start.yaw,
    lie: seat.lie,
    hold: seat.hold,
    seatId: seat.id,
  };
  player.seatMove = { move, seat: player.seat };
  player.sitting = true;
  // read by tests
  gl.domElement.dataset.seated = seat.id;
}

/** Speed down a water-park slide, meters per second along its path. */
const SLIDE_SPEED = 6.5;
/** How long she treads water in the pool before climbing out, seconds. */
const SWIM_SECONDS = 1.6;
/** Hips above the feet while sliding, meters (the path is the rider's hips). */
const SEAT = 0.42;

/** Cache of each area's portal-free twin (built once per area). */
const NO_PORTALS = new WeakMap<WalkArea, WalkArea>();
/** The area with its portals removed, so a walk target cannot trigger a door. */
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

/** Meters between footsteps on foot. */
const STEP_METRES = 0.72;
/** Meters between glide sounds on skates. */
const GLIDE_METRES = 2.2;
/** Where a flip pivots: about her hips. */
const HIP = 0.95;

/** How the sea holds her at a point: dry, wading or afloat (always, diving). */
function stateIn(water: Water | null, at: Vec2): WaterState {
  if (!water) return "dry";
  return water.dive ? "swim" : waterState(water.depthAt(at[0], at[1]));
}

/** Feet height (meters) relative to the surface level while swimming and moving. */
const FLOAT_Y = -0.5;
/** Feet height (meters) while treading water in place. */
const TREAD_Y = -1.15;
/**
 * Meters of the doll's feet above the room's surface level (the sand, the
 * seabed). Wading stands on the seabed under the surface; swimming lowers
 * her until the stroke's body floats half under; treading drops her to the
 * shoulders. Diving lifts her off the bottom.
 */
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

/**
 * Tracks which movement keys are held (by KeyboardEvent.code), ignoring keys
 * meant for dialogs or fields, and Shift-sprint state. Clears on blur so a key
 * released in another window cannot stay stuck.
 */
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

// scratch for worldDirection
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

/**
 * Drives the local player each frame: reads keys, joystick and tap targets,
 * steps the walker at a fixed rate, picks the doll's clip and pace, handles
 * seats, slides, jumps, water, portals and reactions, and renders her doll.
 * Writes `player.pos` and the shared readouts (playerSpot, coldDesk, stamina).
 */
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
  home,
}: {
  /** The dressing room is open: no jumping or walking input. */
  editing?: boolean;
  player: Player;
  area: WalkArea;
  /** Lets the controller know about 3D areas (city, apartment). */
  room?: RoomId;
  /** The apartment's layout, which its 3D walking collides with. */
  home?: HomeSave;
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
  /** Fires when she walks through a door. */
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
  const { active: inFight, sparring } = fighting.use();
  const g = useRef<THREE.Group>(null);
  const gait = useRef<WalkState>({ speed: 0 });
  // carrying apartment furniture: both hands full, so the carry walk
  const { key: carried } = carrying.use();
  const venue = useVenue(room ?? "city");
  const worn = useMemo(
    () => (carried ? { ...look, gait: "carrying" } : look),
    [look, carried],
  );
  const clipSpeed = naturalPace(
    gaitOf(worn.gait).clip,
    modelSuffix(look) === "-m",
  );
  // her walking speed, m/s: a stroll at her style's pace, a hurry on long trips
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
  const alternateStep = useRef(false);
  const shorelineRef = useRef(createShorelineTracker());
  const swimY = useRef(0);
  const stepOffsetRef = useRef(0);
  const jumpPressed = useRef(false);
  const seenPlaceSeq = useRef(player.placeSeq);
  const liftRef = useRef(lift);
  const waterRef = useRef(water);
  const lastPos = useRef(new THREE.Vector3().copy(player.pos));

  const inCity = area === CITY_AREA;
  const inApartment = room === "apartment" && !inCity && home !== undefined;
  const uses3D = inCity || inApartment;

  useEffect(() => {
    liftRef.current = lift;
    waterRef.current = water;
  }, [lift, water]);

  // Jump in any room when no minigame claims Space; KeyQ/Slash also jump/climb in 3D areas (city, apartment).
  useEffect(() => {
    if (editing) return;
    const key = (e: KeyboardEvent) => {
      const isJumpKey = uses3D ? JUMP_CODES.has(e.code) : e.code === "Space";
      const isSpace = e.code === "Space";
      const allowed = canTriggerJump({
        isJumpKey,
        repeat: e.repeat,
        modified: e.altKey || e.ctrlKey || e.metaKey,
        spaceClaimed: fighting.get().active || (isSpace && spaceClaimed()),
        inVehicle: Boolean(driving.session || driving.passenger),
        targetIgnored:
          ignoresKeys(e.target, e.code) ||
          (isSpace && e.target instanceof HTMLButtonElement),
        seatedOrRiding: Boolean(player.seat || player.sitting || player.ride),
        afloat: afloat.on,
        alreadyJumping:
          uses3D && player.walk.grounded && !player.walk.climb
            ? jumpPressed.current
            : jumping(performance.now()),
      });
      if (!allowed) return;
      if (uses3D) {
        if (reactingNow() || player.walk.leaving || liftRef.current > 0) return;
        if (stateIn(waterRef.current, player.walk.pos) !== "dry") return;
        if (!player.walk.grounded || player.walk.climb) return;
        if (!spendJumpStamina(getFoodState().needs)) return;
        e.preventDefault();
        jumpPressed.current = true;
        return;
      }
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
    return () => {
      window.removeEventListener("keydown", key);
      jumpPressed.current = false;
    };
  }, [uses3D, player, editing]);
  // leaving the room mid-dive must not leave the next one underwater, and
  // shoreline transition state resets cleanly on unmount
  useEffect(() => {
    const tracker = shorelineRef.current;
    return () => {
      submergedView.set({ on: false });
      tracker.reset();
    };
  }, []);
  // The per-frame update. Order matters: collect NPC bodies, resolve seats,
  // slides and reactions, then step the fixed-rate walker and publish the pose.
  useFrame((state, rawDt) => {
    // frame time, slowed by `?timescale` (1 normally)
    const dt = rawDt * TIME_SCALE;
    tickReactionClock(dt);
    // whether a fight may start from here: standing, free and not in a game
    fightPosition.eligible =
      !outsideFightReaction() &&
      (!reactingNow() || fighting.get().active) &&
      (!uses3D || (player.walk.grounded && !player.walk.climb)) &&
      !coldDesk.cold.resting &&
      !coldDesk.cold.passedOut &&
      !editing &&
      !player.seat &&
      !player.ride &&
      !driving.session &&
      !driving.passenger &&
      !spaceClaimed();
    if (editing) return;
    playerSpot.x = player.pos.x;
    playerSpot.y = player.pos.y;
    playerSpot.z = player.pos.z;
    // in the city she's in the car (hers or a friend's), out of sight; at
    // the Speedway the bumper car carries her on an open seat
    const inCar =
      driving.session?.kind === "city" || driving.passenger !== null;
    const hidden = inCar || player.seat?.inside === true;
    collectNpcBodies(
      npcBodies,
      area,
      inCity
        ? getCityStatics()
        : inApartment
          ? getApartmentStatics()
          : NO_WORLD_SOLIDS,
      hidden ? null : (player.seat?.position ?? player.pos),
      dt,
      inCity ? getCityParkedSolids() : NO_WORLD_SOLIDS,
    );
    setData(state.gl.domElement.dataset, "npcBodies", String(npcBodies.length));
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
      jumpPressed.current = false;
      stepOffsetRef.current = 0;
      return;
    }
    const local = moveAction(held.current, stick);
    const intent = local && worldDirection(local, state.camera);
    // seated on a chair: a key press or a new walk target stands her up. The
    // stand-up clip plays as her root eases back to the spot she sat from, and
    // she walks off after; a chair with no move to run back just lets her go
    if (player.sitting && (intent || player.walk.target)) {
      const exitingSeatId = player.seat?.seatId;
      if (exitingSeatId) markSeatExit(player.walk, exitingSeatId);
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
      const progress = sm.move.p;
      const going = stepSeatMove(sm.move, dt);
      const root = seatPose(sm.move, rootPose);
      const pos = sm.seat.position;
      seatFrom[0] = pos.x;
      seatFrom[1] = pos.z;
      seatTo[0] = root.x;
      seatTo[1] = root.z;
      const blocked = blocksNpcStep(npcBodies, seatFrom, seatTo, root.y);
      if (blocked) sm.move.p = progress;
      else {
        pos.set(root.x, root.y, root.z);
        sm.seat.yaw = root.yaw;
      }
      if (!blocked && !going && sm.move.dir === -1) {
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
    if (fighting.get().active && reacting) {
      player.yaw = Math.atan2(
        fightPosition.x - player.pos.x,
        fightPosition.z - player.pos.z,
      );
      player.walk.yaw = player.yaw;
      player.before.yaw = player.yaw;
    }
    let moving = false;
    let justJumped = false;
    let quick = 1;
    let wet: WaterState = stateIn(water, player.walk.pos);
    // Clear step damping and queued jumps after any external placePlayer call,
    // and snap directly to the destination ground height in 3D scenes.
    if (player.placeSeq !== seenPlaceSeq.current) {
      seenPlaceSeq.current = player.placeSeq;
      stepDist.current = 0;
      shorelineRef.current.reset();
      lastPos.current.copy(player.pos);
      stepOffsetRef.current = 0;
      jumpPressed.current = false;
      if (uses3D) {
        const groundY = inCity
          ? getCityGroundHeightAt()(player.walk.pos[0], player.walk.pos[1])
          : 0;
        player.walk.y = groundY;
        player.before.y = groundY;
        player.pos.y = groundY;
      }
    }
    const needs = getFoodState().needs;
    let runMode: RunMode = "walk";
    if (rideMood) {
      // the slide drew the pose; the walker waits for the splash to end
      player.acc = 0;
      player.walk.target = null;
      jumpPressed.current = false;
      stepOffsetRef.current = 0;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (player.seat) {
      // seated: the pose is the seat's, and the walker holds still while resting
      player.acc = 0;
      jumpPressed.current = false;
      stepOffsetRef.current = 0;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (reacting || coldDesk.cold.resting || coldDesk.cold.passedOut) {
      // knocked, tripped, sneezing, or resting sick: she stays put
      player.acc = 0;
      player.walk.target = null;
      jumpPressed.current = false;
      stepOffsetRef.current = 0;
      tickStaminaFrame("walk", false, needs, dt);
    } else if (lift > 0) {
      // on someone's back: they do the walking (OnlinePeers keeps her there)
      player.acc = 0;
      player.walk.target = null;
      jumpPressed.current = false;
      stepOffsetRef.current = 0;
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
      if (inCity) {
        cityStepOptions.statics = getCityStatics();
        cityStepOptions.groundHeightAt = getCityGroundHeightAt();
        collectCityDynamicSolids(dynamicCitySolids);
        for (const body of npcBodies) dynamicCitySolids.push(body);
      } else if (inApartment) {
        apartmentStepOptions.statics = getApartmentStatics();
      }
      // simulate in fixed steps, however fast frames arrive
      player.acc = Math.min(player.acc + dt, MAX_CATCH_UP);
      while (player.acc >= SIM_STEP) {
        player.acc -= SIM_STEP;
        player.before.pos = player.walk.pos;
        player.before.yaw = player.walk.yaw;
        player.before.y = player.walk.y;
        const stepArea =
          driving.approaching && area.portals.length > 0
            ? withoutPortals(area)
            : area;
        // multiple of the base walk speed: skates or the pace ramp, then water,
        // injury (65%), cold and the dev slider
        const speedScale =
          (skates.get().on
            ? SKATE_SPEED
            : groundSpeed(pace.current.pace, quick, !!carried) / WALK_SPEED) *
          paceIn(stateIn(water, player.walk.pos)) *
          (isInjured(injuryDesk.injury, Date.now()) ? 0.65 : 1) *
          coldPaceMultiplier(coldDesk.cold, Date.now()) *
          getDevWalkSpeed();
        let movedStep: boolean;
        let portal: Portal | null;
        const step3D = inCity
          ? getCityStep3D()
          : inApartment
            ? getApartmentStep3D()
            : null;
        const stepOptions = inCity
          ? cityStepOptions
          : inApartment
            ? apartmentStepOptions
            : null;
        if (step3D && stepOptions) {
          const prevY = player.walk.y;
          const wasGrounded = player.walk.grounded;
          const wasClimbing = player.walk.climb !== null;
          stepOptions.jumpPressed =
            jumpPressed.current && stateIn(water, player.walk.pos) === "dry";
          jumpPressed.current = false;
          const step3d = step3D(
            player.walk,
            stepArea,
            intent,
            SIM_STEP,
            speedScale,
            stepOptions,
          );
          movedStep = step3d.moved;
          portal = step3d.portal;
          if (step3d.autoSit && !player.sitting && !player.seat) {
            const targetSeat = (
              inCity ? getCitySeatById() : getApartmentSeatById()
            ).get(step3d.autoSit);
            if (targetSeat) {
              player.acc = 0;
              sitInSeat(
                player,
                targetSeat,
                state.gl,
                inCity
                  ? getCityGroundHeightAt()(targetSeat.at[0], targetSeat.at[1])
                  : 0,
              );
              break;
            }
          }
          if (step3d.jumped || step3d.climbed) {
            const movingNow = walking.current || Boolean(player.walk.target);
            const stopOnMove = !movingNow;
            const clipId = jumpClipFor(movingNow, runMode);
            justJumped = true;
            startJump(performance.now(), stopOnMove, clipId);
            gait.current.jumpStay = stopOnMove;
            gait.current.jumpClip = clipId;
            gait.current.jump = (gait.current.jump ?? 0) + 1;
          }
          if (step3d.landed || (wasClimbing && !player.walk.climb)) endJump();
          if (
            wasGrounded &&
            player.walk.grounded &&
            !wasClimbing &&
            !player.walk.climb
          ) {
            const dy = player.walk.y - prevY;
            if (dy !== 0 && Math.abs(dy) <= KNEE_STEP_HEIGHT) {
              // Anchor interpolation to the new support height and damp only
              // the step-up/down offset so curbs glide with no dip.
              stepOffsetRef.current -= dy;
              player.before.y = player.walk.y;
            }
          }
        } else {
          const step = stepWalker(
            player.walk,
            stepArea,
            intent,
            SIM_STEP,
            speedScale,
            npcBodies,
          );
          movedStep = step.moved;
          portal = step.portal;
        }
        moving = moving || movedStep;
        if (portal) {
          // the walker is leaving; drop the rest of this frame's time
          player.acc = 0;
          onPortal(portal);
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
      let visualY: number;
      if (wet !== "dry" || !uses3D) {
        stepOffsetRef.current = 0;
        visualY = swimY.current;
      } else {
        const interpolatedY =
          player.before.y + (player.walk.y - player.before.y) * a;
        stepOffsetRef.current = calm
          ? 0
          : THREE.MathUtils.damp(stepOffsetRef.current, 0, 18, dt);
        if (Math.abs(stepOffsetRef.current) < 1e-4) stepOffsetRef.current = 0;
        visualY = interpolatedY + stepOffsetRef.current;
      }
      player.pos.set(bx + (x - bx) * a, visualY, bz + (z - bz) * a);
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

    // shoreline entry/exit splashes and surface swim-stroke bubbles
    const moveDist = Math.hypot(
      player.pos.x - lastPos.current.x,
      player.pos.z - lastPos.current.z,
    );
    if (water) {
      const cue = shorelineRef.current.step(wet, moving, moveDist, water.dive);
      if (cue) playShorelineCue(cue);
    } else {
      shorelineRef.current.reset();
    }

    // footsteps: one per STEP_METRES walked; the recording follows the surface
    // underfoot (pavement, planks, sand, shallows...) and her shoes
    const footContact = footstepContact(
      wet,
      !uses3D || (player.walk.grounded && !justJumped && !player.walk.climb),
    );
    if (moving && footContact) {
      stepDist.current += moveDist;
      // on skates: a long glide per push, and the wheels' hiss
      const skating = skates.get().on;
      if (stepDist.current > (skating ? GLIDE_METRES : STEP_METRES)) {
        stepDist.current = 0;
        if (skating) {
          const alternate = alternateStep.current;
          alternateStep.current = !alternate;
          if (
            venue !== "skatepark" ||
            !playCachedSound("skate-wheels", 0.4, alternate ? 1.04 : 0.96)
          )
            playGlide();
        } else {
          const surfaceWater = water && !water.dive;
          const underfoot: Surface = surfaceWater
            ? (shorelineSurface(
                water.depthAt(player.pos.x, player.pos.z),
                wet,
              ) ?? "puddle")
            : wet === "wade"
              ? "puddle"
              : venue !== "city"
                ? roomSurface(venue)
                : groundAt(player.pos.x, player.pos.z);
          const shoe = shoesOf(worn);
          const alternate = alternateStep.current;
          const rate = alternate ? 1.04 : 0.96;
          alternateStep.current = !alternate;
          if (
            !playCachedSound(footstepId(underfoot, shoe, alternate), 0.65, rate)
          )
            playCachedSound(
              footstepId(underfoot, shoe, !alternate),
              0.65,
              rate,
            );
        }
      }
    }
    if (!footContact) stepDist.current = 0;
    lastPos.current.copy(player.pos);
    coldDesk.moving = moving;
    coldDesk.yaw = player.yaw;
    coldDesk.onBedOrCouch = riding === "lay" || player.seat !== null;

    // only the start of a walk matters (it ends a dance), so the state is set once, not per frame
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
            coldPaceMultiplier(coldDesk.cold, Date.now()) *
            getDevWalkSpeed()
        : 0,
      18,
      dt,
    );
    // read by tests: how many times she has jumped, and vertical/solid state
    const dom = state.gl.domElement.dataset;
    setData(dom, "jumps", String(gait.current.jump ?? 0));
    // CityScene reports the car position while driving. Other rooms report
    // the player's position here so their movement is observable in tests.
    if (room !== "city") {
      setData(dom, "playerX", player.pos.x.toFixed(2));
      setData(dom, "playerZ", player.pos.z.toFixed(2));
    }
    setData(dom, "playerY", player.pos.y.toFixed(2));
    setData(dom, "grounded", String(player.walk.grounded));
    setData(dom, "support", player.walk.supportId ?? "");
    setData(dom, "climbing", String(player.walk.climb !== null));
    // walking off ends a standing Space jump for the others too (except during a 3D jump/climb)
    if (
      moving &&
      (!uses3D || (player.walk.grounded && !justJumped && !player.walk.climb))
    )
      endJump(true);
    // facing and the hurry, for her set-off and turn clips (locomotion.ts)
    gait.current.yaw = player.seat?.yaw ?? player.yaw;
    gait.current.hurry = pace.current.hurry;
    // a seated or sliding doll is drawn on the seat or the slide, feet and all
    const drawnPos = player.seat?.position ?? player.pos;
    syncNpcPlayerPosition(drawnPos);
    const cityLift =
      room === "city" && !player.seat && !player.ride
        ? surfaceHeightAt(player.pos.x, player.pos.z)
        : 0;
    if (g.current) {
      const yaw = player.seat?.yaw ?? player.yaw;
      const flip = player.seat?.flip ?? 0;
      g.current.position.copy(drawnPos);
      g.current.position.y += lift + cityLift;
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
    // pin the DOM name tag and chat bubble above her head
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
    // the pulsing ring where a tap walk is headed
    if (marker.current) {
      const t = player.walk.target;
      marker.current.visible = t !== null;
      if (t) {
        const markerY = inCity
          ? getCityGroundHeightAt()(t[0], t[1]) + 0.02
          : 0.02;
        marker.current.position.set(t[0], markerY, t[1]);
      }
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
          mood={
            inFight
              ? "dance"
              : coughing || riding === "lay"
                ? "sit"
                : (riding ?? mood)
          }
          dance={inFight ? "fight-stance" : dance}
          boxing={sparring}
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
