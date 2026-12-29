// Dog-Ear Books on Park Avenue: a Brooklyn-style independent with deep green
// walls over stained shelving, thousands of instanced spines, a brass rolling
// ladder, front tables of covers and staff cards, a fireplace with two reading
// chairs, a counter with Ines at the till and Marmalade the cat asleep on it.
// The static fit-out is one merged group (bookshop/build.ts); the books are one
// instanced mesh; the reading chairs and the till are downloaded models drawn
// instanced. Part of the shops rooms (see ./README.md); layout numbers come
// from src/game/venues/dining/bookshop.ts so floor, blockers and scene agree.

import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type JSX } from "react";
import * as THREE from "three";
import { playPurr } from "../../../audio/worldSounds.ts";
import {
  ARMCHAIRS,
  BOUNDS,
  CAT,
  CLERK,
  COUNTER,
  FIRE,
} from "../../../game/venues/dining/bookshop.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { isMesh } from "../../world/guards.ts";
import { buildBookshop, ceilingMaterial, H } from "./bookshop/build.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { useServiceStatus } from "../../city/weather/daylight.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { spineMesh } from "../real/shop.ts";
import { useEmbedded } from "../shared/embedded.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (east-west, x) and depth (north-south, z) in meters. */
const W = x1 - x0;
const D = z1 - z0;

/** Marmalade's orange coat and her pale muzzle; shared, never disposed. */
const FUR = new THREE.MeshStandardMaterial({
  color: "#e8903a",
  roughness: 0.95,
});
const FUR_LIGHT = new THREE.MeshStandardMaterial({
  color: "#f8e0c0",
  roughness: 0.95,
});

/** Ines, the cashier: hair, outfit and skin for the shared doll renderer. */
const CLERK_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "low-pony",
  hairColor: "#4a2a1c",
  lips: "lips-burgundy-cherry",
  brows: "brows-feathered-honey",
  outfit: "blouse",
  outfitColor: "#3a5a8a",
  shadow: "#8a5a3c",
};
/** The browsing customer by the front tables, a recolor of the clerk's look. */
const READER: Look = {
  ...CLERK_LOOK,
  skin: "#f3d4c4",
  hairStyle: "shag",
  hairColor: "#1b1014",
  outfit: "corset-maxi",
  outfitColor: "#6a1a2a",
  shadow: "#d23cff",
};

/**
 * The merged shop, its books and its one-sided ceiling, built once on mount and
 * disposed on unmount. Returns the root group; everything in it is made
 * unpickable so only the `Floor` takes clicks.
 */
function useRoom() {
  const built = useMemo(() => {
    const { group, spines } = buildBookshop();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const books = spineMesh(spines);
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, (z0 + z1) / 2);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling, books);
    return { group, books, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      const m = built.books.material;
      if (!Array.isArray(m)) {
        if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      }
      built.books.dispose();
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

/** Marmalade, curled up asleep on the counter. Tap her for a purr. */
function Cat() {
  const calm = useReducedMotion();
  const body = useRef<THREE.Group>(null);
  const [purring, setPurring] = useState(false);
  useEffect(() => {
    if (!purring) return;
    const id = window.setTimeout(() => setPurring(false), 2600);
    return () => window.clearTimeout(id);
  }, [purring]);
  useFrame(({ clock }) => {
    // her breathing, a slow swell (about 3.9 s a breath), skipped when the
    // player asked for reduced motion
    if (body.current && !calm)
      body.current.scale.y = 1 + Math.sin(clock.elapsedTime * 1.6) * 0.04;
  });
  const pet = (e: ThreeEvent<MouseEvent>) => {
    // a drag (pointer moved more than 6 px since press) is not a tap
    if (e.delta > 6) return;
    e.stopPropagation();
    playPurr(2.5);
    setPurring(true);
  };
  const tail = useMemo(
    () =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.16, 0.05, 0),
          new THREE.Vector3(-0.12, 0.04, 0.14),
          new THREE.Vector3(0.04, 0.04, 0.18),
          new THREE.Vector3(0.16, 0.05, 0.1),
        ]),
        12,
        0.025,
        6,
      ),
    [],
  );
  useEffect(() => () => tail.dispose(), [tail]);
  return (
    <group position={[CAT[0], 1.07, CAT[1]]} rotation-y={0.4} onClick={pet}>
      <group ref={body}>
        <mesh material={FUR} scale={[0.2, 0.09, 0.14]} position-y={0.08}>
          <sphereGeometry args={[1, 14, 10]} />
        </mesh>
      </group>
      <mesh material={FUR} position={[0.15, 0.1, -0.06]} scale={0.08}>
        <sphereGeometry args={[1, 12, 10]} />
      </mesh>
      <mesh material={FUR_LIGHT} position={[0.21, 0.08, -0.06]} scale={0.04}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
      {[-0.04, 0.04].map((dz) => (
        <mesh
          key={dz}
          material={FUR}
          position={[0.15, 0.18, -0.06 + dz]}
          scale={[0.03, 0.05, 0.03]}
        >
          <coneGeometry args={[1, 1, 4]} />
        </mesh>
      ))}
      <mesh material={FUR} geometry={tail} />
      {purring && (
        <Html position={[0, 0.5, 0]} center zIndexRange={[20, 10]}>
          <p className="bubble npc-bubble">Prrrrrr…</p>
        </Html>
      )}
    </group>
  );
}

