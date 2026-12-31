// The amusement park's main rides: Ferris wheel, carousel, the Comet and
// Starlight coasters, drop tower, swing ride, teacups, pirate ship, log flume
// and the Haunted House front. Ride motion comes from the pure helpers in
// src/game/venues/water/amusementPark.ts; a module-level scratch object keeps
// most of useFrame from allocating (`teacupTurns` still returns a small object per frame). The
// player-seat and ride state machine is in `../AmusementPark.tsx`;
// `coasterRiders` is how the scene moves a train under a riding player. Used
// by `../AmusementPark.tsx` and `./Fairground.tsx` (`useStripes`). Meters, room
// space; the rides sit north (-z) of the midway and in the east lot (+x). The
// coaster tube and stripe textures made here are disposed on unmount.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  CAROUSEL_RADIUS,
  COASTER_TRACK,
  CUP_RADIUS,
  FERRIS,
  FLUME_TRACK,
  SPLASH_POOL,
  type TrackRide,
  PIRATE_ARM,
  PIRATE_AT,
  PIRATE_PIVOT,
  STARLIGHT_TRACK,
  SWING_RADIUS,
  SWING_TOP,
  TOWER_BASE,
  TOWER_TOP,
  carouselTurn,
  dropClock,
  dropTowerHeight,
  ferrisPose,
  newPose,
  shipSwing,
  swingTurn,
  teacupTurns,
  trackPose,
  type Track,
} from "../../../../game/venues/water/amusementPark.ts";
import type { Look } from "../../../../game/avatar/look.ts";
import { Scatter } from "../../activities/zoo/Scatter.tsx";
import type { Spot } from "../../../../game/venues/outdoors/zoo.ts";
import { InstancedModel, type PlaceCopy } from "./InstancedModel.tsx";
import { Doll } from "../../../avatar/Doll.tsx";
import { useReducedMotion } from "../../../motion.ts";
import { canvasTex, GOLD, hdr, LACQUER } from "../../shared/materials.ts";
import { MARQUEE, Neon, NeonText } from "../../shared/Neon.tsx";
import { Bulbs } from "./Bulbs.tsx";
import {
  Boxes,
  Copies,
  Segments,
  type Box,
  type Copy,
  type Segment,
} from "./Instanced.tsx";
import {
  COMET,
  FERRIS_FRAME,
  FLUME,
  STARLIGHT,
  type CoasterParts,
  rimBulbs,
  rimLattice,
} from "./models.ts";
import { CAROUSEL_AT, DROP_TOWER_AT, SWING_AT, TEACUPS_AT } from "./layout.ts";

// Dark purple steel for towers, rails and struts.
const STEEL = new THREE.MeshStandardMaterial({
  color: "#2a1d3a",
  metalness: 0.6,
  roughness: 0.4,
});
const TAU = Math.PI * 2;

// Shared materials for the detailed ride parts. Colors come per instance, so
// the materials stay white.
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#e8f6ff",
  metalness: 1,
  roughness: 0.05,
  envMapIntensity: 1.4,
});
const SCALLOP = new THREE.MeshStandardMaterial({ roughness: 0.5 });

// Per-frame scratch, shared by the rides (they run one after another in
// useFrame), so the frame loop allocates nothing.
const scratch = {
  pose: newPose(),
  matrix: new THREE.Matrix4(),
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  scale: new THREE.Vector3(1, 1, 1),
  axis: new THREE.Vector3(0, 1, 0),
};

/** Stripes for awnings and canopies: eight bands alternating `a` and `b`,
 * repeated 4 times round the canopy. Memoized on the two colors. */
export function useStripes(a: string, b: string) {
  const tex = useMemo(
    () =>
      canvasTex(
        256,
        64,
        (ctx) => {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 ? a : b;
            ctx.fillRect(i * 32, 0, 32, 64);
          }
        },
        [4, 1],
      ),
    [a, b],
  );
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

