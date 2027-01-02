// The 3D world: picks the current room's scene (each lazy-loaded), warms its
// shaders, and mounts the player, camera and effects.
import { DEFAULT_EXPOSURE } from "./exposure.ts";
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from "react";
import type { BodyShape } from "../../game/avatar/body.ts";
import type { DanceMoveId, Holds } from "../../game/dance/moves.ts";
import type { HomeSave } from "../../game/home/home.ts";
import type { ParkedCar } from "../../game/city/traffic/drive.ts";
import type { Intensity } from "../../game/effects/buzz.ts";
import {
  bodyOf,
  swimFor,
  type Look,
  type Mood,
  type SwimLook,
} from "../../game/avatar/look.ts";
import {
  ROOMS,
  type Portal,
  type RoomId,
  type Spawn,
} from "../../game/rooms.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import { SLIDES } from "../../game/venues/water/waterPark.ts";
import { NpcSolidScope } from "./npcSolids.ts";
import { areaOf } from "../../game/area.ts";
import { DrunkState } from "../effects/DrunkState.tsx";
import type { MinigameId } from "../../game/hotspots.ts";
import type { PickHandler } from "../rooms/shared/Floor.tsx";
import { CameraRig, type View } from "./CameraRig.tsx";
import { useFreeCam } from "./dev/store.ts";
import { NeonClamp } from "./NeonClamp.tsx";
import { driving } from "./driving.ts";
import { WATER } from "./water.ts";
import {
  createPlayer,
  PlayerController,
  placePlayer,
  startRide,
  walkTo,
  type Player,
} from "./PlayerController.tsx";
import {
  autoGraphics,
  DRAW_FAR,
  forcedGraphics,
  type Graphics,
} from "../../game/graphics.ts";
import {
  GraphicsContext,
  QualityContext,
  type QualityTier,
  useDetail,
} from "./quality.ts";
import { renderStats } from "./fps.ts";
import { Seats } from "./Seats.tsx";
import { isSceneReady, setSceneReady } from "./ready.ts";
import { CompileGate } from "./compileGate.ts";
import { Confetti } from "./Confetti.tsx";
import { CreatorFrame } from "./CreatorFrame.tsx";
import type { PetSave } from "../../game/venues/outdoors/pet.ts";
import { useDaylight } from "../city/weather/daylight.ts";

const PetFollower = lazy(() =>
  import("../creatures/PetFollower.tsx").then((m) => ({
    default: m.PetFollower,
  })),
);
const BirdScene = lazy(() =>
  import("../rooms/activities/birdwatching/BirdScene.tsx").then((m) => ({
    default: m.BirdScene,
  })),
);
const Photo = lazy(() =>
  import("./Photo.tsx").then((m) => ({ default: m.Photo })),
);
// The dressing studio opens on demand and brings the whole human doll with it.
const DressingStudio = lazy(() =>
  import("../avatar/DressingStudio.tsx").then((m) => ({
    default: m.DressingStudio,
  })),
);
// Each room scene is its own chunk, loaded on first visit; the city is the heaviest.
const VelvetRoom = lazy(() =>
  import("../rooms/nightlife/VelvetRoom.tsx").then((m) => ({
    default: m.VelvetRoom,
  })),
);
const Plaza = lazy(() =>
  import("../rooms/activities/Plaza.tsx").then((m) => ({ default: m.Plaza })),
);
const WaterPark = lazy(() =>
  import("../rooms/water/WaterPark.tsx").then((m) => ({
    default: m.WaterPark,
  })),
);
const CityScene = lazy(() =>
  import("../city/CityScene.tsx").then((m) => ({ default: m.CityScene })),
);
// Nothing on the first frame needs these, and their data (the city's street
// furniture, the event calendar, the peers' car models) would otherwise weigh
// down the first load.
const OnlinePeers = lazy(() =>
  import("../net/OnlinePeers.tsx").then((m) => ({ default: m.OnlinePeers })),
);
const NightDecor = lazy(() =>
  import("../rooms/nightlife/NightDecor.tsx").then((m) => ({
    default: m.NightDecor,
  })),
);
const VendingWatch = lazy(() =>
  import("../vending/VendingWatch.tsx").then((m) => ({
    default: m.VendingWatch,
  })),
);
const SmokeWisps = lazy(() =>
  import("../city/street/SmokeWisps.tsx").then((m) => ({
    default: m.SmokeWisps,
  })),
);
const MartWatch = lazy(() =>
  import("../inventory/MartWatch.tsx").then((m) => ({ default: m.MartWatch })),
);

/**
 * With `?still=1` the scene draws this many frames, then stops. Enough for the
 * environment map, face textures and reflector to settle; it is also the
 * `data-frames` count tests and screenshots wait for.
 */
const STILL_FRAMES = 10;

