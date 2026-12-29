// The Starlight Galleria mall: terrazzo hall, the storefront row with its
// clerks, the balcony and always-running escalators, cinema marquee, food
// court, fountain and shoppers walking laps. Positions come from
// `src/game/venues/outdoors/galleria.ts`; scratch objects keep useFrame
// allocation-free. The static shop fit-out is `./galleria/shop.ts`, the
// shoppers and clerks `./galleria/Npcs.tsx`. Frame: the hall is 28 m wide
// (x -14..14, +x east) and runs from the store wall at z -10 (north) to z 9.6;
// the cinema is on the west wall, the food court on the east.

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Vec3 } from "../../../game/venues/water/amusementPark.ts";
import {
  ATRIUM_BENCHES,
  CINEMA,
  ESCALATORS,
  FLOOR_BOUNDS,
  FOUNTAIN,
  FOUNTAIN_R,
  HALO_PEDESTALS,
  KIOSKS,
  NORTH_Z,
  RUNWAY_ARCH,
  STALL_X,
  STALLS,
  STORE_WIDTH,
  STORES,
  TABLES,
  SEATING_ISLAND,
  WET_FLOOR,
} from "../../../game/venues/outdoors/galleria.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { Bulbs } from "../water/amusementpark/Bulbs.tsx";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { buildGalleriaShop, BALCONY_Y, HEIGHT } from "./galleria/shop.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { GalleriaNpcs } from "./galleria/Npcs.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { FootprintFallback } from "../shared/FootprintFallback.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { Batch } from "../shared/batch.ts";
import { plant, poster, tableSetting } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

/** Hall width (x), depth (z, from the store wall) and center z, in meters. */
const W = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
const D = FLOOR_BOUNDS.z1 - NORTH_Z;
const CZ = (NORTH_Z + FLOOR_BOUNDS.z1) / 2;
/** The Galleria's pink: sign, kiosks, banners and portal pads. */
const PINK = "#ff4fb3";
/** Steps visible on each escalator lane. */
const STEPS = 14;

// Scratch objects reused each frame so the escalator loop allocates nothing.
const scratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(1, 1, 1),
};

// polished terrazzo: pale chips scattered on cream (a seeded generator, so
// the same chips every load); repeats 28 x 20 over the floor
const TERRAZZO = canvasTex(
  256,
  256,
  (ctx) => {
    ctx.fillStyle = "#eee6dc";
    ctx.fillRect(0, 0, 256, 256);
    const chips = ["#c9b8a4", "#9a948c", "#d8b8a8", "#b8c0c0", "#8a8078"];
    let r = 11;
    const rand = () => {
      r = (r * 16807) % 2147483647;
      return r / 2147483647;
    };
    // fine chips: 4 to 12 mm across at a meter a tile
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = chips[i % chips.length];
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
    }
  },
  [28, 20],
);

// cream paint (flat: a plaster texture greys the walls down), white marble
// trim and lacquer in the food court
const PLASTER = new THREE.MeshStandardMaterial({
  color: "#eee6d8",
  roughness: 0.9,
});
const MARBLE = surface("marble_01", {
  scale: 0.6,
  color: "#fff6fa",
  roughness: 0.3,
});
const STALL = surface("wood_veneer", {
  scale: 1.2,
  color: "#8a7aa8",
  roughness: 0.5,
});

/** Big planters between the stores and round the fountain, two mall ads on
 * the west wall, and table settings on the food court tables, batched into
 * one group. */
