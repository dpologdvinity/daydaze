// The Roller Rink room: an LED floor with a mirror ball, DJ, skate rental and
// skaters; wearing skates is handled in `src/client/world/skates.ts`. Layout
// (floor bounds, the oval `RINK`, counter, DJ, snack bar, arcade) is
// `src/game/venues/outdoors/rollerRink.ts`; the static fit-out is
// `./rollerrink/build.ts`. Frame: x east, z south; the DJ and the sign are at
// the north, the benches and the oval's two entry gaps at the south, the
// rental counter and cubbies on the west wall, the snack bar and arcade on
// the east.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { DialogueContext } from "../../../game/dialogue/types.ts";
import type { Look } from "../../../game/avatar/look.ts";
import {
  BENCH_Z,
  COUNTER,
  DJ,
  FLOOR_BOUNDS,
  RENTAL,
  RINK,
  SNACK,
  ARCADE,
} from "../../../game/venues/outdoors/rollerRink.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { useReducedMotion } from "../../motion.ts";
import { setSkates } from "../../world/skates.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { MirrorBall } from "../nightlife/pulse/Decor.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { buildRollerRink, carpetTexture } from "./rollerrink/build.ts";
import { type Beam, Beams } from "../shared/Beams.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { LedFloor } from "../shared/LedFloor.tsx";
import { Batch } from "../shared/batch.ts";
import { plant, poster, stringLights } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

// midnight-painted block, carpeted booth, vinyl benches (shared, never
// disposed)
const BLOCK = surface("concrete_wall_008", {
  scale: 0.4,
  color: "#4a3878",
  roughness: 0.9,
});
const BOOTH = surface("carpet", { scale: 2, color: "#5a4a90" });
const VINYL = surface("leather_white", {
  scale: 2.5,
  color: "#ff4fb3",
  roughness: 0.45,
});
const COUNTER_TOP = surface("terrazzo_tiles", {
  scale: 1.2,
  color: "#d8c8ff",
  roughness: 0.3,
});

/** Retro posters (back and east walls), two strings of bulbs looping from the
 * wall tops to the middle over the rink, and plants by the door, batched into
 * one group. */
function buildDressing() {
  const b = new Batch();
  [-6, -3, 3, 6].forEach((x, i) =>
    poster(
      b,
      { x, y: 2.4, z: FLOOR_BOUNDS.z0 + 0.03 },
      [4, 1, 5, 7][i] ?? 0,
      1,
      1.3,
    ),
  );
  [-4, -1, 2].forEach((z, i) =>
    poster(
      b,
      { x: FLOOR_BOUNDS.x1 - 0.03, y: 2.4, z, ry: -Math.PI / 2 },
      i * 2,
      0.9,
      1.2,
    ),
  );
  for (const [a, c] of [
    [[-10.8, 5.2, -7.8], PINK],
    [[10.8, 5.2, -7.8], CYAN],
  ] as const)
    stringLights(b, a, [0, 5.4, 7.2], 30, c, 0.8);
  plant(b, { x: -4.2, z: 7.1 }, 1.3);
  plant(b, { x: 10.4, z: 7.1 }, 1.3);
  return b.build();
}
import { canvasTex, hdr } from "../shared/materials.ts";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";

/** Neon pink and cyan: signs, bulbs, rail cap, booth edge, portal pads. */
const PINK = "#ff4fb3";
const CYAN = "#4fe3ff";
/** Floor width (x), depth (z), its center z and the wall height, meters. */
const W = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
const D = FLOOR_BOUNDS.z1 - FLOOR_BOUNDS.z0;
const CZ = (FLOOR_BOUNDS.z0 + FLOOR_BOUNDS.z1) / 2;
const HEIGHT = 6;
/** The dialogue context for Roxy. */
const CONTEXT: DialogueContext = {
  venue: "roller-rink",
  neighborhood: "beachside",
};

/** The dancers on the LED square: x, z, and the way each faces (round the center). */
const DANCERS: readonly (readonly [number, number, number])[] = [
  [RINK.x - 1.1, RINK.z + 0.2, Math.PI / 2],
  [RINK.x + 1.1, RINK.z + 0.3, -Math.PI / 2],
  [RINK.x, RINK.z - 0.9, 0],
];