// The Speedway and the park are big and rarely visited, so their code loads on first arrival.
const Speedway = lazy(() =>
  import("../rooms/activities/Speedway.tsx").then((m) => ({
    default: m.Speedway,
  })),
);
const AmusementPark = lazy(() =>
  import("../rooms/water/AmusementPark.tsx").then((m) => ({
    default: m.AmusementPark,
  })),
);
// The clubs load on first arrival, like the park: each has its own meshes and dialogue.
const Pulse = lazy(() =>
  import("../rooms/nightlife/Pulse.tsx").then((m) => ({ default: m.Pulse })),
);
const VioletHour = lazy(() =>
  import("../rooms/nightlife/VioletHour.tsx").then((m) => ({
    default: m.VioletHour,
  })),
);
// The apartment and the jail are small, but their code loads on first visit too.
const Apartment = lazy(() =>
  import("../rooms/home/Apartment.tsx").then((m) => ({ default: m.Apartment })),
);
const Hospital = lazy(() =>
  import("../rooms/civic/Hospital.tsx").then((m) => ({ default: m.Hospital })),
);
const Precinct = lazy(() =>
  import("../rooms/civic/Precinct.tsx").then((m) => ({ default: m.Precinct })),
);
const Jail = lazy(() =>
  import("../rooms/civic/Jail.tsx").then((m) => ({ default: m.Jail })),
);
const HauntedHouse = lazy(() =>
  import("../rooms/activities/HauntedHouse.tsx").then((m) => ({
    default: m.HauntedHouse,
  })),
);
const Gridiron = lazy(() =>
  import("../rooms/activities/Gridiron.tsx").then((m) => ({
    default: m.Gridiron,
  })),
);
const Salon = lazy(() =>
  import("../rooms/shops/Salon.tsx").then((m) => ({ default: m.Salon })),
);
const VideoStore = lazy(() =>
  import("../rooms/shops/VideoStore.tsx").then((m) => ({
    default: m.VideoStore,
  })),
);
const BackRoom = lazy(() =>
  import("../rooms/nightlife/BackRoom.tsx").then((m) => ({
    default: m.BackRoom,
  })),
);
const WineBar = lazy(() =>
  import("../rooms/nightlife/WineBar.tsx").then((m) => ({
    default: m.WineBar,
  })),
);
const DriveIn = lazy(() =>
  import("../rooms/activities/DriveIn.tsx").then((m) => ({
    default: m.DriveIn,
  })),
);
const Farm = lazy(() =>
  import("../rooms/activities/Farm.tsx").then((m) => ({ default: m.Farm })),
);
const Forest = lazy(() =>
  import("../rooms/activities/Forest.tsx").then((m) => ({ default: m.Forest })),
);
const Garden = lazy(() =>
  import("../rooms/activities/Garden.tsx").then((m) => ({ default: m.Garden })),
);
const BoardwalkArcade = lazy(() =>
  import("../rooms/water/BoardwalkArcade.tsx").then((m) => ({
    default: m.BoardwalkArcade,
  })),
);
const SurfShack = lazy(() =>
  import("../rooms/water/SurfShack.tsx").then((m) => ({
    default: m.SurfShack,
  })),
);
const Gallery = lazy(() =>
  import("../rooms/activities/Gallery.tsx").then((m) => ({
    default: m.Gallery,
  })),
);
const Florist = lazy(() =>
  import("../rooms/shops/Florist.tsx").then((m) => ({ default: m.Florist })),
);
const Patisserie = lazy(() =>
  import("../rooms/shops/Patisserie.tsx").then((m) => ({
    default: m.Patisserie,
  })),
);
const Bookshop = lazy(() =>
  import("../rooms/shops/Bookshop.tsx").then((m) => ({ default: m.Bookshop })),
);
const HotelRooftop = lazy(() =>
  import("../rooms/activities/HotelRooftop.tsx").then((m) => ({
    default: m.HotelRooftop,
  })),
);
const EspressoLab = lazy(() =>
  import("../rooms/shops/EspressoLab.tsx").then((m) => ({
    default: m.EspressoLab,
  })),
);
const ThriftTemple = lazy(() =>
  import("../rooms/shops/ThriftTemple.tsx").then((m) => ({
    default: m.ThriftTemple,
  })),
);
const TikiBar = lazy(() =>
  import("../rooms/nightlife/TikiBar.tsx").then((m) => ({
    default: m.TikiBar,
  })),
);
const VinylVault = lazy(() =>
  import("../rooms/shops/VinylVault.tsx").then((m) => ({
    default: m.VinylVault,
  })),
);
const JazzClub = lazy(() =>
  import("../rooms/nightlife/JazzClub.tsx").then((m) => ({
    default: m.JazzClub,
  })),
);
const Dealership = lazy(() =>
  import("../rooms/shops/Dealership.tsx").then((m) => ({
    default: m.Dealership,
  })),
);
const Zoo = lazy(() =>
  import("../rooms/activities/Zoo.tsx").then((m) => ({ default: m.Zoo })),
);
const Studio = lazy(() =>
  import("../rooms/activities/Studio.tsx").then((m) => ({ default: m.Studio })),
);
const Paintball = lazy(() =>
  import("../rooms/activities/Paintball.tsx").then((m) => ({
    default: m.Paintball,
  })),
);
const Market = lazy(() =>
  import("../rooms/shops/Market.tsx").then((m) => ({ default: m.Market })),
);
const LaserTag = lazy(() =>
  import("../rooms/activities/LaserTag.tsx").then((m) => ({
    default: m.LaserTag,
  })),
);
const GreenHaze = lazy(() =>
  import("../rooms/nightlife/GreenHaze.tsx").then((m) => ({
    default: m.GreenHaze,
  })),
);
const Parlor = lazy(() =>
  import("../rooms/activities/Parlor.tsx").then((m) => ({ default: m.Parlor })),
);
const Museum = lazy(() =>
  import("../rooms/activities/Museum.tsx").then((m) => ({ default: m.Museum })),
);
const Bistro = lazy(() =>
  import("../rooms/shops/food/Bistro.tsx").then((m) => ({
    default: m.Bistro,
  })),
);
const Lune = lazy(() =>
  import("../rooms/nightlife/Lune.tsx").then((m) => ({ default: m.Lune })),
);
const SushiBar = lazy(() =>
  import("../rooms/shops/sushi/SushiBar.tsx").then((m) => ({
    default: m.SushiBar,
  })),
);
const RamenShop = lazy(() =>
  import("../rooms/shops/food/RamenShop.tsx").then((m) => ({
    default: m.RamenShop,
  })),
);
const HaloHaloCafe = lazy(() =>
  import("../rooms/shops/food/HaloHaloCafe.tsx").then((m) => ({
    default: m.HaloHaloCafe,
  })),
);
const SkateDiner = lazy(() =>
  import("../rooms/shops/SkateDiner.tsx").then((m) => ({
    default: m.SkateDiner,
  })),
);
const MermaidCove = lazy(() =>
  import("../rooms/water/MermaidCove.tsx").then((m) => ({
    default: m.MermaidCove,
  })),
);
const OpenWater = lazy(() =>
  import("../rooms/water/OpenWater.tsx").then((m) => ({
    default: m.OpenWater,
  })),
);
const ReefDive = lazy(() =>
  import("../rooms/water/ReefDive.tsx").then((m) => ({ default: m.ReefDive })),
);
const Courtside = lazy(() =>
  import("../rooms/activities/Courtside.tsx").then((m) => ({
    default: m.Courtside,
  })),
);
const Catwalk = lazy(() =>
  import("../rooms/activities/Catwalk.tsx").then((m) => ({
    default: m.Catwalk,
  })),
);
const Marina = lazy(() =>
  import("../rooms/water/Marina.tsx").then((m) => ({ default: m.Marina })),
);
const Yacht = lazy(() =>
  import("../rooms/water/Yacht.tsx").then((m) => ({ default: m.Yacht })),
);
const DrivingRange = lazy(() =>
  import("../rooms/activities/DrivingRange.tsx").then((m) => ({
    default: m.DrivingRange,
  })),
);
const BoxingGym = lazy(() =>
  import("../rooms/activities/BoxingGym.tsx").then((m) => ({
    default: m.BoxingGym,
  })),
);
const Gym = lazy(() =>
  import("../rooms/activities/Gym.tsx").then((m) => ({ default: m.Gym })),
);
const Skatepark = lazy(() =>
  import("../rooms/activities/Skatepark.tsx").then((m) => ({
    default: m.Skatepark,
  })),
);
const RollerRink = lazy(() =>
  import("../rooms/activities/RollerRink.tsx").then((m) => ({
    default: m.RollerRink,
  })),
);
const Galleria = lazy(() =>
  import("../rooms/activities/Galleria.tsx").then((m) => ({
    default: m.Galleria,
  })),
);
const KamayanHall = lazy(() =>
  import("../rooms/activities/KamayanHall.tsx").then((m) => ({
    default: m.KamayanHall,
  })),
);
const Dome = lazy(() =>
  import("../rooms/activities/Dome.tsx").then((m) => ({ default: m.Dome })),
);
const Stadium = lazy(() =>
  import("../rooms/activities/Stadium.tsx").then((m) => ({
    default: m.Stadium,
  })),
);
const MiniGolf = lazy(() =>
  import("../rooms/water/MiniGolf.tsx").then((m) => ({ default: m.MiniGolf })),
);
const LaNoche = lazy(() =>
  import("../rooms/nightlife/LaNoche.tsx").then((m) => ({
    default: m.LaNoche,
  })),
);
const Orbit = lazy(() =>
  import("../rooms/nightlife/Orbit.tsx").then((m) => ({ default: m.Orbit })),
);
const ArcadeBar = lazy(() =>
  import("../rooms/nightlife/ArcadeBar.tsx").then((m) => ({
    default: m.ArcadeBar,
  })),
);
const Bowling = lazy(() =>
  import("../rooms/activities/Bowling.tsx").then((m) => ({
    default: m.Bowling,
  })),
);
const Karaoke = lazy(() =>
  import("../rooms/nightlife/Karaoke.tsx").then((m) => ({
    default: m.Karaoke,
  })),
);
const Warehouse = lazy(() =>
  import("../rooms/nightlife/Warehouse.tsx").then((m) => ({
    default: m.Warehouse,
  })),
);
const SugarRush = lazy(() =>
  import("../rooms/shops/SugarRush.tsx").then((m) => ({
    default: m.SugarRush,
  })),
);
const RooftopBar = lazy(() =>
  import("../rooms/nightlife/RooftopBar.tsx").then((m) => ({
    default: m.RooftopBar,
  })),
);
const IceRink = lazy(() =>
  import("../rooms/activities/IceRink.tsx").then((m) => ({
    default: m.IceRink,
  })),
);
const Aquarium = lazy(() =>
  import("../rooms/water/Aquarium.tsx").then((m) => ({ default: m.Aquarium })),
);
// The food rooms load on first arrival, each with its own staff and menu.
const FilipinoJoint = lazy(() =>
  import("../rooms/shops/food/FilipinoJoint.tsx").then((m) => ({
    default: m.FilipinoJoint,
  })),
);
const BobaMatchaCafe = lazy(() =>
  import("../rooms/shops/food/BobaMatchaCafe.tsx").then((m) => ({
    default: m.BobaMatchaCafe,
  })),
);
const UbeBakery = lazy(() =>
  import("../rooms/shops/food/UbeBakery.tsx").then((m) => ({
    default: m.UbeBakery,
  })),
);