function buildDressing() {
  const b = new Batch();
  const planter = surface("terrazzo_tiles", { scale: 2, color: "#f4e8f0" });
  for (const store of STORES.slice(1))
    plant(b, { x: store.x - STORE_WIDTH / 2, z: NORTH_Z + 0.75 }, 1.2, planter);
  for (const a of [0.6, 2.2, 4, 5.4]) {
    const r = FOUNTAIN_R + 0.6;
    plant(
      b,
      { x: FOUNTAIN[0] + Math.cos(a) * r, z: FOUNTAIN[1] - Math.sin(a) * r },
      1.0,
      planter,
    );
  }
  plant(b, { x: 13.3, z: 8.6 }, 1.3, planter);
  plant(b, { x: -13.3, z: 8.8 }, 1.3, planter);
  for (const [z, d] of [
    [-1.9, 4],
    [0.6, 6],
  ] as const)
    poster(
      b,
      { x: FLOOR_BOUNDS.x0 - 0.02, y: 2.4, z, ry: Math.PI / 2 },
      d,
      1.1,
      1.5,
      MARBLE,
    );
  for (const [x, z] of TABLES)
    tableSetting(b, { x, y: 0.76, z, ry: Math.PI / 2 });
  return b.build();
}

/** The stores along the north wall: a faint glass pane over each dressed
 * window and fascia (./galleria/shop.ts), and marble piers between stores up
 * to the balcony. */
function Storefronts() {
  return (
    <>
      {STORES.map((store) => (
        <group key={store.id} position={[store.x, 0, NORTH_Z]}>
          <mesh position={[0, 1.6, 0.02]}>
            <planeGeometry args={[STORE_WIDTH - 0.3, 3.2]} />
            <meshStandardMaterial
              color="#cfe8ff"
              transparent
              opacity={0.15}
              roughness={0.05}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
      {/* piers between the stores, up to the balcony */}
      {STORES.slice(1).map((store) => (
        <mesh
          key={store.id}
          position={[store.x - STORE_WIDTH / 2, BALCONY_Y / 2, NORTH_Z]}
          material={MARBLE}
        >
          <boxGeometry args={[0.4, BALCONY_Y, 0.4]} />
        </mesh>
      ))}
    </>
  );
}

/** The balcony over the stores: its marble slab, 2.4 m deep, the width of the
 * hall (the steel-and-glass railing is in ./galleria/shop.ts). */
function Balcony() {
  return (
    <group position={[0, BALCONY_Y, NORTH_Z + 1.2]}>
      <mesh material={MARBLE}>
        <boxGeometry args={[W, 0.3, 2.4]} />
      </mesh>
    </group>
  );
}

/** Two escalators up the west wall, their steps climbing for ever: one lane
 * climbs north to the balcony, the other comes down. The steps are one
 * instanced mesh moved each frame (still under reduced motion). */
function Escalators() {
  const calm = useReducedMotion();
  const ref = useRef<THREE.InstancedMesh>(null);
  // horizontal run (z) of the escalators, in meters
  const run = ESCALATORS.z1 - ESCALATORS.z0;
  const lanes = [ESCALATORS.x0 + 0.5, ESCALATORS.x1 - 0.5];
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = calm ? 0 : clock.elapsedTime * 0.25;
    const { m: mat, q, p, s } = scratch;
    let i = 0;
    for (const [lane, x] of lanes.entries())
      for (let k = 0; k < STEPS; k++) {
        // `along` is 0 at the foot (south end) and 1 at the top; wrapped into
        // 0..1 so steps recycle. One lane climbs north, the other comes down.
        const along = (((k / STEPS + (lane ? -t : t)) % 1) + 1) % 1;
        p.set(x, 0.2 + along * BALCONY_Y, ESCALATORS.z1 - along * run);
        m.setMatrixAt(i++, mat.compose(p, q, s));
      }
    m.instanceMatrix.needsUpdate = true;
  });
  // the rails' tilt: rising toward the north (the +x rotation lowers +z)
  const slope = Math.atan2(BALCONY_Y, run);
  return (
    <>
      {lanes.map((x) => (
        <mesh
          key={x}
          position={[
            x,
            BALCONY_Y / 2 - 0.1,
            (ESCALATORS.z0 + ESCALATORS.z1) / 2,
          ]}
          rotation-x={slope}
        >
          <boxGeometry args={[0.9, 0.2, Math.hypot(run, BALCONY_Y)]} />
          <meshStandardMaterial
            color="#2a2440"
            metalness={0.6}
            roughness={0.4}
          />
        </mesh>
      ))}
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, STEPS * lanes.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[0.8, 0.06, run / STEPS - 0.04]} />
        <meshStandardMaterial color="#c9c9d4" metalness={0.8} roughness={0.3} />
      </instancedMesh>
    </>
  );
}

