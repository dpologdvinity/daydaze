// The city scene: streams the city's ground, life and authored architecture
// around the player. It owns the instanced plan meshes (meshes.ts), the sun,
// moon, hemisphere and sign lights driven by the hour and weather
// (weather/daylight.ts), the shared shader clock, and publishes the player's
// neighborhood, venue and collision data (here.ts, cityStaticStore.ts). All
// layout and rules come from src/game/city/; the layers mounted at the bottom
// (traffic/, crowd/, park/, events/, street/, buildings/) draw the rest. World
// mounts it for the "city" room.
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { ALL_CELLS, neighborhoodAt } from "../../game/city/cells.ts";
import {
  LIGHT_DISTANCE,
  LIGHT_INTENSITY,
  POINT_LIGHTS,
  RELOAD_DISTANCE,
} from "../../game/city/tuning.ts";
import { updateSignLights } from "./signLights.ts";
import {
  STORM_FOG_COLOR,
  STORM_HEMI_GROUND,
  STORM_HEMI_SKY,
  STORM_SUN_COLOR,
  lightningAt,
  stormHemiFactor,
  stormSunFactor,
  stormTint,
} from "../../game/city/weather/storm.ts";
import { emergencyFlicker } from "../../game/city/events/blackout.ts";
import { wallSeconds } from "../../game/core/clock.ts";
import { stormClock } from "./events/eventClocks.ts";
import { KINDS, planCity, type Kind } from "../../game/city/plan.ts";
import { baysWanted, planView } from "../../game/city/budget.ts";
import { nearPlaneFor, NEAR_MIN } from "../../game/city/nearPlane.ts";
import { CITY_FLEET } from "../../game/travel/ships.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import type { PickHandler } from "../rooms/shared/Floor.tsx";
import { useReducedMotion } from "../motion.ts";
import type { Player } from "../world/PlayerController.tsx";
import { useDetail, useGraphics } from "../world/quality.ts";
import { DRAW_FAR } from "../../game/graphics.ts";
import { UrbanLegendClues } from "./events/UrbanLegendClues.tsx";
import { CityFinds } from "./events/CityFinds.tsx";
import { StreetFood } from "./street/StreetFood.tsx";
import { StreetDealer } from "./events/StreetDealer.tsx";
import { CitySky } from "./weather/CitySky.tsx";
import { Fleet } from "./park/Fleet.tsx";
import { Ocean } from "./buildings/Ocean.tsx";
import { Fishing } from "../rooms/shared/Fishing.tsx";
import { CITY_LAND, Outskirts } from "./buildings/Outskirts.tsx";
import { Fireworks } from "./events/Fireworks.tsx";
import { Parade } from "./events/Parade.tsx";
import { Heist } from "./events/Heist.tsx";
import { PopUpEvents } from "./events/PopUpEvents.tsx";
import { CrowdEvents } from "./events/CrowdEvents.tsx";
import { GridEvents } from "./events/GridEvents.tsx";
import { CourierMarkers } from "./events/CourierMarkers.tsx";
import { PlayerPursuit } from "./traffic/PlayerPursuit.tsx";
import { Chase } from "./traffic/Chase.tsx";
import { BeachLife } from "./park/BeachLife.tsx";
import { BEACH_COURT, VolleyCourt } from "./park/VolleyCourt.tsx";
import { SquareLife } from "./crowd/SquareLife.tsx";
import { Parols } from "./street/Parols.tsx";
import { Pedestrians } from "./crowd/Pedestrians.tsx";
import { ChatGroups } from "./crowd/ChatGroups.tsx";
import { SidewalkTrips } from "./SidewalkTrips.tsx";
import { CarHits } from "./traffic/CarHits.tsx";
import { NightMarket } from "./events/NightMarket.tsx";
import { LittleManilaPlaza } from "./events/LittleManilaPlaza.tsx";
import {
  setCityOverview,
  setInPark,
  setNeighborhood,
  setWalkInVenue,
  useIndoorWalkIn,
} from "./here.ts";
import { walkInVenueAt } from "../../game/city/buildings/walkIns.ts";
import { inPark } from "../../game/city/park/park.ts";
import { createLabelAtlas } from "./labelAtlas.ts";
import {
  createKindMeshes,
  dimForDay,
  disposeKindMeshes,
  writeKind,
} from "./meshes.ts";
import {
  SKY_UNIFORMS,
  useCityPower,
  useCityWeather,
  useDaylight,
} from "./weather/daylight.ts";
import {
  hemiShareWithHdri,
  SUN_NOON_INTENSITY,
} from "../../game/city/weather/daylight.ts";
import { Rain } from "./weather/Rain.tsx";
import { StormAudio } from "./weather/StormAudio.tsx";
import { DustMotes } from "./weather/DustMotes.tsx";
import { installHeightFog } from "./weather/heightFog.ts";
import { sunMeshStore, sunShaftsLive } from "./sunShaftsState.ts";
import {
  cityFogDensity,
  createSunShaftsLook,
  sunShaftsLook,
} from "../../game/city/weather/atmosphere.ts";
import {
  setWetLightning,
  setWetSigns,
  setWetWeather,
  wetSurface,
} from "./weather/wetSurface.ts";
import { groundMaps, worldMapped } from "./worldTexture.ts";
import { useDressings } from "./weather/season.ts";
import { QueueCrowd } from "./crowd/QueueCrowd.tsx";
import { SeasonalDressing } from "./weather/SeasonalDressing.tsx";
import { CityFurniture, cityFurniture } from "./street/CityFurniture.tsx";
import { BoardwalkFerris } from "./park/BoardwalkFerris.tsx";
import { CityPark } from "./park/CityPark.tsx";
import { FieldGamesCourse } from "./park/FieldGamesCourse.tsx";
import { ParkWildlife } from "./park/ParkWildlife.tsx";
import { ParkButterflies } from "./park/ParkButterflies.tsx";
import { DogPark } from "./park/DogPark.tsx";
import { FarmersMarket } from "./events/FarmersMarket.tsx";
import { BandShell } from "./events/BandShell.tsx";
import { CityTrees, cityTrees } from "./street/CityTrees.tsx";
import { RealBuildings, cityReal } from "./buildings/RealBuildings.tsx";
import { WalkInShells } from "./buildings/WalkInShells.tsx";
import { WalkInInteriors } from "./buildings/WalkInInteriors.tsx";
import { FacadeCrowns } from "./buildings/FacadeCrowns.tsx";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { StreetSigns } from "./street/StreetSigns.tsx";
import { TreePits } from "./street/TreePits.tsx";
import { CurbRamps } from "./street/CurbRamps.tsx";
import { RegulationSigns } from "./street/RegulationSigns.tsx";
import { MeshyStreet } from "./street/MeshyStreet.tsx";
import { MeshyDecor } from "./street/MeshyDecor.tsx";
import { Wires } from "./street/Wires.tsx";
import { StreetPieces, cityStreet } from "./street/StreetPieces.tsx";
import { ElLine, ElLineBoundary } from "./traffic/ElLine.tsx";
import { ElRide } from "./traffic/ElRide.tsx";
import { TaxiRide } from "./traffic/TaxiRide.tsx";
import { CITY_CLOCK } from "./shaders.ts";
import { CityTransit } from "./traffic/CityTransit.tsx";
import { ParkedCars } from "./traffic/ParkedCars.tsx";
import { Traffic } from "./traffic/Traffic.tsx";
import { PlayerCar } from "./traffic/PlayerCar.tsx";
import {
  collectDynamicSolids,
  parkedCarSolids,
  setPlayerParkedCar,
} from "./traffic/carSolidStore.ts";
import { AvenueWear } from "./buildings/AvenueWear.tsx";
import { GasStations } from "./traffic/GasStations.tsx";
import { AssetBoundary } from "../rooms/shared/AssetBoundary.tsx";
import { bodyOfCar, type BodyKey } from "../../game/driving/bodies.ts";
import { ROAD_HEIGHT } from "../../game/city/buildings/ground.ts";
import type { ParkedCar } from "../../game/city/traffic/drive.ts";
import { driving } from "../world/driving.ts";
import { isMesh } from "../world/guards.ts";
import { CITY_SOLIDS } from "../../game/city/citySolids.ts";
import { PARKED_CAR_SOLIDS } from "../../game/city/traffic/carSolids.ts";
import {
  CITY_ALL_SEATS,
  seatBackingSolidOf,
} from "../../game/city/citySeats.ts";
import { groundHeightAt } from "../../game/city/buildings/ground.ts";
import { seatSolidsOf } from "../../game/seatSolids.ts";
import { stepWalker3D } from "../../game/walker3d.ts";
import { setCityStaticData, type CityStaticData } from "./cityStaticStore.ts";