// Gondolas on the Ferris wheel (12, evenly spaced round the rim).
const GONDOLAS = 12;
/** The cabins' pastel tints, in turn round the wheel. */
const GONDOLA_TINTS = ["#ff9ad0", "#9ff0e6", "#ffd68a"];
// Rim radius, its prebuilt lattice and bulbs, and the hub's position.
const RIM_RADIUS = FERRIS.radius;
const RIM_LATTICE = rimLattice(RIM_RADIUS);
const RIM_BULBS = rimBulbs(RIM_RADIUS);
const [HX, HY, HZ] = FERRIS.hub;

/** Riders in a few of the gondolas: which gondola, and who. */
const RIDERS: readonly { gondola: number; look: Look }[] = (
  [
    [2, "#f3d4c4", "pigtails", "#ff4fb3", "baby-tee-mini", "#3fe0d0"],
    [5, "#633c29", "afro", "#1b1014", "jeans", "#ffb02e"],
    [8, "#c48d68", "mid-wavy", "#4a2a1c", "mini", "#ff2f9a"],
    [11, "#e6b48e", "sleek-bob", "#7b4dff", "shorts", "#9b5cff"],
  ] as const
).map(([gondola, skin, hairStyle, hairColor, outfit, outfitColor]) => ({
  gondola,
  look: {
    skin,
    hairStyle,
    hairColor,
    outfit,
    outfitColor,
    lips: "lips-nude-pink-gloss",
    brows: "brows-feathered-honey",
    shadow: "#ffd1f0",
  },
}));

/** A ferris wheel that always turns (one turn per 36 s, a third of that speed
 * under reduced motion). Gondolas stay upright on the rim, four of them with
 * seated riders (`RIDERS`); the player's own ride is posed by the scene. */
export function FerrisWheel() {
  const calm = useReducedMotion();
  const rim = useRef<THREE.Group>(null);
  const riders = useRef<(THREE.Group | null)[]>([]);
  // each gondola hangs on the rim, always upright
  const gondolas = (place: PlaceCopy, elapsed: number) => {
    // one turn every 36 s; calm mode turns at a third of that speed
    const turn = (elapsed / 36) * (calm ? 0.35 : 1);
    if (rim.current) rim.current.rotation.z = turn * TAU;
    const { pose, matrix } = scratch;
    for (let k = 0; k < GONDOLAS; k++) {
      ferrisPose(FERRIS, k / GONDOLAS + turn, pose);
      matrix.makeTranslation(pose.x, pose.y, pose.z);
      place(k, matrix);
    }
    for (let i = 0; i < RIDERS.length; i++) {
      const g = riders.current[i];
      if (!g) continue;
      ferrisPose(FERRIS, RIDERS[i].gondola / GONDOLAS + turn, pose);
      g.position.set(pose.x, pose.y, pose.z);
    }
  };
  return (
    <group>
      <Segments items={FERRIS_FRAME} />
      <mesh position={[HX, HY, HZ]} rotation-x={Math.PI / 2} material={LACQUER}>
        <cylinderGeometry args={[0.5, 0.5, 0.7, 12]} />
      </mesh>
      <mesh
        position={[HX, HY, HZ + 0.36]}
        rotation-x={Math.PI / 2}
        material={GOLD}
      >
        <cylinderGeometry args={[0.2, 0.2, 0.06, 12]} />
      </mesh>
      <group ref={rim} position={[HX, HY, HZ]}>
        <mesh>
          <torusGeometry args={[RIM_RADIUS, 0.07, 6, 64]} />
          <meshBasicMaterial color={hdr("#ff6ac8", 2.2)} toneMapped={false} />
        </mesh>
        <Segments items={RIM_LATTICE} />
        <Bulbs points={RIM_BULBS} radius={0.08} detail={[6, 4]} />
      </group>
      <InstancedModel
        url="/models/fair/cabin.glb"
        count={GONDOLAS}
        tints={GONDOLA_TINTS}
        update={gondolas}
      />
      {RIDERS.map((r, i) => (
        <group
          key={r.gondola}
          ref={(g) => {
            riders.current[i] = g;
          }}
        >
          <Doll look={r.look} mood="sit" seed={281 + i} />
        </group>
      ))}
    </group>
  );
}