/** The cinema on the west wall: three poster frames, a marquee of chasing
 * bulbs and the CINEMA 6 sign. */
function Cinema() {
  const posters = useMemo(
    () =>
      ["#ff4fb3", "#4fe3ff", "#ffd84f"].map((c, i) =>
        canvasTex(64, 96, (ctx) => {
          const g = ctx.createLinearGradient(0, 0, 0, 96);
          g.addColorStop(0, "#14051f");
          g.addColorStop(1, c);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 64, 96);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(32, 36 + i * 4, 14, 0, Math.PI * 2);
          ctx.fill();
        }),
      ),
    [],
  );
  const bulbs = useMemo(() => {
    const out: Vec3[] = [];
    for (let z = CINEMA.z0; z <= CINEMA.z1; z += 0.35)
      out.push([FLOOR_BOUNDS.x0 + 0.08, 3.4, z]);
    return out;
  }, []);
  return (
    <group>
      {posters.map((tex, i) => (
        <mesh
          key={i}
          position={[FLOOR_BOUNDS.x0 + 0.06, 1.7, CINEMA.z0 + 1.2 + i * 2]}
          rotation-y={Math.PI / 2}
        >
          <planeGeometry args={[1.1, 1.65]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      ))}
      <Bulbs points={bulbs} colors={["#fff1c8", "#ffd84f"]} radius={0.05} />
      <NeonText
        text="CINEMA 6"
        color="#ffd84f"
        font={MARQUEE}
        width={3}
        k={3.4}
        position={[FLOOR_BOUNDS.x0 + 0.1, 4, (CINEMA.z0 + CINEMA.z1) / 2]}
        rotation-y={Math.PI / 2}
      />
    </group>
  );
}

/** The food court: three stall counters on the east wall under their
 * neon, and three tables with two chairs each in front. */
function FoodCourt() {
  const chairs = useMemo(
    () =>
      TABLES.flatMap(([x, z]) =>
        [-0.75, 0.75].map(
          (dx) => [x + dx, 0, z, dx < 0 ? Math.PI / 2 : -Math.PI / 2] as const,
        ),
      ),
    [],
  );
  return (
    <>
      {STALLS.map((stall) => (
        <group key={stall.venue} position={[STALL_X, 0, stall.z]}>
          <mesh position={[0.4, 0.55, 0]} material={STALL}>
            <boxGeometry args={[1.6, 1.1, 2.8]} />
          </mesh>
          <mesh position={[-0.42, 0.95, 0]}>
            <boxGeometry args={[0.04, 0.1, 2.8]} />
            <meshBasicMaterial
              color={hdr(stall.color, 2.4)}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      {TABLES.map(([x, z]) => (
        <group key={z} position={[x, 0, z]}>
          <mesh position-y={0.74} material={MARBLE}>
            <cylinderGeometry args={[0.4, 0.4, 0.04, 20]} />
          </mesh>
          <mesh position-y={0.37}>
            <cylinderGeometry args={[0.04, 0.2, 0.74, 10]} />
            <meshStandardMaterial color="#2a2440" metalness={0.6} />
          </mesh>
        </group>
      ))}
      <Suspense fallback={null}>
        <PropSet
          model="cafe-chair"
          width={0.48}
          depth={0.48}
          height={0.9}
          at={chairs}
        />
      </Suspense>
      <NeonText
        text="FOOD COURT"
        color="#7dff6b"
        font={MARQUEE}
        width={3.6}
        k={3.4}
        position={[FLOOR_BOUNDS.x1 - 0.1, 4.2, -1.5]}
        rotation-y={-Math.PI / 2}
      />
    </>
  );
}

/** The atrium fountain: a round pool and a column of water lit pink; the
 * jet pulses in height (still under reduced motion). */
function Fountain() {
  const calm = useReducedMotion();
  const jet = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (jet.current && !calm)
      jet.current.scale.y = 1 + Math.sin(clock.elapsedTime * 2.2) * 0.25;
  });
  const [x, z] = FOUNTAIN;
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.3} material={MARBLE}>
        <cylinderGeometry
          args={[FOUNTAIN_R, FOUNTAIN_R + 0.1, 0.6, 32, 1, true]}
        />
      </mesh>
      <mesh position-y={0.45} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[FOUNTAIN_R - 0.1, 32]} />
        <meshStandardMaterial
          color="#2a8ac8"
          emissive="#ff4fb3"
          emissiveIntensity={0.35}
          roughness={0.05}
        />
      </mesh>
      <mesh ref={jet} position-y={1.4}>
        <cylinderGeometry args={[0.08, 0.3, 2, 12, 1, true]} />
        <meshBasicMaterial
          color={hdr("#d8f4ff", 1.6)}
          toneMapped={false}
          transparent
          opacity={0.6}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** The hall: cream walls (north wall behind the stores and the two side
 * walls) and four banners hanging down the height of it, swaying; the
 * skylight roof is part of the fit-out (./galleria/shop.ts). */