/** Four sweeping spotlights from the walls, aimed at the oval's center. */
const BEAMS: readonly Beam[] = [
  { position: [-7, 5.5, -6], color: PINK, phase: 0 },
  { position: [7, 5.5, -6], color: CYAN, phase: 2 },
  { position: [-7, 5.5, 4.6], color: "#ffd84f", phase: 1 },
  { position: [7, 5.5, 4.6], color: "#b06bff", phase: 3 },
];

// the rink's maple: pale boards with a faint stripe every 4 px (the oval's
// surface; repeats 5 x 3)
const MAPLE = canvasTex(
  256,
  256,
  (ctx) => {
    ctx.fillStyle = "#d8a066";
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = x % 16 ? "rgba(120,60,20,0.1)" : "rgba(255,230,200,0.08)";
      ctx.fillRect(x, 0, 4, 256);
    }
  },
  [5, 3],
);

/** Looks for the four lapping skaters (also reused for the dancers). */
const SKATER_LOOKS: readonly Look[] = [
  {
    skin: "#f3d4c4",
    hairStyle: "pigtails",
    hairColor: "#ff4fb3",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "shorts",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
  },
  {
    skin: "#633c29",
    hairStyle: "afro",
    hairColor: "#1b1014",
    lips: "lips-burgundy-cherry",
    brows: "brows-sculpted-espresso",
    outfit: "flares",
    outfitColor: "#ffb02e",
    shadow: "#ffb02e",
  },
  {
    skin: "#e6b48e",
    hairStyle: "ponytail",
    hairColor: "#f1d78f",
    lips: "lips-nude-pink-gloss",
    brows: "brows-feathered-honey",
    outfit: "baby-tee-mini",
    outfitColor: "#ff2f9a",
    shadow: "#ff2f9a",
  },
  {
    skin: "#94603f",
    hairStyle: "coils",
    hairColor: "#7b4dff",
    lips: "lips-90s-caramel-ombre",
    brows: "brows-fox-snatched",
    outfit: "tracksuit-y2k",
    outfitColor: "#9b5cff",
    shadow: "#7b4dff",
  },
];

/** A fake walk-speed ref the Doll reads, so skaters glide at a fixed pace. */
const GLIDING = { current: { speed: 0.6 } };

/** A skater doing laps, a lane of her own out from the rail: `lane` (0 or 1)
 * steps her in from the rail, `phase` is her starting angle and `pace`
 * radians a second (held still under reduced motion). */
function Skater({
  look,
  lane,
  phase,
  pace,
}: {
  look: Look;
  lane: number;
  phase: number;
  pace: number;
}) {
  const calm = useReducedMotion();
  const ref = useRef<THREE.Group>(null);
  const rx = RINK.rx - 1.2 - lane;
  const rz = RINK.rz - 1 - lane * 0.7;
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    // the angle falls over time, so she circles west-bound from the south:
    // clockwise seen from above with north up (real rinks skate the other
    // way)
    const a = phase - (calm ? 0 : clock.elapsedTime * pace);
    g.position.set(RINK.x + Math.sin(a) * rx, 0.06, RINK.z + Math.cos(a) * rz);
    g.rotation.y = Math.atan2(-Math.cos(a) * rx, Math.sin(a) * rz);
    // a fixed 0.08 rad lean
    g.rotation.z = calm ? 0 : 0.08;
  });
  return (
    <group ref={ref}>
      <Doll
        look={look}
        mood="idle"
        walk={GLIDING}
        seed={Math.round(phase * 97)}
      />
    </group>
  );
}

/** The padded rink wall's arcs as [start angle, length] in radians. The
 * ellipse runs on the angle `a` (x = sin a, z = cos a; 0 is due south), as the
 * skaters' laps do: a short piece on the south side and one long piece round
 * the rest leave two gaps, by the benches, to skate on and off. */
const WALL_ARCS: readonly (readonly [number, number])[] = [
  [-0.2, 0.4],
  [0.6, Math.PI * 2 - 1.2],
];
const PADDING = new THREE.MeshStandardMaterial({
  color: "#6a2f8a",
  roughness: 0.85,
  side: THREE.DoubleSide,
});
const CAP = new THREE.MeshBasicMaterial({
  color: hdr(PINK, 2.4),
  toneMapped: false,
  side: THREE.DoubleSide,
});

