// The Speedway room: race tracks and the bumper-car arena, driving the car
// with the fixed-step physics in `src/game/driving/` against bots or a friend.
// Session rules are `src/game/speedway/`; the scene pieces (track, pits,
// grandstand, bumper arena, cars) are in `./speedway/`. A click on a spot ring
// (or a panel) sets `driving.request`; this room turns the request into a
// session in `useFrame`, steps it at a fixed rate and places the car meshes by
// interpolating the last two ticks. Races on the oval, boardwalk, a pink-slip
// stake (`../pinkSlipController.ts`) or a friend, and bumper cars.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { Vector3, type Group } from "three";
import { TICK_HZ, advance } from "../../../game/driving/fixedStep.ts";
import type { CarState } from "../../../game/driving/car.ts";
import {
  BUMPER_CAR,
  carById,
  STOCK_CAR,
} from "../../../game/driving/roster.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { BotSkill } from "../../../game/speedway/bots.ts";
import {
  startBumpers,
  startRace,
  stepSession,
  hudOf,
  type BumperSession,
  type Session,
} from "../../../game/speedway/session.ts";
import {
  ARENA_ORIGIN,
  TRACK_ORIGINS,
  TROPHY_DISPLAY,
} from "../../../game/speedway/layout.ts";
import { startFriendRace } from "../../../game/speedway/friendRace.ts";
import { finishedFriendRace } from "../../net/raceFriend.ts";
import { SPEEDWAY_SPOTS } from "../../../game/speedway/spots.ts";
import {
  TRACKS,
  bankHeight,
  bankPitch,
  bankRoll,
  type Track,
} from "../../../game/speedway/track.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  driving,
  releaseControls,
  type DriveRequest,
} from "../../world/driving.ts";
import { useReducedMotion } from "../../motion.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { claimSeat, releaseSeat } from "../shared/game3d/seatClaim.ts";
import { award } from "../../ui/state/prizeDesk.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { RoomSky } from "../shared/RoomSky.tsx";
import { surface } from "../../city/worldTexture.ts";

// the infield's blacktop, all round the pits and the tracks (shared, never
// disposed)
const BLACKTOP = surface("asphalt_02", {
  scale: 0.25,
  color: "#b4aed6",
  roughness: 0.9,
});
import { PortalPads } from "../shared/PortalPads.tsx";
import { BumperArena } from "./speedway/BumperArena.tsx";
import { CarLineup } from "./speedway/CarLineup.tsx";
import { CarMesh } from "./speedway/CarMesh.tsx";
import { ChaseCamera } from "./speedway/ChaseCamera.tsx";
import { Flagstand } from "./speedway/Flagstand.tsx";
import { Grandstand } from "./speedway/Grandstand.tsx";
import { Infield } from "./speedway/Infield.tsx";
import { Locals } from "./speedway/Locals.tsx";
import { NEON } from "./speedway/neon.ts";
import { PitGarage } from "./speedway/PitGarage.tsx";
import { PitRoad } from "./speedway/PitRoad.tsx";
import { SponsorSignage } from "./speedway/SponsorSignage.tsx";
import { StockCarMesh } from "./speedway/StockCarMesh.tsx";
import { STOCK_LIVERIES } from "./speedway/stockCarArt.ts";
import { startTestDrive } from "../../../game/speedway/testDrive.ts";
import {
  clearTestDriveOnUnmount,
  prepareTestDriveLoaner,
  testDriveDesk,
} from "./speedway/testDriveDesk.ts";
import { resolveDriveRequest } from "./speedway/driveRequest.ts";
import { pinkSlipDesk } from "./speedway/pinkSlipDesk.ts";
import { RaceTrack } from "./speedway/Track.tsx";
import { Prop } from "../shared/Prop.tsx";
import { TrophyPlinth } from "../shared/TrophyPlinth.tsx";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";

/** The Turbine Trophy (Meshy, 34 cm) fitted at 2.6x on a podium plinth on the
 * apron, between the race spots and the grandstand. The model file is
 * `starlight-race-comet-cup`. */
