// Petal & Stem, the florist on Park Avenue: a whitewashed-brick shop with a
// galvanized bucket of each stem along the side walls, glass-door coolers at
// the back corners, a butcher-block wrapping counter with ribbon and kraft
// paper, dried bunches overhead, and the bouquet you are building standing on
// the counter. The static fit-out is one merged group (florist/build.ts); the
// stems and the downloaded props are drawn instanced. Part of the shops rooms
// (see ./README.md); layout comes from
// src/game/venues/dining/floristShop.ts and the counter draft from
// ./florist/session.ts. Axes: +z is south (the door), the counter is at -z.

import { Suspense, useEffect, useMemo, type JSX } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  BOUNDS,
  BUCKETS,
  CLERK,
  COUNTER_TOP,
  BOUQUET_SPOT,
} from "../../../game/venues/dining/floristShop.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { isMesh } from "../../world/guards.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import {
  BouquetModel,
  StemCluster,
  type Placement,
} from "./florist/BouquetModel.tsx";
import { CounterFan } from "./florist/MeshyDecor.tsx";
import { H, buildFlorist, ceilingMaterial } from "./florist/build.ts";
import { counter } from "./florist/session.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { ShopSet } from "../real/ShopSet.tsx";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters; the room is centered on the origin. */
const W = x1 - x0;
const D = z1 - z0;
/** Height in meters of the high back-wall shelf the vases stand on. */
const SHELF_HIGH = 2;
/** The z where the back-wall shelf boards start, just in front of the wall. */
const BACK = z0 + 0.13;

/** Willa, the florist behind the counter. */
const WILLA: Look = {
  skin: "#c48d68",
  hairStyle: "buns",
  hairColor: "#4a2a1c",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "sundress",
  outfitColor: "#6b7a2a",
  shadow: "#ffd1f0",
};

/**
 * Offsets and tilts for the five stems in each bucket, on a golden-angle-ish
 * spiral (2.4 rad per step) so they fan out; computed once, so the shop looks
 * the same every visit. dx/dz are meters from the bucket center, tilts radians.
 */
const BUCKET_POSES = [0, 1, 2, 3, 4].map((i) => ({
  dx: Math.cos(i * 2.4) * 0.09 * Math.sqrt(i + 1),
  dz: Math.sin(i * 2.4) * 0.09 * Math.sqrt(i + 1),
  tiltX: Math.sin(i * 2.4) * 0.14 * Math.sqrt(i),
  tiltZ: -Math.cos(i * 2.4) * 0.14 * Math.sqrt(i),
}));