/** `?programs=1` makes FrameCount log every linked shader program (for scripts/perf-profile.ts). */
const PROGRAMS_FLAG = new URLSearchParams(location.search).has("programs");

/**
 * Counts rendered frames into `canvas[data-frames]` (up to 10) so tests and
 * screenshots can wait for a real picture. In still mode it also asks for
 * the few on-demand frames the scene needs to settle. The first frames also
 * record draw calls and triangles in `data-calls` and `data-triangles`, and
 * every 30th frame after refreshes them, so a game's budget can be read while
 * it plays.
 */
function FrameCount({ still }: { still: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const count = useRef(0);
  const later = useRef(0);
  useFrame(({ gl }) => {
    if (count.current >= 10) {
      // a still scene draws only on demand, so it records every frame it draws
      if (++later.current % 30 === 0 || still) {
        gl.domElement.dataset.calls = String(gl.info.render.calls);
        gl.domElement.dataset.triangles = String(gl.info.render.triangles);
        gl.domElement.dataset.programs = String(gl.info.programs?.length ?? 0);
      }
      // `?programs=1`: list every linked program once, for scripts/perf-profile.ts
      if (later.current % 15 === 0 && PROGRAMS_FLAG)
        console.log(
          `programs ${JSON.stringify(
            (gl.info.programs ?? []).map((p) => ({
              name: p.name,
              key: p.cacheKey,
              uses: p.usedTimes,
              // the vertex stage's feature defines, to read what differs
              defines: (gl.getContext().getShaderSource(p.vertexShader) ?? "")
                .split("\n")
                .filter((l) =>
                  /^#define (USE_|NUM_|MORPH|SKINNING|DOUBLE|FLAT)/.test(l),
                )
                .map((l) => l.slice(8))
                .join(" "),
            })),
          )}`,
        );
      return;
    }
    // frames under the loading veil (scene hidden, compiling) do not count
    if (!isSceneReady()) return;
    count.current += 1;
    gl.domElement.dataset.frames = String(count.current);
    gl.domElement.dataset.calls = String(gl.info.render.calls);
    gl.domElement.dataset.triangles = String(gl.info.render.triangles);
    if (still && count.current < STILL_FRAMES) invalidate();
  });
  return null;
}

/**
 * Measures the frame rate twice a second into `renderStats` for the Graphics
 * menu, and says which tier is in force (Auto's choice changes it).
 */
function FpsMeter({ tier }: { tier: QualityTier }) {
  const detail = useDetail();
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    canvas.dataset.modelDetail = detail;
  }, [canvas, detail]);
  const frames = useRef(0);
  const seconds = useRef(0);
  useEffect(() => {
    renderStats.set({ tier });
  }, [tier]);
  useFrame((_, delta) => {
    frames.current += 1;
    seconds.current += delta;
    if (seconds.current < 0.5) return;
    renderStats.set({ fps: Math.round(frames.current / seconds.current) });
    frames.current = 0;
    seconds.current = 0;
  });
  return null;
}