// Horses on the carousel ring, and the canopy's bulb ring (24 bulbs, 3.5 m
// out and up at y 3.5).
const CAROUSEL_HORSES = 8;
const CANOPY_BULBS: [number, number, number][] = Array.from(
  { length: 24 },
  (_, i) => {
    const a = (i / 24) * TAU;
    return [Math.cos(a) * 3.5, 3.5, Math.sin(a) * 3.5];
  },
);

// Each horse stands on a ring around the carousel's center, facing along the tangent.
const HORSE_ITEMS: readonly Copy[] = Array.from(
  { length: CAROUSEL_HORSES },
  (_, k): Copy => {
    const a = (k / CAROUSEL_HORSES) * TAU;
    return {
      position: [
        Math.cos(a) * CAROUSEL_RADIUS,
        0,
        Math.sin(a) * CAROUSEL_RADIUS,
      ],
      yaw: -a,
    };
  },
);
/** Ramon Ruiz's carousel horse (CC-BY, credited in docs/assets.md): the model
 * faces along +x, so each is turned a quarter to run along the ring. */
const HORSE_SPOTS: readonly Spot[] = HORSE_ITEMS.map((h) => ({
  x: h.position[0],
  y: 0.24,
  z: h.position[2],
  yaw: (h.yaw ?? 0) + Math.PI / 2,
  sx: 1,
  sy: 1,
  sz: 1,
}));
// Scallops hang from the canopy's lower edge (24 half-spheres, 3.95 m out at
// y 3.4), alternating two stripe colors.
const SCALLOP_GEOMETRY = new THREE.SphereGeometry(
  0.3,
  10,
  5,
  0,
  TAU,
  0,
  Math.PI / 2,
).rotateX(Math.PI);
const SCALLOPS: readonly Copy[] = Array.from({ length: 24 }, (_, i): Copy => {
  const a = (i / 24) * TAU;
  return {
    position: [Math.cos(a) * 3.95, 3.4, Math.sin(a) * 3.95],
    color: i % 2 ? "#fff1c8" : "#ff2f9a",
  };
});

/** The carousel: a striped canopy over a ring of painted horses that turns
 * (the horses ride a group rotated by `carouselTurn`; the canopy stays still). */