function TrophyPodium() {
  return (
    <TrophyPlinth
      at={[TROPHY_DISPLAY.x, TROPHY_DISPLAY.z]}
      half={TROPHY_DISPLAY.half}
      body="#241d40"
      band={NEON_HEX.cyan}
      trim={NEON_HEX.pink}
      pool
    >
      <Prop
        model="starlight-race-comet-cup"
        dir={meshyDir("starlight-race-comet-cup")}
        width={0.9}
        depth={0.45}
        height={0.8}
      />
    </TrophyPlinth>
  );
}
/** Neon cyan and pink as hex strings, for the plinth trim. */
const NEON_HEX = { cyan: "#4fe3ff", pink: "#ff4fb3" } as const;

/** A race track with its world origin (meters, where track space's origin
 * sits in the room) and the bots' skill. */
type RaceSetup = { track: Track; origin: Vec2; skill: BotSkill };

// Each race track sits behind the grandstand, in its own place in the world;
// the request ids are the spot ids of `SPEEDWAY_SPOTS`.
const RACES: Record<"race-oval" | "race-boardwalk", RaceSetup> = {
  "race-oval": {
    track: TRACKS[0],
    origin: TRACK_ORIGINS["neon-oval"],
    skill: "easy",
  },
  "race-boardwalk": {
    track: TRACKS[1],
    origin: TRACK_ORIGINS["boardwalk-loop"],
    skill: "medium",
  },
};
/** Bots in a normal race; with the player that fills the six car meshes. */
const RACE_BOTS = 5;
/** The rental kart the player drives (undefined if the roster lacks it). */
const KART = carById("zip-kart");
/** Body colors for the six race cars and the six bumper cars. */
const CAR_COLORS = [
  "#ffffff",
  "#ff4fb3",
  "#4fe3ff",
  "#ffd84f",
  "#b06bff",
  "#7dff6b",
];

/** A session for a control's request, with the world origin it runs at, or
 * null when the request is not a Speedway one (city driving, the harbor race)
 * or its data is missing (no pink-slip entry, no friend race). */
function setupFor(
  request: Exclude<DriveRequest, "leave">,
): { session: Session; origin: Vec2 } | null {
  if (request === "city-drive" || request === "race-harbor") return null;
  if (request === "test-drive") {
    const { track, origin } = RACES["race-boardwalk"];
    const session = startTestDrive(track, testDriveDesk.get().id);
    return session ? { session, origin } : null;
  }
  if (request === "race-pink-slip") {
    const entry = pinkSlipDesk.get().entry;
    const player = entry && carById(entry.stake);
    const rival = entry && carById(entry.prize);
    if (!player || !rival) return null;
    const { track, origin, skill } = RACES["race-oval"];
    return { session: startRace(track, player, 1, skill, rival), origin };
  }
  if (request === "race-friend") {
    // a race against a friend: their track, green at the agreed moment
    const friend = driving.friendRace;
    const setup = Object.values(RACES).find(
      (r) => r.track.id === friend?.track,
    );
    if (!friend || !setup || !KART) return null;
    return {
      session: startFriendRace(setup.track, KART, friend.startAt, Date.now()),
      origin: setup.origin,
    };
  }
  if (request === "bumper-cars") {
    return { session: startBumpers(), origin: ARENA_ORIGIN };
  }
  if (request === "race-oval") {
    const { track, origin, skill } = RACES["race-oval"];
    return { session: startRace(track, STOCK_CAR, RACE_BOTS, skill), origin };
  }
  if (!KART) return null;
  const { track, origin, skill } = RACES[request];
  return { session: startRace(track, KART, RACE_BOTS, skill), origin };
}

/** Shows and places one car, lerping between the last two ticks by `alpha`
 * (0..1), turning the short way round. `origin` shifts track space into the
 * room; with a `track` the car also rides the banking (lifted, pitched and
 * rolled), without one (bumper cars) it stays level. */