/**
 * The key light, shared so a doll looks the same in every room. With shadows
 * on it casts them, riding along with the player so a small map around the doll
 * stays sharp wherever she walks (a 1024 px map over an 18 m square). With
 * shadows off it is a fixed light at (2, 5, 6).
 */
function KeyLight({
  player,
  shadows,
  fill,
}: {
  player: Player;
  shadows: boolean;
  /** In the city the sun leads and this is only a soft fill. */
  fill: boolean;
}) {
  const light = useRef<THREE.DirectionalLight>(null);
  // the light aims at this object, which follows the player when shadows are on
  const target = useMemo(() => new THREE.Object3D(), []);
  // the city's fill fades with the sun, so pale stone goes dark after dusk
  const sun = useDaylight().sun;
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target = target;
    // off again: back to the fixed light, which lights exactly the same way
    return () => {
      l.position.set(2, 5, 6);
      target.position.set(0, 0, 0);
    };
  }, [target, shadows]);
  useFrame(() => {
    const l = light.current;
    if (!l || !shadows) return;
    const { x, y, z } = player.pos;
    l.position.set(x + 2, y + 5, z + 6);
    target.position.set(x, y, z);
    target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        position={[2, 5, 6]}
        color="#fff1f4"
        intensity={fill ? 0.35 * (0.15 + 0.85 * sun) : 2.2}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

/** Sets the camera's far plane to the render distance, live. */
function DrawDistance({ far }: { far: number }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.far = far;
    camera.updateProjectionMatrix();
  }, [camera, far]);
  return null;
}