/** The merged shop and its one-sided ceiling, rebuilt only on mount. */
function useRoom() {
  const built = useMemo(() => {
    const group = buildFlorist();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 0);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

/** One bucket's worth of a stem (five), standing in its bucket at (x, z); `y` 0.3 m lifts them to the bucket's rim. */
function bucketPlacements(x: number, z: number): Placement[] {
  return BUCKET_POSES.map((p, i) => ({
    x: x + p.dx,
    y: 0.3,
    z: z + p.dz,
    pose: { tiltX: p.tiltX, tiltZ: p.tiltZ, lift: 0 },
    spin: i * 1.3,
  }));
}

/**
 * The bouquet on the counter (renders nothing while the draft is empty), and
 * a `data-bouquet-stems` flag on the canvas, the draft's stem count, which
 * the browser tests wait on. Re-renders with the draft store.
 */
function CounterBouquet() {
  const { draft } = counter.use();
  const { gl, invalidate } = useThree();
  useEffect(() => {
    gl.domElement.dataset.bouquetStems = String(draft.stems.length);
    invalidate();
    return () => {
      delete gl.domElement.dataset.bouquetStems;
    };
  }, [draft.stems.length, gl, invalidate]);
  if (draft.stems.length === 0) return null;
  return (
    <group
      position={[BOUQUET_SPOT[0], COUNTER_TOP + 0.01, BOUQUET_SPOT[1]]}
      scale={1.1}
    >
      <BouquetModel bouquet={draft} />
    </group>
  );
}

/**
 * The downloaded props, each an instanced set: vases on the high back shelf,
 * a till on the counter (turned to face the florist, north), floor buckets,
 * and a stool with a bucket on it. Rows are [x, y, z, yaw].
 */
function Props() {
  const vaseA = useMemo(
    () =>
      [-2.15, -1.45, -0.75, 0.75, 1.45, 2.15].map(
        (x) => [x, SHELF_HIGH + 0.02, BACK, 0] as const,
      ),
    [],
  );
  const till = useMemo(
    () => [[-2.0, COUNTER_TOP + 0.015, -3.55, Math.PI]] as const,
    [],
  );
  const floorBuckets = useMemo(
    () =>
      [
        [-2.95, 0, -2.5, 0],
        [-2.7, 0, -1.75, 0.8],
        [2.95, 0, -2.2, 1.4],
        [2.7, 0, -1.5, 0.3],
        [-3.1, 0, 3.4, 2],
      ] as const,
    [],
  );
  const stools = useMemo(() => [[3.0, 0, -3.5, 0.5]] as const, []);
  const stoolBucket = useMemo(() => [[3.0, 0.55, -3.5, 0]] as const, []);
  return (
    <>
      <ShopSet
        model="ceramic_vase_01"
        width={0.22}
        depth={0.22}
        height={0.34}
        at={vaseA}
      />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
      <ShopSet
        model="wooden_bucket_01"
        width={0.42}
        depth={0.42}
        height={0.4}
        at={floorBuckets}
      />
      <ShopSet
        model="wooden_stool_01"
        width={0.36}
        depth={0.36}
        height={0.55}
        at={stools}
      />
      <ShopSet
        model="wooden_bucket_01"
        width={0.34}
        depth={0.34}
        height={0.32}
        at={stoolBucket}
      />
    </>
  );
}

/**
 * Petal & Stem on Park Avenue: the room scene registered for `ROOMS.florist`.
 * Fixed lighting (one neutral and one warm point light), the merged shop,
 * eight stem buckets, the counter bouquet and Willa at the till. `onPick`
 * receives floor taps for walking.
 */
export function Florist({ onPick }: { onPick: PickHandler }): JSX.Element {
  const room = useRoom();
  return (
    <>
      <color attach="background" args={["#2a2022"]} />
      <HdriLight file="kloofendal_48d_partly_cloudy_puresky" intensity={0.3} />
      <hemisphereLight args={["#f4f1ea", "#9a8f82", 1.9]} />
      {/* a neutral 4000 K for the shop, a warm pool over the counter */}
      <pointLight
        position={[0, 2.8, 0.8]}
        color="#f6f0e4"
        intensity={8}
        distance={13}
      />
      <pointLight
        position={[0, 2.5, -2.8]}
        color="#ffd9a6"
        intensity={5}
        distance={7}
      />
      <Floor
        width={W}
        depth={D}
        color="#c4c0b6"
        texture={{ id: "brushed_concrete", scale: 0.8 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.45 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.florist} color="#ffc8dd" />
      <primitive object={room} />
      <Suspense fallback={null}>
        {BUCKETS.map(({ stem, at: [x, z] }) => (
          <StemCluster
            key={stem}
            stem={stem}
            placements={bucketPlacements(x, z)}
          />
        ))}
        <CounterBouquet />
      </Suspense>
      <Props />
      <CounterFan />
      <NeonText
        text="petal & stem"
        color="#ff8ac8"
        font={SCRIPT}
        width={2.4}
        k={2.4}
        position={[0, 2.72, z0 + 0.06]}
      />
      <TalkingNpc
        name="Willa"
        role="florist"
        look={WILLA}
        mood="idle"
        at={[CLERK[0], 0, CLERK[1]]}
        rot={0}
        seed={611}
        greet
        context={{ venue: "florist", neighborhood: "uptown" }}
      />
    </>
  );
}