function place(
  group: Group | null | undefined,
  a: CarState,
  b: CarState,
  alpha: number,
  origin: Vec2,
  track?: Track,
) {
  if (!group) return;
  group.visible = true;
  const x = a.position[0] + (b.position[0] - a.position[0]) * alpha;
  const z = a.position[1] + (b.position[1] - a.position[1]) * alpha;
  group.position.set(
    origin[0] + x,
    // a banked turn lifts the road: ride on it, not under it
    track ? bankHeight(track, x, z) : 0,
    origin[1] + z,
  );
  const turn = b.yaw - a.yaw;
  const yaw = a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * alpha;
  group.rotation.y = yaw;
  // lie on the banked road; bumper cars pass no track and stay level
  group.rotation.order = "YXZ";
  group.rotation.x = track ? -bankPitch(track, x, z, yaw) : 0;
  group.rotation.z = track ? bankRoll(track, x, z, yaw) : 0;
}

/** The player's seat record for riding a bumper car. */
type BumperSeat = NonNullable<Player["seat"]>;
/** Seat height above the floor, meters. */
const BUMPER_SEAT_Y = 0.2;

/** Puts the seat 0.12 m behind the car's center, facing its way, and shakes
 * it after a collision: a decaying wobble (0.38 s) pushing along the impact
 * direction, a small hop and a tilt. `alpha` is the tick interpolation;
 * reduced motion skips the wobble. */

function placeBumperSeat(
  seat: BumperSeat,
  car: Group,
  session: BumperSession,
  alpha: number,
  calm: boolean,
) {
  const yaw = car.rotation.y;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const impact = session.cars[0].impact;
  seat.yaw = yaw;
  seat.position.set(
    car.position.x - 0.12 * fx,
    BUMPER_SEAT_Y,
    car.position.z - 0.12 * fz,
  );
  seat.flip = 0;
  if (!impact || calm) return;

  // Lag behind the collision impulse, then settle back in the seat.
  const age = (session.ticks - impact.tick - 1 + alpha) / TICK_HZ;
  if (age >= 0.38) return;
  const kick = Math.min(1, 0.25 + impact.speed / 7);
  const jolt = Math.exp(-10 * age) * Math.sin(19 * (age + 0.025)) * kick;
  seat.position.x -= impact.x * jolt * 0.24;
  seat.position.z -= impact.z * jolt * 0.24;
  seat.position.y += Math.abs(jolt) * 0.075;
  seat.flip = -(impact.x * fx + impact.z * fz) * jolt * 0.4;
}

/** A bumper car game ends when you climb out: its bumps go to the prize desk. */
function cashBumpers() {
  const s = driving.session;
  if (s?.kind === "bumpers" && s.cars[0].hits > 0)
    award("bumper-cars", s.cars[0].hits);
}

/** The Speedway: a pit apron, the race tracks, a bumper arena and a grandstand.
 * `onPick` is the floor-click handler; the player is seated in a bumper car
 * while one runs. */