/**
 * The frame-rate cap: draws on demand and asks for a frame on the display's
 * own refresh, no more often than the cap. Does nothing when uncapped.
 * shortcut: the cap lands on a whole number of display refreshes (a 60 cap on
 * a 144 Hz screen runs near 48), fine until someone asks for exact pacing.
 */
function FrameCap({ cap }: { cap: number }) {
  const set = useThree((s) => s.set);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (cap === 0) return;
    // `set`, not `setFrameloop`: that one rewinds the clock to zero, which
    // freezes every timer that compares against elapsed time
    set({ frameloop: "demand" });
    // a millisecond of slack, so a display's frame jitter never skips a frame
    const gap = 1000 / cap - 1;
    let last = 0;
    let id = 0;
    const tick = (now: number) => {
      if (now - last >= gap) {
        last = now;
        invalidate();
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      set({ frameloop: "always" });
    };
  }, [cap, invalidate, set]);
  return null;
}

/**
 * Compiles every shader in the freshly loaded room off the main thread
 * (KHR_parallel_shader_compile) before showing it. Drawing a room for the
 * first time otherwise compiles 30-odd shader programs in one blocking
 * frame, and the screen sits black until it ends. Meanwhile the scene stays
 * hidden (the room's background color shows) under the loading veil.
 */
function Warmup() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let live = true;
    setSceneReady(false);
    // compileAsync starts every compile now, then resolves as they finish
    const pending = gl.compileAsync(scene, camera);
    scene.visible = false;
    // fire-and-forget: the warm-up never blocks, and compile errors are ignored
    void pending
      .catch(() => undefined)
      .then(() => {
        if (!live) return;
        scene.visible = true;
        setSceneReady(true);
        invalidate();
      });
    return () => {
      live = false;
      scene.visible = true;
    };
  }, [gl, scene, camera, invalidate]);
  return null;
}

/**
 * The room's first warm-up (Warmup) covers what is mounted then. Content that
 * streams in later (walkers, hair and outfits, trees and furniture of the next
 * block, venue props) brings new shader variants that would otherwise compile
 * and link inside the first frame that draws them: a stall of 50 to 500 ms.
 * Once a second this counts the scene's drawable objects and, when there are
 * more, hands the scene to `compileAsync`, so the driver links the new
 * programs in parallel and the draw finds them ready (compileGate.ts).
 */
function LateWarmup() {
  // checked once a second; at most one compile every 2 s (CompileGate)
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const gate = useMemo(() => new CompileGate(2), []);
  const lastCheck = useRef(0);
  const count = useRef(0);
  // allocated once; counts the drawable objects without a closure per check
  const tally = useMemo(
    () => (o: THREE.Object3D) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) count.current++;
    },
    [],
  );
  useFrame(({ clock }) => {
    if (!isSceneReady()) return;
    const now = clock.elapsedTime;
    if (now - lastCheck.current < 1) return;
    lastCheck.current = now;
    count.current = 0;
    scene.traverse(tally);
    if (!gate.check(count.current, now)) return;
    gl.compileAsync(scene, camera).then(
      () => gate.done(),
      () => gate.done(),
    );
  });
  return null;
}

// Exposes what the doll wears on the canvas, so tests can read it by role.
function Wearing({ style }: { style: string }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.domElement.dataset.wearing = style;
  }, [gl, style]);
  return null;
}

// Exposes the dance move on the canvas; "none" when the doll is not dancing.
// A still scene only draws on demand, so a new move asks for a frame to show it.
function Dancing({ mood, move }: { mood: Mood; move: DanceMoveId }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const value = mood === "dance" ? move : "none";
  useEffect(() => {
    gl.domElement.dataset.dance = value;
    invalidate();
  }, [gl, invalidate, value]);
  return null;
}

const Effects = lazy(() => import("./Effects.tsx"));

/** What every room scene (except the city) is given by World. */
type SceneProps = {
  /** A tap on the floor: walks the player there. */
  onPick: PickHandler;
  /** Starts a ride on water-park slide `slide` (an index into SLIDES). */
  onRide: (slide: number) => void;
  /** Opens a minigame overlay from a floor hotspot. */
  onGame: (game: MinigameId) => void;
  /** The live player (position, seat, walk state) for the room to read. */
  player: Player;
  home: HomeSave;
  /** Opens the apartment's shoplifting practice shelf. */
  onShelf: () => void;
  /** Absent while visiting a friend's place (read-only). */
  onHome?: ((home: HomeSave) => void) | undefined;
};