// What the city publishes to the static store (cityStaticStore.ts) so the
// player controller and seats can collide and sit without importing city data.
// Built once at module load: solids never change, parked cars are read live.
const CITY_STATIC_DATA: CityStaticData = {
  statics: [
    ...CITY_SOLIDS.map((s) => (s.role === "seat" ? seatBackingSolidOf(s) : s)),
    ...seatSolidsOf(CITY_ALL_SEATS, groundHeightAt),
    ...PARKED_CAR_SOLIDS,
  ],
  seats: CITY_ALL_SEATS,
  seatById: new Map(CITY_ALL_SEATS.map((s) => [s.id, s])),
  groundHeightAt,
  collectDynamics: collectDynamicSolids,
  parkedSolids: parkedCarSolids,
  step3D: stepWalker3D,
};

// Lazy so the HDRI loaders and the material-detail pass load only when used.
const CityHdri = lazy(() => import("./weather/CityHdri.tsx"));
const CityMaterialDetail = lazy(
  () => import("./buildings/CityMaterialDetail.tsx"),
);

// Switch Three's fog to height fog before any city material compiles.
installHeightFog();

// The sun disc: a sphere whose alpha is a soft rim glow (strongest where the
// surface faces the camera), the emitter the GodRays pass samples.
const SUN_DISC_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const SUN_DISC_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    float rim = max(0.0, dot(normalize(vNormalView), normalize(vViewPos)));
    float glow = pow(rim, 1.6);
    gl_FragColor = vec4(uColor, glow * uOpacity);
  }