export function Speedway({
  onPick,
  player: driver,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  const calm = useReducedMotion();
  const bumperSeat = useMemo<BumperSeat>(
    () => ({ position: new Vector3(), yaw: 0, sit: true }),
    [],
  );
  const trial = testDriveDesk.use();
  const practiceSpec = trial.loaner ? carById(trial.id) : null;
  const practiceCars = useRef<(Group | null)[]>([]);
  const pinkEntry = pinkSlipDesk.use().entry;
  const pinkPlayer = pinkEntry && carById(pinkEntry.stake);
  const pinkRival = pinkEntry && carById(pinkEntry.prize);
  const canvas = useThree((s) => s.gl.domElement);
  // the running session's world origin, and its fixed-step function
  const origin = useRef<Vec2>(ARENA_ORIGIN);
  const step = useRef<() => void>(() => {});
  // car meshes, filled by the ref callbacks below: kart race, pink-slip pair,
  // stock-car oval field and bumper cars
  const raceCars = useRef<(Group | null)[]>([]);
  const pinkCars = useRef<(Group | null)[]>([]);
  // the running pink-slip race; one waiting to be settled; and whether
  // settling should also clear the stake entry
  const pinkSession = useRef<Session | null>(null);
  const pendingPink = useRef<Session | null>(null);
  const clearPink = useRef(false);
  const stockCars = useRef<(Group | null)[]>([]);
  const bumperCars = useRef<(Group | null)[]>([]);
  // the player's own car mesh, for the chase camera
  const player = useRef<Group | null>(null);
  // Set while mounted. A request taken before the mount effect has run would
  // be wiped by StrictMode's simulated unmount, so frames wait for this.
  const live = useRef(false);
  // Set once a frame has run while mounted, so a StrictMode remount keeps a pending request.
  const framed = useRef(false);
  // The race whose finish has been handed to the prize desk.
  const awarded = useRef<Session | null>(null);

  useEffect(() => {
    live.current = true;
    pinkSlipDesk.set({ sceneMount: Symbol("Speedway") });
    // Settles a finished pink-slip race (a first-place finish wins the
    // stake; anything else forfeits it).
    const settlePending = () => {
      // (the same interval also mirrors the drive for the browser tests,
      // outside the frame loop)
      const session = pendingPink.current;
      if (!session) return;
      pendingPink.current = null;
      pinkSlipDesk
        .get()
        .finish(
          session.kind === "race" &&
            session.race.phase === "finished" &&
            hudOf(session).place === 1,
        );
      if (clearPink.current) pinkSlipDesk.set({ entry: null });
      clearPink.current = false;
    };
    const id = window.setInterval(() => {
      settlePending();
      const s = driving.session;
      canvas.dataset.racePhase =
        s === null ? "walk" : s.kind === "race" ? s.race.phase : "bumpers";
      canvas.dataset.carX = player.current
        ? player.current.position.x.toFixed(1)
        : "";
    }, 100);
    return () => {
      window.clearInterval(id);
      live.current = false;
      pinkSlipDesk.set({ sceneMount: null });
      clearTestDriveOnUnmount(framed.current);
      cashBumpers();
      settlePending();
      if (pinkSession.current) {
        const session = pinkSession.current;
        pinkSession.current = null;
        pinkSlipDesk
          .get()
          .finish(
            session.kind === "race" &&
              session.race.phase === "finished" &&
              hudOf(session).place === 1,
          );
        pinkSlipDesk.set({ entry: null });
      }
      if (!pinkSession.current && pinkSlipDesk.get().entry) {
        pinkSlipDesk.get().finish(false);
        pinkSlipDesk.set({ entry: null });
      }
      driving.session = null;
      releaseSeat(driver, bumperSeat);
      delete canvas.dataset.bumperJolt;
      if (framed.current || driving.request === "race-pink-slip")
        driving.request = null;
      framed.current = false;
      releaseControls();
    };
  }, [canvas, driver, bumperSeat]);

  useFrame((_, dt) => {
    if (!live.current) return;
    framed.current = true;
    // An armed pink-slip stake takes precedence over any pending request
    // until its race has started.
    const request = resolveDriveRequest(
      driving.request,
      Boolean(pinkSlipDesk.get().entry),
      Boolean(pinkSession.current),
    );
    if (request !== null) {
      driving.request = null;
      delete canvas.dataset.bumperJolt;
      releaseControls();
      cashBumpers();
      if (request !== "race-pink-slip" && pinkSession.current) {
        pendingPink.current = pinkSession.current;
        clearPink.current = true;
        pinkSession.current = null;
      }
      if (request === "leave") {
        driving.session = null;
        driving.friendRace = null;
      } else {
        const started = setupFor(request);
        if (started) {
          if (request === "test-drive") {
            prepareTestDriveLoaner();
            driving.friendRace = null;
          }
          driving.session = started.session;
          if (request === "race-pink-slip")
            pinkSession.current = started.session;
          origin.current = started.origin;
          const session = started.session;
          step.current = () => stepSession(session, driving.input);
        }
      }
    }
    const session = driving.session;
    if (session?.kind !== "bumpers") releaseSeat(driver, bumperSeat);
    if (!session) {
      for (const g of raceCars.current) if (g) g.visible = false;
      for (const g of stockCars.current) if (g) g.visible = false;
      for (const g of practiceCars.current) if (g) g.visible = false;
      for (const g of pinkCars.current) if (g) g.visible = false;
      for (const g of bumperCars.current) if (g) g.visible = false;
      player.current = null;
      return;
    }
    // The countdown must wait for both downloaded car bodies to mount (the
    // clock is not advanced until they have).
    const loadingPink =
      pinkSession.current === session &&
      (!pinkCars.current[0] || !pinkCars.current[1]);
    const loadingPractice =
      session.kind === "race" && session.practice && !practiceCars.current[0];
    const alpha =
      loadingPink || loadingPractice
        ? 0
        : advance(session.clock, dt, step.current);
    if (
      session.kind === "race" &&
      session.race.phase === "finished" &&
      awarded.current !== session
    ) {
      awarded.current = session;
      // a friend race has no bots to beat: its result is your time against
      // theirs, not a place for the prize desk
      if (pinkSession.current === session) {
        pendingPink.current = session;
      } else if (driving.friendRace) {
        const you = session.race.cars[0];
        finishedFriendRace(you.lap.lapTimesMs.reduce((a, b) => a + b, 0));
      } else if (!session.practice) award("speedway", hudOf(session).place);
    }
    if (session.kind === "race") {
      const isOval = session.track.id === "neon-oval";
      const isPink = pinkSession.current === session;
      const active = session.practice
        ? practiceCars.current
        : isPink
          ? pinkCars.current
          : isOval
            ? stockCars.current
            : raceCars.current;
      const inactive = isOval ? raceCars.current : stockCars.current;
      if (session.practice) {
        for (const g of raceCars.current) if (g) g.visible = false;
      } else {
        for (const g of practiceCars.current) if (g) g.visible = false;
      }
      if (isPink) {
        for (const g of stockCars.current) if (g) g.visible = false;
      } else {
        for (const g of pinkCars.current) if (g) g.visible = false;
      }
      const cars = session.race.cars;
      for (let i = 0; i < cars.length; i++) {
        place(
          active[i],
          session.prev.cars[i].state,
          cars[i].state,
          alpha,
          origin.current,
          session.track,
        );
      }
      for (let i = cars.length; i < active.length; i++) {
        const g = active[i];
        if (g) g.visible = false;
      }
      for (const g of inactive) if (g) g.visible = false;
      for (const g of bumperCars.current) if (g) g.visible = false;
      player.current = active[0] ?? null;
    } else if (session.kind === "bumpers") {
      const cars = session.cars;
      for (let i = 0; i < cars.length; i++) {
        place(
          bumperCars.current[i],
          session.prev[i].state,
          cars[i].state,
          alpha,
          origin.current,
        );
      }
      for (const g of raceCars.current) if (g) g.visible = false;
      for (const g of stockCars.current) if (g) g.visible = false;
      for (const g of pinkCars.current) if (g) g.visible = false;
      for (const g of practiceCars.current) if (g) g.visible = false;
      const car = bumperCars.current[0] ?? null;
      player.current = car;
      if (car && claimSeat(driver, bumperSeat)) {
        placeBumperSeat(bumperSeat, car, session, alpha, calm);
        if (
          bumperSeat.position.y > BUMPER_SEAT_Y &&
          canvas.dataset.bumperJolt !== "true"
        )
          canvas.dataset.bumperJolt = "true";
      }
    }
  });

  return (
    <>
      <color attach="background" args={[pinkEntry ? "#10132d" : "#c4dcff"]} />
      {!pinkEntry && <RoomSky horizon="#c4dcff" />}
      <fog attach="fog" args={[pinkEntry ? "#1b1b3b" : "#c4dcff", 120, 520]} />
      {/* a race day: sky wash and sun, so the crowd, the pits, the flagstand
          and the numbered cars all read; the neon still glows */}
      <hemisphereLight args={["#ffffff", "#9a96b8", pinkEntry ? 0.65 : 2.1]} />
      <directionalLight
        position={[40, 90, -30]}
        intensity={pinkEntry ? 0.55 : 2.8}
        color="#fff4e0"
      />
      <pointLight
        position={[-14, 9, -18]}
        color="#ff4fb3"
        intensity={260}
        distance={80}
        decay={2}
      />
      <pointLight
        position={[14, 9, -18]}
        color="#4fe3ff"
        intensity={260}
        distance={80}
        decay={2}
      />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, -0.02, -40]}
        material={BLACKTOP}
      >
        <planeGeometry args={[600, 600]} />
      </mesh>
      <Floor
        width={20}
        depth={13}
        center={[0, 0.5]}
        color="#a89ccc"
        texture={{ id: "garage_floor", scale: 0.4 }}
        low={{ metalness: 0.1, roughness: 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.speedway} color="#ff4fb3" />
      <Locals />
      <PitGarage />
      <Grandstand />
      <Infield origin={RACES["race-oval"].origin} />
      <Flagstand origin={RACES["race-oval"].origin} />
      <SponsorSignage origin={RACES["race-oval"].origin} />
      <PitRoad origin={RACES["race-oval"].origin} />
      <RaceTrack
        track={RACES["race-oval"].track}
        origin={RACES["race-oval"].origin}
      />
      <RaceTrack
        track={RACES["race-boardwalk"].track}
        origin={RACES["race-boardwalk"].origin}
      />
      <BumperArena />
      <TrophyPodium />
      <Suspense fallback={null}>
        {practiceSpec && (
          <CarMesh
            key={practiceSpec.id}
            spec={practiceSpec}
            color="#3a6bff"
            beams
            ref={(g: Group | null) => {
              practiceCars.current[0] = g;
            }}
          />
        )}
        {pinkPlayer && (
          <CarMesh
            spec={pinkPlayer}
            color="#ff4fb3"
            beams
            ref={(g: Group | null) => {
              pinkCars.current[0] = g;
            }}
          />
        )}
        {pinkRival && (
          <CarMesh
            spec={pinkRival}
            color="#4fe3ff"
            beams
            ref={(g: Group | null) => {
              pinkCars.current[1] = g;
            }}
          />
        )}
      </Suspense>
      {STOCK_LIVERIES.map((livery, i) => (
        <StockCarMesh
          key={`stock-car-${i}`}
          index={i}
          livery={livery}
          ref={(g: Group | null) => {
            stockCars.current[i] = g;
          }}
        />
      ))}
      {KART &&
        CAR_COLORS.map((color, i) => (
          <CarMesh
            key={`race-${i}`}
            spec={KART}
            color={color}
            ref={(g: Group | null) => {
              raceCars.current[i] = g;
            }}
          />
        ))}
      {CAR_COLORS.map((color, i) => (
        <CarMesh
          key={`bumper-${i}`}
          spec={BUMPER_CAR}
          color={color}
          ref={(g: Group | null) => {
            bumperCars.current[i] = g;
          }}
        />
      ))}
      {SPEEDWAY_SPOTS.map((spot) => (
        <mesh
          key={spot.id}
          position={[spot.position[0], 0.03, spot.position[1]]}
          rotation-x={-Math.PI / 2}
          onClick={(e) => {
            if (e.delta > 6) return;
            e.stopPropagation();
            driving.request = spot.id;
          }}
        >
          <ringGeometry args={[spot.radius * 0.6, spot.radius, 40]} />
          <meshBasicMaterial
            color={spot.id === "bumper-cars" ? NEON.gold : NEON.cyan}
            toneMapped={false}
          />
        </mesh>
      ))}
      <CarLineup />
      <ChaseCamera target={player} />
    </>
  );
}