const Pottery = lazy(() =>
  import("../rooms/activities/Pottery.tsx").then((m) => ({
    default: m.Pottery,
  })),
);

/** Every room's scene component; the city is separate (CityScene, mounted below). */
const SCENES: Record<Exclude<RoomId, "city">, ComponentType<SceneProps>> = {
  "velvet-room": VelvetRoom,
  pulse: Pulse,
  "violet-hour": VioletHour,
  plaza: Plaza,
  "water-park": WaterPark,
  "amusement-park": AmusementPark,
  speedway: Speedway,
  apartment: Apartment,
  hospital: Hospital,
  jail: Jail,
  precinct: Precinct,
  aquarium: Aquarium,
  "ice-rink": IceRink,
  "rooftop-bar": RooftopBar,
  "sugar-rush": SugarRush,
  warehouse: Warehouse,
  karaoke: Karaoke,
  bowling: Bowling,
  "arcade-bar": ArcadeBar,
  orbit: Orbit,
  "la-noche": LaNoche,
  "mini-golf": MiniGolf,
  dome: Dome,
  "kamayan-hall": KamayanHall,
  galleria: Galleria,
  "roller-rink": RollerRink,
  skatepark: Skatepark,
  gridiron: Gridiron,
  "driving-range": DrivingRange,
  marina: Marina,
  yacht: Yacht,
  courtside: Courtside,
  catwalk: Catwalk,
  "mermaid-cove": MermaidCove,
  "open-water": OpenWater,
  "reef-dive": ReefDive,
  "skate-diner": SkateDiner,
  museum: Museum,
  salon: Salon,
  piercing: Parlor,
  "green-haze": GreenHaze,
  "laser-tag": LaserTag,
  market: Market,
  paintball: Paintball,
  "music-studio": Studio,
  zoo: Zoo,
  dealership: Dealership,
  "jazz-club": JazzClub,
  "vinyl-vault": VinylVault,
  "back-room": BackRoom,
  "tiki-bar": TikiBar,
  "thrift-temple": ThriftTemple,
  "espresso-lab": EspressoLab,
  "hotel-rooftop": HotelRooftop,
  bookshop: Bookshop,
  patisserie: Patisserie,
  florist: Florist,
  gallery: Gallery,
  pottery: Pottery,
  "surf-shack": SurfShack,
  "boardwalk-arcade": BoardwalkArcade,
  "drive-in": DriveIn,
  "wine-bar": WineBar,
  "video-store": VideoStore,
  farm: Farm,
  forest: Forest,
  garden: Garden,
  "halo-halo-cafe": HaloHaloCafe,
  "ramen-shop": RamenShop,
  "sushi-bar": SushiBar,
  lune: Lune,
  bistro: Bistro,
  gym: Gym,
  "boxing-gym": BoxingGym,
  stadium: Stadium,
  "haunted-house": HauntedHouse,
  "filipino-joint": FilipinoJoint,
  "boba-matcha": BobaMatchaCafe,
  "ube-bakery": UbeBakery,
};

/** What App passes to World: the player's look and settings, the room, and callbacks. */
export type WorldProps = {
  /** The dressing room panel is open (the doll is framed for it). */
  dressing: boolean;
  /** Holds the dressing-room doll's pose still. */
  dollFrozen: boolean;
  room: RoomId;
  /** Where the player appears on entering `room`. */
  arrival: Spawn;
  look: Look;
  swim: SwimLook;
  body: BodyShape;
  /** Bumped by the UI's ride button; each bump rides the next slide. */
  rides: number;
  /** Opens a minigame overlay from a room's hotspot. */
  onGame: (game: MinigameId) => void;
  /** `?slide=0.4` starts on the first slide that far down, for screenshots. */
  slideAt: number | null;
  mood: Mood;
  dance: DanceMoveId;
  /** What the doll holds while dancing (hands, props). */
  holds: Holds;
  /** The local player's drunk setting; off, low or full. */
  effects: Intensity;
  /** Whether the high audio lift in music rooms is enabled. */
  highAudio?: boolean;
  /** Whether the opt-in soft paranoia effect at strong weed doses is enabled. */
  softParanoia?: boolean;
  /** Called when the player starts walking. */
  onMove: () => void;
  /** The camera shot: the room view or a close-up of the doll. */
  view: View;
  /** The nametag element that follows the doll's head (CameraRig positions it). */
  tag: RefObject<HTMLDivElement | null>;
  /** A tier forced by the URL's `?quality=` flag; null follows `graphics`. */
  quality: QualityTier | null;
  /** The Graphics menu's settings (Auto lets the frame rate decide). */
  graphics: Graphics;
  /** `?still=1`: draw a few frames, then only on demand (screenshots). */
  still: boolean;
  /** Takes a door; returns whether the trip started (false when refused). */
  onPortal: (portal: Portal) => boolean;
  home: HomeSave;
  /** The practice shelf in the apartment opens the shoplifting practice. */
  onShelf: () => void;
  /** The owner's way to rearrange the apartment (carrying furniture); absent
   * while visiting a friend's. */
  onHome?: ((home: HomeSave) => void) | undefined;
  /** Your car, parked in the city, and where to save it when you park. */
  car: ParkedCar;
  /** Saves where the car was parked. */
  onPark: (car: ParkedCar) => void;
  /** Your adopted pet, which follows you everywhere. */
  pet: PetSave | null;
};