`;

/**
 * An invisible-to-picking sun disc 390 m from the camera along the sun
 * direction, shown only when `sunShaftsLook` says shafts are active. It also
 * mirrors the daylight props into `sunShaftsLive` for the post-processing pass.
 */
function SunShaftEmitter({
  sun,
  golden,
  rain,
  storm,
  sunDirection,
}: {
  sun: number;
  golden: number;
  rain: number;
  storm: boolean;
  sunDirection: readonly [number, number, number];
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color("#ffe4b5") },
      uOpacity: { value: 0.7 },
    }),
    [],
  );
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: SUN_DISC_VERT,
        fragmentShader: SUN_DISC_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [uniforms],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    sunMeshStore.set({ sunMesh: meshRef.current });
    return () => {
      sunMeshStore.set({ sunMesh: null });
    };
  }, []);
  useEffect(() => {
    sunShaftsLive.sun = sun;
    sunShaftsLive.golden = golden;
    sunShaftsLive.rain = rain;
    sunShaftsLive.storm = storm;
    sunShaftsLive.sunDirection = sunDirection;
  }, [sun, golden, rain, storm, sunDirection]);
  const look = useMemo(() => createSunShaftsLook(), []);
  const lookParams = useMemo(
    () => ({ sun: 0, golden: 0, rain: 0, storm: false, alignment: 1 }),
    [],
  );
  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    lookParams.sun = sun;
    lookParams.golden = golden;
    lookParams.rain = rain;
    lookParams.storm = storm;
    sunShaftsLook(lookParams, look);
    mesh.visible = look.active;
    if (!look.active) return;
    mesh.position.set(
      camera.position.x + sunDirection[0] * 390,
      camera.position.y + sunDirection[1] * 390,
      camera.position.z + sunDirection[2] * 390,
    );
    uniforms.uColor.value.setRGB(look.tint[0], look.tint[1], look.tint[2]);
    uniforms.uOpacity.value =
      Math.min(0.85, 0.45 + 0.4 * sun) * (1 - 0.75 * rain);
  });
  return (
    <mesh
      ref={meshRef}
      material={material}
      frustumCulled={false}
      renderOrder={-1}
      raycast={() => {}}
    >
      <sphereGeometry args={[15, 16, 12]} />
    </mesh>
  );
}

/** `?bays=0` selects the skyline level of architectural detail. */
const NO_BAYS = new URLSearchParams(location.search).get("bays") === "0";

// Enough for the busiest view of the whole city, so meshes never reallocate.
const WHOLE_CITY = planCity(ALL_CELLS, 0, [0, 0]);
// Per-kind instance capacity: the whole city's count, floored at 1 (a zero
// capacity InstancedMesh is invalid).
const capacity = (kind: Kind): number =>
  Math.max(1, WHOLE_CITY.instances[kind].length);

/** How far a lightning flash lifts the hemisphere light over its steady
 * level (hemisphere intensity runs about 0.2 to 1.6). */
const LIGHTNING_BOOST = 2.2;
/** The share of a sign light's full power it keeps as a flickering emergency
 * light at the bottom of a blackout (flicker scales it 0.4 to 1). */
const EMERGENCY_SHARE = 0.55;

/**
 * The city around the player. The plan for the cells within VIEW_RADIUS
 * (160 m, game/city/tuning.ts) of her is written into one mesh per kind. The loaded set is rebuilt only after the player
 * has moved RELOAD_DISTANCE, so most frames do no work at all. Between
 * rebuilds the only motion is the shared clock in the shaders.
 */
export function CityScene({
  player,
  onPick,
  car,
  onPark,
  renderRoom,
}: {
  player: Player;
  onPick: PickHandler;
  car: ParkedCar;
  onPark: (car: ParkedCar) => void;
  /** A room's own scene contents, for the walk-in venues drawn inside
   * their storefronts (World resolves it through its SCENES). */
  renderRoom: (venue: RoomId) => ReactNode;
}) {
  const activeDressings = useDressings();
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  // the other rooms keep the world camera's close near plane
  useEffect(
    () => () => {
      camera.near = NEAR_MIN;
      camera.updateProjectionMatrix();
    },
    [camera],
  );
  const dressingNames = activeDressings.join(",");
  useEffect(() => {
    canvas.dataset.dressings = dressingNames;
    return () => {
      delete canvas.dataset.dressings;
    };
  }, [canvas, dressingNames]);
  const tier = useDetail();
  const indoorLow = useIndoorWalkIn(tier === "low") !== null;
  const {
    tier: quality,
    distance,
    reflections,
    shadows,
    post,
    shafts,
  } = useGraphics();
  const realistic = quality === "ultra";
  const far = DRAW_FAR[distance];
  const reduced = useReducedMotion();
  // the key light is the World's; these are the city's real lights
  const lightCount = tier !== "low" ? POINT_LIGHTS.high : POINT_LIGHTS.low;
  const atlas = useMemo(() => createLabelAtlas(), []);
  const meshes = useMemo(() => createKindMeshes(capacity, atlas), [atlas]);
  // the ground between the surfaces: worn concrete, patchy at long range
  const groundMaterial = useMemo(
    () =>
      wetSurface(
        worldMapped(
          new THREE.MeshStandardMaterial({
            ...groundMaps("concrete_pavement"),
            color: "#8c8782",
            roughness: 0.95,
          }),
          0.3,
          false,
          0.5,
        ),
        {
          puddleThreshold: 0.66,
          dampDarken: 0.22,
          puddleDarken: 0.16,
          dampRoughness: 0.38,
          puddleRoughness: 0.06,
          neonGain: 0.32,
        },
      ),
    [],
  );
  useEffect(() => () => groundMaterial.dispose(), [groundMaterial]);
  // Register static city solids/seats when CityScene mounts and clear on exit.
  useEffect(() => {
    setCityStaticData(CITY_STATIC_DATA);
    return () => {
      setWalkInVenue(null);
      setCityOverview(false);
      setPlayerParkedCar(null);
      setCityStaticData(null);
    };
  }, []);
  // Cached scalar state for zero-allocation updates to carSolidStore.
  const parkedSolidRef = useRef<{
    active: boolean;
    x: number;
    z: number;
    yaw: number;
    body: BodyKey;
    baseY: number;
  }>({
    active: false,
    x: 0,
    z: 0,
    yaw: 0,
    body: "sedan",
    baseY: ROAD_HEIGHT,
  });
  useEffect(() => {
    for (const kind of KINDS) meshes[kind].receiveShadow = true;
    return () => {
      disposeKindMeshes(meshes);
      atlas.dispose();
    };
  }, [atlas, meshes]);
  useEffect(() => {
    CITY_CLOCK.uMotion.value = reduced ? 0 : 1;
  }, [reduced]);
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  // each real light's full-power intensity (0: no sign there), the signs they
  // sit at, and the grid's power, read by the blackout cue below
  const lightBase = useRef<number[]>([]);
  const lightSigns = useRef<readonly { color: string }[]>([]);
  const powerNow = useRef(1);
  const loadedAt = useRef<Vec2 | null>(null);
  const wearsBays = useRef(false);

  // day and night (daylight.ts): sky, fog, sun and hemisphere follow the
  // hour; neon, signs, lit windows and the walls' night glow dim by day
  const day = useDaylight();
  const afterDark = day.neon > 0.5;
  // true while the daytime panorama is loaded and lighting the city; the
  // hemisphere dims only then, so a loading or failed panorama leaves it full
  const [hdriReady, setHdriReady] = useState(false);
  const hdriLit = hdriReady && !afterDark;
  const { rain, quiet, kind, storm } = useCityWeather();
  const isStorm = kind === "storm";
  const stormAmt = isStorm ? rain : 0;
  // the grid: 1, less in a blackout; scales only lit things (lights, windows)
  const power = useCityPower();
  useEffect(
    () =>
      setWetWeather(
        Math.max(kind === "snow" ? 0 : rain, realistic ? day.neon * 0.42 : 0),
        Math.max(day.neon, stormAmt * 0.45),
        stormAmt,
      ),
    [rain, kind, day.neon, realistic, stormAmt],
  );
  const background = useMemo(() => new THREE.Color(), []);
  // the grid changed: tint the lights emergency blue-white while it is down,
  // and back to their signs' colors when it returns
  useEffect(() => {
    powerNow.current = power;
    lights.current.forEach((light, i) => {
      if (!light) return;
      light.intensity = (lightBase.current[i] ?? 0) * power;
      const sign = lightSigns.current[i];
      if (power < 1) light.color.setRGB(0.62, 0.8, 1);
      else if (sign) light.color.set(sign.color);
    });
  }, [power]);
  const fog = useRef<THREE.FogExp2>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const sunDir = useRef(new THREE.Vector3(0.5, 0.7, -0.2));
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  // the shadow box rides with the player: the sun sits 200 m out along its
  // direction from her, aimed back at her
  useFrame(() => {
    const l = sun.current;
    if (!l) return;
    const { x, z } = player.pos;
    const d = sunDir.current;
    l.position.set(x + d.x * 200, d.y * 200, z + d.z * 200);
    sunTarget.position.set(x, 0, z);
    sunTarget.updateMatrixWorld();
    l.target = sunTarget;
  });
  const hemi = useRef<THREE.HemisphereLight>(null);
  // the hemisphere's steady intensity, which lightning flashes ride on top of
  const hemiBase = useRef(0);
  const stormNow = useRef(0);
  useEffect(() => {
    stormNow.current = storm;
    // the storm is over: drop the last flash back to the steady light
    if (storm === 0) {
      if (hemi.current) hemi.current.intensity = hemiBase.current;
      SKY_UNIFORMS.uLightning.value = 0;
      setWetLightning(0);
    }
  }, [storm]);
  const night = useRef(day.neon);
  useEffect(() => {
    const litNeon = Math.max(day.neon, stormAmt * 0.42);
    night.current = litNeon;
    SKY_UNIFORMS.uStorm.value = stormAmt;
    // the signs' lights follow planned presence, not prior intensity, so a
    // storm beginning while stationary still brings signs online
    updateSignLights(
      lights.current,
      lightSigns.current,
      lightBase.current,
      litNeon,
      powerNow.current,
    );
    const bgTint = stormTint(day.horizon, STORM_FOG_COLOR, stormAmt * 0.92);
    background.setRGB(bgTint[0], bgTint[1], bgTint[2]);
    if (fog.current) {
      const fogTint = stormTint(day.fog, STORM_FOG_COLOR, stormAmt * 0.88);
      fog.current.color.setRGB(fogTint[0], fogTint[1], fogTint[2]);
      fog.current.density = cityFogDensity({
        sun: day.sun,
        rain,
        storm: isStorm,
        far,
      });
    }
    if (sun.current) {
      // celestial directional light: sun by day, reused as cool moonlight at
      // night (#16) to avoid shader recompile hitches while keeping the light slot useful
      const wSun = SUN_NOON_INTENSITY * day.sun;
      const wMoon = 0.1 * day.moon;
      const total = wSun + wMoon;
      if (total > 0) {
        const dx =
          (day.sunDirection[0] * wSun + day.moonDirection[0] * wMoon) / total;
        const dy =
          (day.sunDirection[1] * wSun + day.moonDirection[1] * wMoon) / total;
        const dz =
          (day.sunDirection[2] * wSun + day.moonDirection[2] * wMoon) / total;
        const dLen = Math.hypot(dx, dy, dz) || 1;
        sunDir.current.set(dx / dLen, dy / dLen, dz / dLen);
        sun.current.position.set(
          (dx / dLen) * 120,
          (dy / dLen) * 120,
          (dz / dLen) * 120,
        );

        const sunR = 1;
        const sunG = 0.95 - 0.25 * day.golden;
        const sunB = 0.86 - 0.45 * day.golden;
        // cool pale silver-blue moonlight
        const moonR = 0.66;
        const moonG = 0.76;
        const moonB = 1.0;

        const sW = wSun / total;
        const mW = wMoon / total;
        const baseSun = [
          sunR * sW + moonR * mW,
          sunG * sW + moonG * mW,
          sunB * sW + moonB * mW,
        ] as const;
        const tintedSun = stormTint(baseSun, STORM_SUN_COLOR, stormAmt);
        sun.current.color.setRGB(tintedSun[0], tintedSun[1], tintedSun[2]);
        sun.current.intensity = wSun * stormSunFactor(rain, isStorm) + wMoon;
      }
    }
    if (hemi.current) {
      const hSky = stormTint(day.hemiSky, STORM_HEMI_SKY, stormAmt);
      const hGround = stormTint(day.hemiGround, STORM_HEMI_GROUND, stormAmt);
      hemi.current.color.setRGB(hSky[0], hSky[1], hSky[2]);
      hemi.current.groundColor.setRGB(hGround[0], hGround[1], hGround[2]);
      // the daytime panorama carries the sky light, so the flat hemisphere
      // keeps only its hourly tint (hemiShareWithHdri)
      const share = hdriLit ? hemiShareWithHdri(day.neon) : 1;
      hemiBase.current = day.hemi * share * stormHemiFactor(rain, stormAmt);
      hemi.current.intensity = hemiBase.current;
    }
    dimForDay(meshes, litNeon, power);
  }, [day, rain, isStorm, stormAmt, background, meshes, far, hdriLit, power]);

  // Everything streamed into the city casts and receives the sun's shadow:
  // dolls, cars, trees, furniture and the El, as they mount (found by a scene
  // sweep every 90 frames, skipped on the low tier). Surfaces only receive, and
  // the sky, sea and land planes stay out of the shadow pass.
  const shadowSweep = useRef(0);
  const scene = useThree((state) => state.scene);
  const surfaces = useMemo(
    () => new Set<THREE.Object3D>(Object.values(meshes)),
    [meshes],
  );
  useFrame(() => {
    if (tier === "low" || shadowSweep.current++ % 90 !== 0) return;
    scene.traverse((o) => {
      if (!isMesh(o) || surfaces.has(o) || o.castShadow) return;
      const radius = o.geometry.boundingSphere?.radius ?? 0;
      if (radius > 250 || o.name === "city-ground") return;
      o.castShadow = true;
      o.receiveShadow = true;
    });
  });
  useFrame(({ gl, clock, camera }) => {
    CITY_CLOCK.uTime.value = clock.elapsedTime;
    const x = player.pos.x;
    const z = player.pos.z;
    const last = loadedAt.current;
    // pulled out to the overview, the plan drops the bays (budget.ts)
    const away = Math.hypot(
      camera.position.x - x,
      camera.position.y - player.pos.y,
      camera.position.z - z,
    );
    const bays = !NO_BAYS && baysWanted(away, wearsBays.current);
    // pulled out, the near plane follows, so the depth buffer can tell the
    // asphalt from the ground under it (nearPlane.ts)
    const near = nearPlaneFor(away);
    if (near !== camera.near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    if (
      !last ||
      bays !== wearsBays.current ||
      Math.hypot(x - last[0], z - last[1]) > RELOAD_DISTANCE
    ) {
      wearsBays.current = bays;
      const at: Vec2 = [x, z];
      loadedAt.current = at;
      // shortcut: planCity allocates a fresh plan on each 16 m reload, not per frame; stream into pooled buffers if reloads show up in a profile
      // the same plan the low-tier budget test prices (budget.ts)
      const plan = planView(at, tier, bays);
      for (const kind of KINDS)
        writeKind(meshes[kind], kind, plan.instances[kind]);
      cityTrees.set({ spots: plan.trees, at });
      cityFurniture.set({ spots: plan.furniture, at, overview: !bays });
      setCityOverview(!bays);
      cityReal.set({ at });
      cityStreet.set({ pieces: plan.street });
      setWetSigns(plan.lights);
      lights.current.forEach((light, i) => {
        if (!light) return;
        const sign = plan.lights[i];
        // the signs' real lights fade out by day with the neon
        lightBase.current[i] = sign ? LIGHT_INTENSITY * night.current : 0;
        light.intensity = lightBase.current[i] * powerNow.current;
        if (sign) {
          light.position.set(sign.x, sign.y, sign.z);
          if (powerNow.current >= 1) light.color.set(sign.color);
        }
      });
      lightSigns.current = plan.lights;
    }
    // a thunderstorm: lightning pulses the hemisphere light, clouds and wet
    // puddles (no new lights); reduced motion keeps steady dark storm light
    if (stormNow.current > 0 && hemi.current) {
      const flash = reduced ? 0 : lightningAt(stormClock());
      const level = flash * stormNow.current;
      hemi.current.intensity = hemiBase.current + LIGHTNING_BOOST * level;
      SKY_UNIFORMS.uLightning.value = level;
      setWetLightning(level);
    }
    // a blackout: the sign lights sag with the grid and the few that stay
    // lit run as flickering blue-white emergency lights (still the same real
    // lights, so the budget holds); reduced motion makes them steady
    if (powerNow.current < 1) {
      const sag = 1 - powerNow.current;
      const now = wallSeconds();
      const rig = lights.current;
      for (let i = 0; i < rig.length; i++) {
        const light = rig[i];
        if (!light) continue;
        const flicker = reduced ? 0.8 : emergencyFlicker(now + i * 0.37);
        light.intensity =
          (lightBase.current[i] ?? 0) *
          (powerNow.current + sag * EMERGENCY_SHARE * flicker);
      }
    }
    // read by tests; World records the draw counts for every room
    const dom = gl.domElement.dataset;
    // Sync the player's own parked car into carSolidStore; clear while driving.
    const carBody = bodyOfCar(car.id);
    const carActive = !driving.session && carBody !== null;
    const carX = car.at[0];
    const carZ = car.at[1];
    // PlayerCar uses walk/OBB yaw (0 = +z); carTierSolids expects traffic yaw (0 = +x).
    const carYaw = car.yaw - Math.PI / 2;
    const lastCar = parkedSolidRef.current;
    if (
      carActive !== lastCar.active ||
      (carActive &&
        carBody !== null &&
        (carX !== lastCar.x ||
          carZ !== lastCar.z ||
          carYaw !== lastCar.yaw ||
          carBody !== lastCar.body))
    ) {
      lastCar.active = carActive;
      if (carActive && carBody !== null) {
        lastCar.x = carX;
        lastCar.z = carZ;
        lastCar.yaw = carYaw;
        lastCar.body = carBody;
        lastCar.baseY = ROAD_HEIGHT;
        setPlayerParkedCar(lastCar);
      } else {
        setPlayerParkedCar(null);
      }
    }
    // an attribute write marks the canvas dirty for style work: skip it when
    // she stands still
    const px = x.toFixed(2);
    const pz = z.toFixed(2);
    if (dom.playerX !== px) dom.playerX = px;
    if (dom.playerZ !== pz) dom.playerZ = pz;
    setNeighborhood(neighborhoodAt([x, z]));
    setInPark(inPark(x, z));
    const venue = walkInVenueAt(x, z);
    setWalkInVenue(venue);
    // tests read which storefront she is inside (data-walk-in)
    if (dom.walkIn !== (venue ?? "")) dom.walkIn = venue ?? "";
  });

  // a drag orbits the camera; only a click walks the player
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    onPick([e.point.x, e.point.z]);
  };

  return (
    <>
      <primitive attach="background" object={background} />
      <fogExp2 ref={fog} attach="fog" args={["#1a0d30", 0.004]} />
      {post && shafts && day.sun > 0.03 && (
        <SunShaftEmitter
          sun={day.sun}
          golden={day.golden}
          rain={kind === "snow" ? 0 : rain}
          storm={kind === "storm"}
          sunDirection={day.sunDirection}
        />
      )}
      {/* the celestial light: sun by day, moonlight by night */}
      <directionalLight
        ref={sun}
        position={[60, 80, -20]}
        color="#fff2dc"
        intensity={0}
        castShadow={tier !== "low"}
        // the shadow box is 180 m square around the light target (meters);
        // the bias values trade acne against peter-panning on thin walls
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-90}
        shadow-camera-right={90}
        shadow-camera-top={90}
        shadow-camera-bottom={-90}
        shadow-camera-near={1}
        shadow-camera-far={500}
        shadow-bias={-0.0008}
        shadow-normalBias={0.3}
      />
      <primitive object={sunTarget} />
      {/* A failed panorama leaves the city with its regular lights and glass. */}
      {tier !== "low" && (
        <AssetBoundary key={afterDark ? "night" : "day"}>
          <Suspense fallback={null}>
            <CityHdri
              night={afterDark}
              sun={day.sun}
              storm={stormAmt}
              backdrop={day.sun >= 0.75 && stormAmt < 0.05}
              onReady={setHdriReady}
              glass={realistic && reflections ? meshes : undefined}
            />
          </Suspense>
        </AssetBoundary>
      )}
      {realistic && (
        <Suspense fallback={null}>
          <CityMaterialDetail meshes={meshes} ground={groundMaterial} />
        </Suspense>
      )}
      {/* the panorama backs the city in full daylight; dawn, dusk, night and
          storms keep the shader dome */}
      {(day.sun < 0.75 || tier === "low" || stormAmt > 0) && (
        <CitySky night={day.neon} storm={stormAmt} />
      )}
      {tier !== "low" && !reduced && (
        <DustMotes
          sun={day.sun}
          golden={day.golden}
          rain={kind === "snow" ? 0 : rain}
          storm={isStorm}
        />
      )}
      {rain > 0 && !reduced && (
        <Rain
          amount={rain}
          low={tier === "low"}
          night={day.neon}
          snow={kind === "snow"}
          storm={stormAmt}
        />
      )}
      <StormAudio rain={kind === "snow" ? 0 : rain} storm={stormAmt} />
      {/* sky and ground fill; its intensity is set from the daylight each tick */}
      <hemisphereLight ref={hemi} args={["#8fa6ff", "#2a1038", 1.6]} />
      {/* the city's real point lights, moved to the nearest signs on reload */}
      {Array.from({ length: lightCount }, (_, i) => (
        <pointLight
          key={i}
          ref={(light) => {
            lights.current[i] = light;
          }}
          distance={LIGHT_DISTANCE}
          decay={2}
          intensity={0}
        />
      ))}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[
          (CITY_LAND.x0 + CITY_LAND.x1) / 2,
          -0.01,
          (CITY_LAND.z0 + CITY_LAND.z1) / 2,
        ]}
        onClick={click}
        name="city-ground"
        receiveShadow={shadows || tier !== "low"}
      >
        {/* the city's land up to the waterline; the Ocean takes over past it
            and the Outskirts' grass around it (a dark plane that ran on to
            the horizon showed as a wall across the Uptown park's skyline) */}
        <planeGeometry
          args={[CITY_LAND.x1 - CITY_LAND.x0, CITY_LAND.z1 - CITY_LAND.z0]}
        />
        <primitive object={groundMaterial} attach="material" />
      </mesh>
      <Outskirts />
      <Ocean />
      <Fishing player={player} spot="boardwalk" />
      {/* the horizon's ships, far twins, riding the swell past the surf */}
      {/* indoorLow: inside a walk-in on the low tier, far detail is hidden */}
      <group visible={!indoorLow}>
        <Suspense fallback={null}>
          <Fleet
            fleet={CITY_FLEET}
            waterY={-0.05}
            night={day.neon}
            power={power}
            far
          />
        </Suspense>
      </group>
      <BeachLife player={player} />
      <VolleyCourt spot={BEACH_COURT} prize="volleyball" player={player} />
      <Fireworks />
      <Parade />
      <Heist />
      <Chase />
      <CrowdEvents />
      <PopUpEvents />
      <GridEvents />
      <PlayerPursuit player={player} />
      <CourierMarkers />
      <SquareLife player={player} />
      <Parols />
      {/* the plan's instanced and baked kinds; a click walks the player there */}
      {KINDS.map((kind) => (
        <primitive key={kind} object={meshes[kind]} onClick={click} />
      ))}
      <Suspense fallback={null}>
        <CityTransit player={player} />
        <StreetFood player={player} />
        <StreetDealer player={player} />
        <TaxiRide player={player} />
        <Traffic player={player} quiet={quiet} />
      </Suspense>
      {/* Load parked scenery and the player car together so no unseen parked
          car can block driving while its models download. */}
      <Suspense fallback={null}>
        <ParkedCars player={player} />
        <PlayerCar player={player} parked={car} onPark={onPark} />
      </Suspense>
      <GasStations player={player} />
      <CityFinds player={player} />
      <UrbanLegendClues player={player} onPick={onPick} />
      <Pedestrians player={player} />
      <group visible={!indoorLow}>
        <ChatGroups player={player} />
      </group>
      <SidewalkTrips player={player} />
      <CarHits player={player} />
      <Suspense fallback={null}>
        <CityTrees autumn={activeDressings.includes("autumn")} />
        <CityFurniture summer={activeDressings.includes("summer")} />
        <CityPark />
        <QueueCrowd />
        <group visible={!indoorLow}>
          <SeasonalDressing active={activeDressings} />
        </group>
        <BoardwalkFerris />
        <group visible={!indoorLow}>
          <ParkButterflies player={player} />
          <DogPark player={player} />
        </group>
        <FarmersMarket player={player} />
        <group visible={!indoorLow}>
          <BandShell player={player} />
        </group>
        <StreetPieces />
        <ElLineBoundary>
          <ElLine />
        </ElLineBoundary>
      </Suspense>
      <group visible={!indoorLow}>
        <ParkWildlife player={player} />
      </group>
      <FieldGamesCourse player={player} />
      <RealBuildings />
      <WalkInShells />
      <WalkInInteriors player={player} renderRoom={renderRoom} />
      <FacadeCrowns player={player} />
      <StreetSigns />
      <TreePits />
      <CurbRamps />
      <RegulationSigns />
      <Suspense fallback={null}>
        <MeshyStreet player={player} />
        <Wires />
      </Suspense>
      <AvenueWear />
      <ElRide player={player} />
      <NightMarket player={player} />
      <LittleManilaPlaza player={player} />
      <MeshyDecor player={player} />
    </>
  );
}