/**
 * The downloaded props, each drawn as one instanced set: two reading chairs
 * facing across the hearth (yaw 0 faces south, +z; PI faces north) and the
 * till on the counter, turned to face west, across the counter to the shopper.
 */
function Props() {
  const chairs = useMemo(
    () =>
      ARMCHAIRS.map(
        ({ at: [x, z], dir }) => [x, 0, z, dir > 0 ? 0 : Math.PI] as const,
      ),
    [],
  );
  const till = useMemo(
    () =>
      [
        [(COUNTER.x0 + COUNTER.x1) / 2, 1.08, COUNTER.z0 + 0.7, Math.PI / 2],
      ] as const,
    [],
  );
  return (
    <>
      <ShopSet
        model="mid_century_lounge_chair"
        width={0.85}
        depth={0.85}
        height={0.9}
        at={chairs}
      />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
    </>
  );
}

/**
 * Dog-Ear Books on Park Avenue: green walls over floor-to-ceiling shelves of
 * spines with a brass rolling ladder, two freestanding stacks, front tables
 * of covers and staff cards, leather chairs by a crackling fireplace, a lamp
 * and a till on the counter, Ines at the register and Marmalade asleep.
 */
export function Bookshop({ onPick }: { onPick: PickHandler }): JSX.Element {
  // inside its city building the NPC would greet from down the street, so
  // the greeting is off when embedded
  const embedded = useEmbedded();
  const closed = useServiceStatus("bookshop");
  const calm = useReducedMotion();
  const room = useRoom();
  const fire = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    // flicker the hearth light from two incommensurate sines (no allocation)
    if (calm || !fire.current) return;
    const t = clock.elapsedTime;
    fire.current.intensity = 6 + Math.sin(t * 8) * 0.8 + Math.sin(t * 19) * 0.4;
  });
  return (
    <>
      <color attach="background" args={["#140c08"]} />
      <HdriLight file="anniversary_lounge" intensity={0.25} />
      <hemisphereLight args={["#ffe8c8", "#3a2418", 2]} />
      <pointLight
        ref={fire}
        position={[x0 + 1.4, 0.8, (FIRE.z0 + FIRE.z1) / 2]}
        color="#ff8a3d"
        intensity={6}
        distance={8}
      />
      {/* 2800 K pendants, stood in for by one warm light high over the aisles */}
      <pointLight
        position={[0.3, 2.9, -1]}
        color="#ffe6c0"
        intensity={7}
        distance={15}
      />
      <Floor
        width={W}
        depth={D}
        color="#7d6a52"
        texture={{ id: "oak_wood_planks", scale: 0.5 }}
        matte
        roughness={0.72}
        low={{ metalness: 0, roughness: 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.bookshop} color="#ffe0b0" />
      <primitive object={room} />
      <Props />
      <Cat />
      <NeonText
        text="dog-ear books"
        color="#ffe0b0"
        font={SCRIPT}
        width={2.6}
        k={2}
        position={[2.4, 3.1, z0 + 0.05]}
      />
      <TalkingNpc
        name="Ines"
        role="cashier"
        look={CLERK_LOOK}
        mood="idle"
        at={[CLERK[0], 0, CLERK[1]]}
        rot={-Math.PI / 2}
        seed={541}
        greet={!embedded}
        context={{ venue: "bookshop", neighborhood: "uptown" }}
      />
      {!closed && (
        <group position={[0.3, 0, -2.4]} rotation-y={Math.PI / 2}>
          <CrowdFigure look={READER} seed={542} />
        </group>
      )}
    </>
  );
}