/** The dev panel's probe, loaded only in development; production drops it. */
const DevProbe = import.meta.env.DEV
  ? lazy(() => import("./DevTools.tsx").then((m) => ({ default: m.DevProbe })))
  : null;

/**
 * The whole 3D canvas for the current room: the room scene (or the city),
 * the player and camera, lighting, post effects and the dev/test hooks. Picks
 * the active graphics tier (Auto steps it down when frames struggle).
 */
export function World({
  dressing,
  dollFrozen,
  room,
  arrival,
  look,
  swim,
  body,
  rides,
  onGame,
  slideAt,
  mood,
  dance,
  holds,
  effects,
  highAudio = true,
  softParanoia = false,
  onMove,
  view,
  tag,
  quality,
  graphics,
  still,
  onPortal,
  home,
  onShelf,
  onHome,
  car,
  onPark,
  pet,
}: WorldProps) {
  // dev free camera (always false in production, where nothing sets it)
  const freeCam = useFreeCam();
  // Auto: a struggling machine first gives up the extra resolution, then the
  // high tier's effects (two steps down instead of one big one)
  const [step, setStep] = useState(0);
  const autoMode = quality === null && graphics.preset === "auto";
  const active = useMemo(
    () =>
      quality !== null
        ? forcedGraphics(quality)
        : graphics.preset === "auto"
          ? autoGraphics(step)
          : graphics,
    [quality, graphics, step],
  );
  const tier = active.tier;
  // the menu shows what is really rendering, and says when the URL overrides it
  useEffect(() => {
    renderStats.set({ active, forced: quality !== null });
  }, [active, quality]);
  // choosing Auto again starts from Balanced, not from an old step-down
  useEffect(() => {
    if (graphics.preset !== "auto") setStep(0);
  }, [graphics.preset]);
  const def = ROOMS[room];
  const area = useMemo(() => areaOf(def), [def]);
  // a fresh player per arrival, so a portal can only fire once per visit
  const player = useMemo(() => createPlayer(arrival), [arrival]);
  const onPick = (point: Vec2) => walkTo(player, area, point);
  const onRide = (slide: number, t = 0) => {
    const s = SLIDES[slide];
    if (def.id === "water-park" && s) startRide(player, s, t);
  };
  // rides start when asked, read through a ref so a new arrival (a new
  // player, and so a new onRide) never restarts one by itself
  const rideNow = useRef(onRide);
  useEffect(() => {
    rideNow.current = onRide;
  });
  useEffect(() => {
    if (rides > 0) rideNow.current((rides - 1) % SLIDES.length);
  }, [rides]);
  useEffect(() => {
    if (slideAt !== null) rideNow.current(0, slideAt);
  }, [player, slideAt]);
  // the city is its own scene, streamed rather than built as one room
  const Room = room === "city" ? null : SCENES[room];

  return (
    <Canvas
      className="world"
      frameloop={still ? "demand" : "always"}
      // the renderer's shadow maps stay ready; nothing is drawn into one until
      // a light casts (the key light, on Realistic), so other tiers pay nothing
      shadows="percentage"
      // the resolution scale is the most device pixels per CSS pixel: Balanced
      // stops at 1.5x (2x quadrupled the pixels the bloom chain works through),
      // Auto steps down to 1x before the effects go; native MSAA smooths edges
      dpr={[Math.min(1, active.scale), active.scale]}
      // native MSAA stays on: it is fixed when the context is made, and an
      // auto session starts on high and may step down to low, which needs it
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        // AgX: filmic without the saturated ACES look, so scanned materials read as photographed
        toneMapping: THREE.AgXToneMapping,
        toneMappingExposure: DEFAULT_EXPOSURE,
      }}
      camera={{ position: [6.4, 5.4, 10], fov: 38, near: 0.05, far: 600 }}
      onCreated={({ gl }) => {
        // the error check reads every program's info log, which makes the
        // driver finish linking on the spot and so defeats the parallel
        // compile (Warmup); a failing shader still shows in development
        if (import.meta.env.PROD) gl.debug.checkShaderErrors = false;
        gl.domElement.setAttribute("role", "img");
        gl.domElement.setAttribute("aria-label", "3D room view");
      }}
    >
      <QualityContext.Provider value={tier}>
        <GraphicsContext.Provider value={active}>
          {autoMode && !still && (
            <PerformanceMonitor
              // below 45 fps steps down; above 60 is healthy (frames per second)
              bounds={() => [45, 60]}
              onDecline={() => setStep((n) => Math.min(n + 1, 2))}
            />
          )}
          <FrameCount still={still} />
          <FpsMeter tier={tier} />
          <DrawDistance far={DRAW_FAR[active.distance]} />
          {/* a still scene draws on demand, so it needs no cap */}
          {!still && <FrameCap cap={active.fpsCap} />}
          <Suspense fallback={null}>
            <Photo />
            {(room === "city" || room === "forest" || room === "zoo") && (
              <BirdScene room={room} />
            )}
          </Suspense>
          <Suspense fallback={null}>
            <OnlinePeers
              room={room}
              player={player}
              look={look}
              body={body}
              mood={mood}
              dance={dance}
              sitHold={holds.sit}
            />
          </Suspense>
          <DrunkState
            intensity={effects}
            room={room}
            highAudio={highAudio}
            softParanoia={softParanoia}
            mood={mood}
          />
          <Dancing mood={mood} move={dance} />
          <Wearing style={swimFor(def, swim)?.style ?? "outfit"} />
          <KeyLight
            player={player}
            shadows={active.shadows}
            fill={room === "city"}
          />
          {/* a weekly night on here tints the light and fills the air */}
          {room !== "city" && (
            <Suspense fallback={null}>
              <NightDecor room={room} />
            </Suspense>
          )}
          <Suspense fallback={null}>
            <NpcSolidScope.Provider value={true}>
              {room === "city" ? (
                <CityScene
                  key={room}
                  player={player}
                  onPick={onPick}
                  car={car}
                  onPark={onPark}
                  renderRoom={(venue) => {
                    // a walk-in venue's room, drawn inside its storefront
                    const Inside = venue === "city" ? null : SCENES[venue];
                    return Inside ? (
                      <Inside
                        onPick={onPick}
                        onRide={onRide}
                        onGame={onGame}
                        player={player}
                        home={home}
                        onShelf={onShelf}
                        onHome={onHome}
                      />
                    ) : null;
                  }}
                />
              ) : Room ? (
                <Room
                  key={room}
                  onPick={onPick}
                  onRide={onRide}
                  onGame={onGame}
                  player={player}
                  home={home}
                  onShelf={onShelf}
                  onHome={onHome}
                />
              ) : null}
            </NpcSolidScope.Provider>
            {/* a pet waits on the shore: it can't swim out or dive with you */}
            {pet && !WATER[room] && (
              <Suspense fallback={null}>
                <PetFollower
                  pet={pet}
                  room={room}
                  area={area}
                  player={player}
                />
              </Suspense>
            )}
            <Seats room={room} player={player} area={area} home={home} />
            <Suspense fallback={null}>
              <VendingWatch room={room} player={player} />
              {room === "city" && <MartWatch player={player} />}
              <SmokeWisps player={player} />
            </Suspense>
            <PlayerController
              editing={dressing}
              player={player}
              area={area}
              room={room}
              home={home}
              look={look}
              swim={swimFor(def, swim)}
              body={body}
              mood={mood}
              dance={dance}
              holds={holds}
              onMove={onMove}
              tag={tag}
              water={WATER[room] ?? null}
              onPortal={(portal) => {
                if (driving.approaching) return;
                // Step back from a closed door so another approach can try it.
                if (!onPortal(portal)) {
                  const back = 1.6;
                  placePlayer(
                    player,
                    player.walk.pos[0] - Math.sin(player.walk.yaw) * back,
                    player.walk.pos[1] - Math.cos(player.walk.yaw) * back,
                  );
                  player.walk.leaving = false;
                }
              }}
            />
            {DevProbe && (
              // its own boundary: loading it never holds up the room
              <Suspense fallback={null}>
                <DevProbe player={player} area={area} />
              </Suspense>
            )}
            {!dressing && !freeCam && (
              <CameraRig
                player={player}
                view={view}
                room={room}
                body={bodyOf(look)}
              />
            )}
            {!dressing && <CreatorFrame />}
            <Confetti />
            {!dressing &&
              (active.post || active.ao || active.natural ? (
                // its own boundary: the first live switch to it loads a chunk,
                // and the world must not blink out while that arrives
                <Suspense fallback={null}>
                  <Effects
                    key={`fx-${active.post}-${active.ao}-${active.natural}-${active.shafts}-${active.dof}-${active.motionBlur}-${active.film}`}
                    room={room}
                    post={active.post}
                    ao={active.ao}
                    tier={active.tier}
                    bloom={active.bloom}
                    natural={active.natural}
                    shafts={active.shafts}
                    dof={active.dof}
                    motionBlur={active.motionBlur}
                    film={active.film}
                    player={player}
                  />
                </Suspense>
              ) : (
                <NeonClamp key={`clamp-${room}`} />
              ))}
            {/* keyed by room so each arrival warms up and gates afresh */}
            <Warmup key={`warm-${room}`} />
            <LateWarmup key={`late-${room}`} />
          </Suspense>
          {dressing && (
            <Suspense fallback={null}>
              <DressingStudio
                look={look}
                body={body}
                swim={swimFor(def, swim)}
                view={view}
                frozen={dollFrozen}
              />
            </Suspense>
          )}
        </GraphicsContext.Provider>
      </QualityContext.Provider>
    </Canvas>
  );
}