export function Carousel() {
  const calm = useReducedMotion();
  const ring = useRef<THREE.Group>(null);
  const stripes = useStripes("#ff2f9a", "#fff1c8");
  useFrame(({ clock }) => {
    if (ring.current)
      ring.current.rotation.y = carouselTurn(clock.elapsedTime, calm);
  });
  return (
    <group position={[CAROUSEL_AT[0], 0, CAROUSEL_AT[1]]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[3.9, 3.9, 0.24, 24]} />
        <meshStandardMaterial color="#3a1450" roughness={0.5} />
      </mesh>
      {/* a mirrored drum at the center and a mirrored skirt round the platform */}
      <mesh position={[0, 0.9, 0]} material={MIRROR}>
        <cylinderGeometry args={[1.1, 1.1, 1.8, 16, 1, true]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={MIRROR}>
        <cylinderGeometry args={[3.85, 3.85, 0.5, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 0.7, 0]} material={LACQUER}>
        <cylinderGeometry args={[0.18, 0.18, 1.4, 8]} />
      </mesh>
      <mesh position={[0, 4.1, 0]}>
        <coneGeometry args={[4, 1.4, 24, 1, true]} />
        <meshStandardMaterial map={stripes} side={THREE.DoubleSide} />
      </mesh>
      <Copies geometry={SCALLOP_GEOMETRY} material={SCALLOP} items={SCALLOPS} />
      <mesh position={[0, 4.9, 0]} material={GOLD}>
        <sphereGeometry args={[0.2, 12, 8]} />
      </mesh>
      <Bulbs points={CANOPY_BULBS} radius={0.09} />
      <group ref={ring}>
        <Scatter url="/models/fair/horse.glb" spots={HORSE_SPOTS} />
      </group>
    </group>
  );
}

// Default meters between coaster cars, and the Comet's three car slots (the
// model brings its own colors, so only the count matters).
const CAR_SPACING = 2.4;
const CAR_COLORS = ["#ffb02e", "#ff2f9a", "#3dff9a"];

/** Meters along each track ride's track of the player's car while she rides
 * it (absent otherwise); `../AmusementPark.tsx` writes it every frame and the
 * train follows it. */
export const coasterRiders: Partial<Record<TrackRide, number>> = {};
// Scratch Euler (YXZ order) for car heading and pitch.
const tilt = new THREE.Euler(0, 0, 0, "YXZ");

/** A coaster: a glowing line of track with a train always running it; while
 * the player rides, its lead car carries her. `id` names the ride in
 * `coasterRiders`; `parts` are the built track pieces; `track` is the pure
 * track used to pose cars; `neon` the glow color; `colors` has one entry per
 * car; `speed` is meters/second normal and calm. Used for the Comet, the
 * Starlight and the log flume. The glowing tube geometry is disposed on unmount. */
function CoasterTrack({
  id,
  parts,
  track,
  neon,
  colors,
  speed,
  carUrl = "/models/fair/coaster-train.glb",
  carScale = 1.2,
  railMaterial = STEEL,
  lift = 0.2,
  spacing = CAR_SPACING,
}: {
  id: TrackRide;
  parts: CoasterParts;
  /** The car or boat model (Kenney's coaster car by default) and its scale. */
  carUrl?: string;
  carScale?: number;
  /** What the "rails" (a trough, for the flume) are made of. */
  railMaterial?: THREE.Material;
  /** Car above the track line. */
  lift?: number;
  /** Meters between cars along the track. */
  spacing?: number;
  track: Track;
  neon: string;
  /** One entry per car (the count; the model brings its own colors). */
  colors: readonly string[];
  /** Meters per second along the loop, and in calm mode. */
  speed: { normal: number; calm: number };
}) {
  const calm = useReducedMotion();
  const line = useMemo(
    () => new THREE.TubeGeometry(parts.curve, 300, 0.07, 5, true),
    [parts],
  );
  useEffect(() => () => line.dispose(), [line]);
  const cars = colors.length;
  const train = (place: PlaceCopy, elapsed: number) => {
    const v = calm ? speed.calm : speed.normal;
    const lead = coasterRiders[id] ?? elapsed * v;
    const { pose, matrix, position, quaternion, scale } = scratch;
    scale.setScalar(carScale);
    for (let k = 0; k < cars; k++) {
      trackPose(track, lead - k * spacing, pose);
      position.set(pose.x, pose.y + lift, pose.z);
      // nose along +z: yaw about y, then nose up or down with the track
      quaternion.setFromEuler(tilt.set(-pose.pitch, pose.yaw, 0));
      matrix.compose(position, quaternion, scale);
      place(k, matrix);
    }
    scale.setScalar(1);
  };
  return (
    <group>
      <mesh geometry={line}>
        <meshBasicMaterial color={hdr(neon, 2)} toneMapped={false} />
      </mesh>
      <mesh geometry={parts.rails} material={railMaterial} />
      <Boxes items={parts.ties} />
      <Segments items={parts.supports} />
      <InstancedModel url={carUrl} count={cars} update={train} />
    </group>
  );
}

/** The Comet: the midway's coaster loop behind the east-side (right-hand)
 * booths. */
export function Coaster() {
  return (
    <CoasterTrack
      id="coaster"
      parts={COMET}
      track={COASTER_TRACK}
      neon="#3fe0d0"
      colors={CAR_COLORS}
      speed={{ normal: 8, calm: 3 }}
    />
  );
}

/** The Starlight: the hyper coaster in the back lot, a five-car train. */
export function Starlight() {
  return (
    <CoasterTrack
      id="starlight"
      parts={STARLIGHT}
      track={STARLIGHT_TRACK}
      neon="#ff2f9a"
      colors={["#9b5cff", "#3fe0d0", "#ff2f9a", "#ffb02e", "#3dff9a"]}
      speed={{ normal: 13, calm: 4 }}
    />
  );
}

// The drop tower's four tapering legs and the ring of light round its top.
const TOWER_LEGS: readonly Segment[] = [
  [-0.9, -0.9],
  [0.9, -0.9],
  [-0.9, 0.9],
  [0.9, 0.9],
].map(([lx, lz]): Segment => ({
  from: [lx, 0, lz],
  to: [lx * 0.6, TOWER_TOP, lz * 0.6],
  radius: 0.08,
}));
const TOWER_RING = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * TAU;
  return new THREE.Vector3(
    Math.cos(a) * 1.1,
    TOWER_TOP + 0.4,
    Math.sin(a) * 1.1,
  );
});