function Hall() {
  const calm = useReducedMotion();
  const banners = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const b = banners.current;
    if (!b || calm) return;
    b.children.forEach((c, i) => {
      c.rotation.y = Math.sin(clock.elapsedTime * 0.5 + i) * 0.15;
    });
  });
  const wall = <primitive object={PLASTER} attach="material" />;
  const dressing = useMemo(buildDressing, []);
  return (
    <>
      <primitive object={dressing} />
      <mesh position={[0, HEIGHT / 2, NORTH_Z - 2.1]}>
        <boxGeometry args={[W, HEIGHT, 0.2]} />
        {wall}
      </mesh>
      {[FLOOR_BOUNDS.x0 - 0.1, FLOOR_BOUNDS.x1 + 0.1].map((x) => (
        <mesh key={x} position={[x, HEIGHT / 2, CZ]}>
          <boxGeometry args={[0.2, HEIGHT, D + 2]} />
          {wall}
        </mesh>
      ))}
      <group ref={banners}>
        {[-11, -6.5, 6.5, 11].map((x, i) => (
          <mesh key={x} position={[x, 7.2, -7.6]}>
            <planeGeometry args={[1, 2.2]} />
            <meshBasicMaterial
              color={hdr(["#ff4fb3", "#4fe3ff", "#ffd84f", "#b06bff"][i], 0.9)}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
      <NeonText
        text="Starlight Galleria"
        color={PINK}
        font={SCRIPT}
        width={7}
        k={3.8}
        position={[0, 6.4, NORTH_Z - 1.95]}
      />
    </>
  );
}

/** The atrium's presentation area: the Meshy runway arch standing open to
 * the concourse, a halo pedestal at each front corner. Optional decor: a
 * failed load leaves the hall as it was. Metal is lowered because the hall
 * has no environment map for it to reflect (it would render black). */
function PresentationArea() {
  const [ax, az] = RUNWAY_ARCH.at;
  const pedestals = useMemo(
    () => HALO_PEDESTALS.at.map(([x, z]) => [x, 0, z, 0] as const),
    [],
  );
  // a failed load leaves plain boxes over the blockers, not invisible walls
  return (
    <>
      <AssetBoundary
        fallback={
          <FootprintFallback
            footprints={RUNWAY_ARCH.legs}
            height={2.4}
            color="#cbb8dc"
          />
        }
      >
        <Suspense fallback={null}>
          <Prop
            model="galleria-celestial-runway-backdrop"
            dir={meshyDir("galleria-celestial-runway-backdrop")}
            position={[ax, 0, az]}
            metalness={0.25}
            {...RUNWAY_ARCH.fit}
          />
        </Suspense>
      </AssetBoundary>
      <AssetBoundary
        fallback={
          <FootprintFallback
            footprints={HALO_PEDESTALS.bases}
            height={HALO_PEDESTALS.fit.height}
            color="#2f3550"
          />
        }
      >
        <Suspense fallback={null}>
          <PropSet
            model="galleria-halo-pedestal"
            dir={meshyDir("galleria-halo-pedestal")}
            at={pedestals}
            allParts
            metalness={0.25}
            {...HALO_PEDESTALS.fit}
          />
        </Suspense>
      </AssetBoundary>
    </>
  );
}

/** Two free-standing information kiosks (a counter, a post and a sign
 * board), one pink and one cyan. */
function Furniture() {
  return (
    <>
      {KIOSKS.map(([x, z], i) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position-y={0.5}>
            <boxGeometry args={[1.2, 1, 0.8]} />
            <meshStandardMaterial
              color={i ? "#4fe3ff" : "#ff4fb3"}
              roughness={0.5}
            />
          </mesh>
          <mesh position-y={2.1}>
            <boxGeometry args={[1.5, 0.08, 1.1]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position-y={1.55}>
            <cylinderGeometry args={[0.03, 0.03, 1.1, 6]} />
            <meshStandardMaterial color="#c9c9d4" metalness={0.8} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/**
 * The Starlight Galleria, the big mall on Shore Boulevard: a great hall of
 * terrazzo under a glass roof, five stores along the north wall under their
 * neon (Glitterbox, Gloss & Glow and Curl & Chrome sell; tap the clerks),
 * a balcony over them reached by escalators that never stop, the cinema's
 * marquee on the west wall, the food court on the east, a fountain in the
 * atrium and shoppers doing laps with their bags. `onPick` is the
 * floor-click handler.
 */
export function Galleria({ onPick }: { onPick: PickHandler }) {
  // the static fit-out (windows, fascias, balcony railing, roof), freed on
  // unmount
  const fitout = useMemo(buildGalleriaShop, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const benches = useMemo(() => {
    const ix = (SEATING_ISLAND.x0 + SEATING_ISLAND.x1) / 2;
    const iz = (SEATING_ISLAND.z0 + SEATING_ISLAND.z1) / 2;
    return [
      // round the fountain (yaw half a turn, each bench set on the ring facing
      // it)
      ...ATRIUM_BENCHES.map(([x, z]) => [x, 0, z, Math.PI] as const),
      // the island's two long sides, facing out
      ...[-0.6, 0.6].flatMap(
        (dx) =>
          [
            [ix + dx, 0, iz - 0.75, Math.PI],
            [ix + dx, 0, iz + 0.75, 0],
          ] as const,
      ),
    ];
  }, []);
  return (
    <>
      <color attach="background" args={["#0a0820"]} />
      <fog attach="fog" args={["#1a1430", 20, 44]} />
      <hemisphereLight args={["#fff4fa", "#8a7a9a", 1.1]} />
      <pointLight
        position={[0, 6, -2]}
        color="#fff0f6"
        intensity={6}
        distance={20}
      />
      <pointLight
        position={[0, 5, 6]}
        color="#ffe8d8"
        intensity={4}
        distance={16}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, CZ]}
        color="#ffffff"
        map={TERRAZZO}
        texture={{ id: "marble_tiles", scale: 0.25 }}
        matte
        roughness={0.45}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.galleria} color={PINK} />
      <Hall />
      <primitive object={fitout} />
      <ShopSet
        model="painted_wooden_bench"
        width={1.2}
        depth={0.5}
        height={0.85}
        at={benches}
      />
      <ShopSet
        dir="food"
        model="WetFloorSign_01"
        width={0.4}
        depth={0.3}
        height={0.65}
        at={[[WET_FLOOR[0], 0, WET_FLOOR[1], 0.5]]}
      />
      <Storefronts />
      <Balcony />
      <Escalators />
      <Cinema />
      <FoodCourt />
      <Fountain />
      <Furniture />
      <PresentationArea />
      <GalleriaNpcs />
    </>
  );
}