/** The padded rink wall: a carpeted 1 m wall round the oval (the `WALL_ARCS`
 * pieces, scaled to the ellipse) with a glowing pink top edge. */
function Rail() {
  return (
    <>
      {WALL_ARCS.map(([start, length]) => (
        <group
          key={start}
          position={[RINK.x, 0, RINK.z]}
          scale={[RINK.rx, 1, RINK.rz]}
        >
          <mesh position-y={0.5} material={PADDING}>
            <cylinderGeometry args={[1, 1, 1, 64, 1, true, start, length]} />
          </mesh>
          <mesh position-y={1.02} material={CAP}>
            <cylinderGeometry
              args={[1.006, 1.006, 0.05, 64, 1, true, start, length]}
            />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** The skate rental: the counter, crates of skates, cubbies on the wall, the
 * sign and Roxy, who puts skates on you when tapped. */
function Rental(): JSX.Element {
  const look: Look = {
    skin: "#c48d68",
    hairStyle: "bob",
    hairColor: "#1b1014",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "baby-tee-mini",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
  };
  return (
    <>
      <mesh
        position={[
          (COUNTER.x0 + COUNTER.x1) / 2,
          0.55,
          (COUNTER.z0 + COUNTER.z1) / 2,
        ]}
      >
        <boxGeometry
          args={[COUNTER.x1 - COUNTER.x0, 1.1, COUNTER.z1 - COUNTER.z0]}
        />
        <primitive object={COUNTER_TOP} attach="material" />
      </mesh>
      <ShopSet
        model="wooden_crate_01"
        width={0.5}
        depth={0.4}
        height={0.3}
        at={[0, 1, 2].map(
          (i) =>
            [
              (COUNTER.x0 + COUNTER.x1) / 2,
              1.1,
              COUNTER.z0 + 0.7 + i * 1.1,
              Math.PI / 2,
            ] as const,
        )}
      />
      {/* cubbies of skates on the wall behind */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh
          key={i}
          position={[
            FLOOR_BOUNDS.x0 + 0.12,
            1.4 + (i % 2) * 0.45,
            COUNTER.z0 + 0.3 + Math.floor(i / 2) * 0.7,
          ]}
        >
          <boxGeometry args={[0.2, 0.18, 0.4]} />
          <meshBasicMaterial
            color={hdr([PINK, CYAN, "#ffd84f", "#7dff6b"][i % 4], 1.2)}
            toneMapped={false}
          />
        </mesh>
      ))}
      <NeonText
        text="Skate Rental"
        color={CYAN}
        font={SCRIPT}
        width={2.4}
        k={3.2}
        position={[FLOOR_BOUNDS.x0 + 0.06, 2.8, (COUNTER.z0 + COUNTER.z1) / 2]}
        rotation-y={Math.PI / 2}
      />
      <TalkingNpc
        name="Roxy"
        role="cashier"
        look={look}
        mood="idle"
        at={[RENTAL[0], 0, RENTAL[1]]}
        rot={Math.PI / 2}
        seed={201}
        greet
        context={CONTEXT}
        onTap={() => setSkates(true)}
      />
    </>
  );
}

/**
 * The Starlite Roller Disco on Beachside: a maple oval inside a glowing
 * rail, an LED square at its heart under the mirror ball, beams sweeping,
 * skaters doing laps to disco, a DJ at the north end, and the rental
 * counter where Roxy hands out skates (or put on your own from the dock).
 * `onPick` is the floor-click handler.
 */
export function RollerRink({ onPick }: { onPick: PickHandler }) {
  const dressing = useMemo(buildDressing, []);
  const fitout = useMemo(buildRollerRink, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const carpet = useMemo(() => carpetTexture(W / 4, D / 4), []);
  useEffect(() => () => carpet.dispose(), [carpet]);
  const stools = useMemo(
    () => [1.4, 2.4, 3.4, 4.4].map((z) => [SNACK.x0 - 0.5, 0, z, 0] as const),
    [],
  );
  return (
    <>
      <color attach="background" args={["#0c0418"]} />
      <fog attach="fog" args={["#1c0a30", 12, 34]} />
      <hemisphereLight args={["#b08cff", "#ff8fb0", 0.6]} />
      <pointLight
        position={[0, 5, -0.6]}
        color={PINK}
        intensity={6}
        distance={16}
      />
      <pointLight
        position={[0, 4, 5]}
        color="#ffd8b0"
        intensity={3}
        distance={10}
      />
      <Beams beams={BEAMS} aim={[RINK.x, RINK.z]} />
      <Floor
        width={W}
        depth={D}
        center={[0, CZ]}
        color="#ffffff"
        map={carpet}
        matte
        roughness={0.95}
        onPick={onPick}
      />
      {/* the maple oval the skaters use, polished a little */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[RINK.x, 0.006, RINK.z]}
        scale={[RINK.rx, RINK.rz, 1]}
        raycast={() => {}}
      >
        <circleGeometry args={[1, 64]} />
        <meshStandardMaterial map={MAPLE} roughness={0.32} metalness={0.05} />
      </mesh>
      <primitive object={fitout} />
      <ShopSet
        model="metal_stool_01"
        width={0.36}
        depth={0.36}
        height={0.7}
        at={stools}
      />
      <PortalPads room={ROOMS["roller-rink"]} color={CYAN} />
      {/* the walls, in midnight with a pink neon band */}
      {[
        [0, HEIGHT / 2, FLOOR_BOUNDS.z0 - 0.1, W, HEIGHT, 0.2],
        [FLOOR_BOUNDS.x0 - 0.1, HEIGHT / 2, CZ, 0.2, HEIGHT, D],
        [FLOOR_BOUNDS.x1 + 0.1, HEIGHT / 2, CZ, 0.2, HEIGHT, D],
      ].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} material={BLOCK}>
          <boxGeometry args={[w, h, d]} />
        </mesh>
      ))}
      <primitive object={dressing} />
      <NeonText
        text="Roller Disco"
        color={PINK}
        font={SCRIPT}
        width={6}
        k={3.8}
        flicker
        position={[0, 4.3, FLOOR_BOUNDS.z0 + 0.06]}
      />
      <Rail />
      <NeonText
        text="ARCADE"
        color={CYAN}
        font={SCRIPT}
        width={1.8}
        k={3.2}
        position={[FLOOR_BOUNDS.x1 - 0.06, 3.2, (ARCADE.z0 + ARCADE.z1) / 2]}
        rotation-y={-Math.PI / 2}
      />
      <NeonText
        text="Snack Bar"
        color="#ffd84f"
        font={SCRIPT}
        width={2}
        k={3.2}
        position={[FLOOR_BOUNDS.x1 - 0.06, 3.4, (SNACK.z0 + SNACK.z1) / 2]}
        rotation-y={-Math.PI / 2}
      />
      <LedFloor
        center={[RINK.x, RINK.z]}
        cols={6}
        rows={4}
        colors={[PINK, CYAN, "#ffd84f", "#b06bff"]}
      />
      <group position={[RINK.x, 1.6, RINK.z - 1.2]}>
        <MirrorBall />
      </group>
      {/* the DJ's booth at the north end */}
      <mesh position={[DJ[0], 0.55, DJ[1]]} material={BOOTH}>
        <boxGeometry args={[2.2, 1.1, 1]} />
      </mesh>
      <mesh position={[DJ[0], 1.12, DJ[1] + 0.51]}>
        <boxGeometry args={[2.2, 0.04, 0.02]} />
        <meshBasicMaterial color={hdr(CYAN, 2.4)} toneMapped={false} />
      </mesh>
      {/* benches along the south wall */}
      {[3.5, 6.5].map((x) => (
        <mesh key={x} position={[x, 0.42, BENCH_Z]} material={VINYL}>
          <boxGeometry args={[1.8, 0.08, 0.42]} />
        </mesh>
      ))}
      <Rental />
      {/* three off the skates, dancing on the LED square to the night's style */}
      {DANCERS.map((d, i) => (
        <group key={i} position={[d[0], 0, d[1]]} rotation-y={d[2]}>
          <CrowdFigure
            look={
              SKATER_LOOKS[(i + 1) % SKATER_LOOKS.length] ?? SKATER_LOOKS[0]
            }
            dance
            floor="roller-rink"
            seed={210 + i}
          />
        </group>
      ))}
      {SKATER_LOOKS.map((look, i) => (
        <Skater
          key={i}
          look={look}
          lane={i % 2}
          phase={i * 1.6}
          pace={0.32 + (i % 3) * 0.05}
        />
      ))}
    </>
  );
}