/** A drop tower: the car lifts, pauses, drops, and rests (the height is
 * `dropTowerHeight` between `TOWER_BASE` and `TOWER_TOP`). */
export function DropTower() {
  const calm = useReducedMotion();
  const car = useRef<THREE.Mesh>(null);
  const [x, z] = DROP_TOWER_AT;
  useFrame(({ clock }) => {
    if (car.current) {
      car.current.position.y = dropTowerHeight(
        dropClock(clock.elapsedTime, calm),
        TOWER_BASE,
        TOWER_TOP,
      );
    }
  });
  return (
    <group position={[x, 0, z]}>
      <Segments items={TOWER_LEGS} />
      <Neon points={TOWER_RING} color="#ff6ac8" k={3.5} radius={0.04} closed />
      <mesh ref={car}>
        <boxGeometry args={[1.5, 0.5, 1.5]} />
        <meshStandardMaterial
          color="#3dff9a"
          emissive="#3dff9a"
          emissiveIntensity={0.3}
        />
      </mesh>
    </group>
  );
}

// Chairs on the swing ride.
const SWING_ARMS = 8;

// Each arm is a spoke from the mast, a chain and a chair. Built once in the arm's frame.
const SWING_SEGMENTS: readonly Segment[] = Array.from(
  { length: SWING_ARMS },
  (_, k): Segment[] => {
    const a = (k / SWING_ARMS) * TAU;
    const ex = Math.cos(a) * SWING_RADIUS;
    const ez = Math.sin(a) * SWING_RADIUS;
    return [
      { from: [0, 0, 0], to: [ex, 0, ez], radius: 0.04 },
      { from: [ex, 0, ez], to: [ex, -1.7, ez], radius: 0.02 },
    ];
  },
).flat();
const SWING_CHAIRS: readonly Box[] = Array.from(
  { length: SWING_ARMS },
  (_, k): Box[] => {
    const a = (k / SWING_ARMS) * TAU;
    const cx = Math.cos(a) * SWING_RADIUS;
    const cz = Math.sin(a) * SWING_RADIUS;
    const color = k % 2 ? "#ff2f9a" : "#ffb02e";
    const back = k % 2 ? "#ffb02e" : "#ff2f9a";
    return [
      { position: [cx, -2, cz], size: [0.55, 0.12, 0.55], yaw: -a, color },
      {
        position: [cx + Math.sin(a) * 0.25, -1.65, cz - Math.cos(a) * 0.25],
        size: [0.55, 0.6, 0.1],
        yaw: -a,
        color: back,
      },
    ];
  },
).flat();

/** A swing ride: a turning crown of chairs on chains round a mast. */
export function SwingRide() {
  const calm = useReducedMotion();
  const arms = useRef<THREE.Group>(null);
  const [x, z] = SWING_AT;
  useFrame(({ clock }) => {
    if (arms.current)
      arms.current.rotation.y = swingTurn(clock.elapsedTime, calm);
  });
  return (
    <group position={[x, 0, z]}>
      <Segments
        items={[{ from: [0, 0, 0], to: [0, SWING_TOP, 0], radius: 0.1 }]}
      />
      <mesh position={[0, SWING_TOP + 0.3, 0]} material={LACQUER}>
        <cylinderGeometry args={[0.5, 0.5, 0.6, 12]} />
      </mesh>
      <group ref={arms} position={[0, SWING_TOP, 0]}>
        <Segments items={SWING_SEGMENTS} />
        <Boxes items={SWING_CHAIRS} />
      </group>
    </group>
  );
}

// Teacups on the plate, their colors, and the bulb ring under the canopy.
const CUPS = 5;
const CUP_COLORS = ["#ff6ac8", "#3fe0d0", "#ffb02e", "#3dff9a", "#9b5cff"];
const TEACUP_RIM: [number, number, number][] = Array.from(
  { length: 16 },
  (_, i) => {
    const a = (i / 16) * TAU;
    return [Math.cos(a) * 2.8, 2.9, Math.sin(a) * 2.8];
  },
);

/** Teacups: a platform of cups that spin on their own while the plate turns
 * (`teacupTurns` gives both angles). */
export function Teacups() {
  const calm = useReducedMotion();
  const plate = useRef<THREE.Group>(null);
  const cups = useRef<(THREE.Group | null)[]>([]);
  const stripes = useStripes("#9b5cff", "#fff1c8");
  useFrame(({ clock }) => {
    const turn = teacupTurns(clock.elapsedTime, calm);
    if (plate.current) plate.current.rotation.y = turn.plate;
    for (const g of cups.current) if (g) g.rotation.y = turn.cup;
  });
  const [x, z] = TEACUPS_AT;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[2.9, 2.9, 0.24, 24]} />
        <meshStandardMaterial color="#2b1238" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.5, 0]} material={LACQUER}>
        <cylinderGeometry args={[0.16, 0.16, 2.8, 8]} />
      </mesh>
      <mesh position={[0, 3.1, 0]}>
        <coneGeometry args={[3.1, 1.2, 24, 1, true]} />
        <meshStandardMaterial map={stripes} side={THREE.DoubleSide} />
      </mesh>
      <Bulbs points={TEACUP_RIM} radius={0.08} />
      <group ref={plate}>
        {CUP_COLORS.map((color, k) => {
          const a = (k / CUPS) * TAU;
          return (
            <group
              key={k}
              position={[
                Math.cos(a) * CUP_RADIUS,
                0.3,
                Math.sin(a) * CUP_RADIUS,
              ]}
            >
              <group
                ref={(g) => {
                  cups.current[k] = g;
                }}
              >
                <mesh>
                  <cylinderGeometry args={[0.42, 0.3, 0.45, 12, 1, true]} />
                  <meshStandardMaterial
                    color={color}
                    side={THREE.DoubleSide}
                    roughness={0.4}
                  />
                </mesh>
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}

// The pirate ship, in the swinging frame: the pivot at the origin, the boat's
// keel PIRATE_ARM below, its length along z (bow and stern at +-z).
const SHIP_BOXES: readonly Box[] = [
  // hull: a deep middle and raked bow and stern
  {
    position: [0, -PIRATE_ARM, 0],
    size: [2.2, 1.1, 5.2],
    yaw: 0,
    color: "#7a2f1f",
  },
  {
    position: [0, -PIRATE_ARM + 0.35, 3],
    size: [1.6, 1.2, 1.4],
    yaw: 0,
    color: "#7a2f1f",
  },
  {
    position: [0, -PIRATE_ARM + 0.35, -3],
    size: [1.6, 1.2, 1.4],
    yaw: 0,
    color: "#7a2f1f",
  },
  // gold rail and three benches
  {
    position: [0, -PIRATE_ARM + 0.6, 0],
    size: [2.3, 0.1, 5.3],
    yaw: 0,
    color: "#ffb02e",
  },
  ...[-1.6, 0, 1.6].map((z): Box => ({
    position: [0.4, -PIRATE_ARM + 0.4, z],
    size: [1.2, 0.12, 0.5],
    yaw: 0,
    color: "#3a1450",
  })),
  // the sail on its mast
  {
    position: [0, -PIRATE_ARM + 2.3, 0],
    size: [0.06, 1.8, 2.4],
    yaw: 0,
    color: "#fff1c8",
  },
];
const SHIP_ARMS: readonly Segment[] = [-1.2, 1.2].flatMap((x): Segment[] => [
  { from: [x, 0, 0], to: [x, -PIRATE_ARM + 0.5, 1.8], radius: 0.07 },
  { from: [x, 0, 0], to: [x, -PIRATE_ARM + 0.5, -1.8], radius: 0.07 },
]);
const SHIP_MAST: readonly Segment[] = [
  { from: [0, -PIRATE_ARM, 0], to: [0, -PIRATE_ARM + 3.4, 0], radius: 0.06 },
];
// the A-frame, in the ride's own frame (pivot at PIRATE_PIVOT)
const SHIP_FRAME: readonly Segment[] = [-1.6, 1.6]
  .flatMap((x): Segment[] => [
    { from: [x, 0, -2.8], to: [x, PIRATE_PIVOT, 0], radius: 0.12 },
    { from: [x, 0, 2.8], to: [x, PIRATE_PIVOT, 0], radius: 0.12 },
  ])
  .concat([
    { from: [-1.7, PIRATE_PIVOT, 0], to: [1.7, PIRATE_PIVOT, 0], radius: 0.1 },
  ]);

/** A pirate ship: a boat on two arms swinging like a pendulum about the
 * x axis (`shipSwing`; positive carries the keel toward +z). */
export function PirateShip() {
  const calm = useReducedMotion();
  const boat = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    // positive swing carries the keel towards +z
    if (boat.current)
      boat.current.rotation.x = -shipSwing(clock.elapsedTime, calm);
  });
  return (
    <group position={[PIRATE_AT[0], 0, PIRATE_AT[1]]}>
      <Segments items={SHIP_FRAME} />
      <group ref={boat} position={[0, PIRATE_PIVOT, 0]}>
        <Segments items={SHIP_ARMS} color="#ffb02e" />
        <Segments items={SHIP_MAST} color="#3a1d12" />
        <Boxes items={SHIP_BOXES} />
      </group>
    </group>
  );
}

// The flume's wooden trough and its splash pool water.
const TROUGH = new THREE.MeshStandardMaterial({
  color: "#6b3f2a",
  roughness: 0.8,
  side: THREE.DoubleSide,
});
const WATER = new THREE.MeshStandardMaterial({
  color: "#1fa6c9",
  emissive: "#0b5d7a",
  emissiveIntensity: 0.6,
  roughness: 0.15,
  metalness: 0.1,
});

/** The log flume: a wooden trough of glowing water on towers, logs floating
 * round, and the splash pool at the foot of the chute. */
export function LogFlume() {
  return (
    <group>
      <CoasterTrack
        id="log-flume"
        parts={FLUME}
        track={FLUME_TRACK}
        neon="#5fe3ff"
        colors={["#8a5a36", "#7a4a2a", "#94603a"]}
        speed={{ normal: 6, calm: 2.5 }}
        carUrl="/models/fair/train-log-flume.glb"
        carScale={1.6}
        railMaterial={TROUGH}
        lift={0.05}
        spacing={22}
      />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[SPLASH_POOL.at[0], 0.08, SPLASH_POOL.at[1]]}
        material={WATER}
      >
        <circleGeometry args={[SPLASH_POOL.radius, 32]} />
      </mesh>
    </group>
  );
}

/** The Haunted House in the east lot (at x 25, z -16): a dark manor with lit
 * windows, a pointed roof and its sign over the door on the west face (-x).
 * Its position is hard-coded here, not from the ride data. */
export function HauntedFacade() {
  return (
    <group position={[25, 0, -16]}>
      <mesh position={[0, 3, 0]}>
        <boxGeometry args={[8, 6, 10]} />
        <meshStandardMaterial color="#231a2e" roughness={0.9} />
      </mesh>
      <mesh position={[0, 7.4, 0]} rotation-y={Math.PI / 4}>
        <coneGeometry args={[6.4, 3, 4]} />
        <meshStandardMaterial color="#141018" roughness={0.8} />
      </mesh>
      {[-3, 0, 3].flatMap((z) =>
        [2.2, 4.4].map((y) => (
          <mesh
            key={`${z}-${y}`}
            position={[-4.02, y, z]}
            rotation-y={-Math.PI / 2}
          >
            <planeGeometry args={[1, 1.3]} />
            <meshBasicMaterial
              color={hdr(y > 3 ? "#7a5cff" : "#ffb02e", 1.6)}
              toneMapped={false}
            />
          </mesh>
        )),
      )}
      <mesh position={[-4.02, 1.1, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[1.4, 2.2]} />
        <meshBasicMaterial color="#0a0610" />
      </mesh>
      <NeonText
        text="HAUNTED HOUSE"
        color="#9b5cff"
        font={MARQUEE}
        width={6}
        flicker
        position={[-4.1, 6.4, 0]}
        rotation-y={-Math.PI / 2}
      />
    </group>
  );
}
