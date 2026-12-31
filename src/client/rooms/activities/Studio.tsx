// Loft Studios, a working recording studio: the live room (brick, fabric
// acoustic panels, gobos, mic stands, amps) and, through the window, the
// control room with its console (./studiobuild/build.ts, one merged Kit). The
// grand piano, drum kit, marimba and floor piano stand here. Walking near an
// instrument selects it in the studio session; each instrument's eight
// playable parts are one instanced mesh that lights the note just played for
// GLOW seconds. Station layout and which one you stand near are
// `src/game/venues/outdoors/studio.ts`; the session (selected station, last
// note played) is `./studio/session.ts` and the panel that plays the notes is
// in the HUD. Frame: x east, z south; the live room is the box `BOUNDS` and
// the control room lies beyond its north wall (z < z0).

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  BOUNDS,
  STATIONS,
  stationNear,
} from "../../../game/venues/outdoors/studio.ts";
import { surface } from "../../city/worldTexture.ts";
import { disposeGroup, Kit } from "../shops/food/real/kit.ts";
import { buildStudio } from "./studiobuild/build.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useReducedMotion } from "../../motion.ts";
import { Batch } from "../shared/batch.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenueFolk } from "../shared/VenueFolk.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { GOLD, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { pick, studio } from "./studio/session.ts";

/** Live-room bounds in meters, and its width (x) and depth (z). */
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;
/** Seconds a played key, bar, pad or drum stays lit. */
const GLOW = 0.35;

// shared finishes (never disposed): piano lacquer, rosewood, chrome, drum shell
const LACQUER = new THREE.MeshStandardMaterial({
  color: "#0c0a10",
  roughness: 0.15,
  metalness: 0.3,
});
const ROSEWOOD = surface("wood_veneer", {
  scale: 2,
  color: "#a0503a",
  roughness: 0.5,
});
const CHROME = new THREE.MeshStandardMaterial({
  color: "#e4e4ee",
  metalness: 0.95,
  roughness: 0.15,
});
const DRUM_SHELL = new THREE.MeshStandardMaterial({
  color: "#c8102e",
  metalness: 0.4,
  roughness: 0.25,
});

/** Nell the engineer's look. */
const ENGINEER_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "bob",
  hairColor: "#1b1014",
  lips: "lips-nude-pink-gloss",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#2a2a3a",
  shadow: "#ffb02e",
};

/** The clapping bandmate beside the drums. */
const BANDMATE: Look = {
  skin: "#94603f",
  hairStyle: "braids",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "jeans",
  outfitColor: "#141018",
  shadow: "#ffb02e",
};

/** The instruments' still parts, merged per material and built once: the
 * grand piano body, lid, prop, legs and bench; the drum kit's kick, toms,
 * stands and cymbals; the marimba's frame, resonator tubes and legs. The parts
 * that light up are `Playable`. */
function useShell() {
  return useMemo(() => {
    const b = new Batch();
    // the grand piano: body, raised lid on its prop, three legs, bench
    const p = STATIONS.piano;
    const [px, pz] = p.at;
    b.add(new THREE.BoxGeometry(1.5, 0.3, 2.2), LACQUER, {
      position: [px, 0.9, pz],
    });
    b.add(new THREE.BoxGeometry(1.5, 0.03, 2), LACQUER, {
      position: [px + 0.3, 1.45, pz - 0.1],
      rotation: [0, 0, 0.6],
    });
    b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6), GOLD, {
      position: [px - 0.3, 1.25, pz - 0.1],
    });
    for (const [lx, lz] of [
      [-0.6, 0.9],
      [0.6, 0.9],
      [0, -0.9],
    ] as const)
      b.add(new THREE.CylinderGeometry(0.06, 0.05, 0.75, 8), LACQUER, {
        position: [px + lx, 0.375, pz + lz],
      });
    b.add(new THREE.BoxGeometry(1, 0.08, 0.4), LACQUER, {
      position: [px, 0.5, pz + 1.55],
    });
    // the drum kit: kick, snare and toms on chrome, two cymbals
    const d = STATIONS.drums;
    const [dx, dz] = d.at;
    b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 20), DRUM_SHELL, {
      position: [dx, 0.4, dz - 0.3],
      rotation: [Math.PI / 2, 0, 0],
    });
    for (const [tx, ty, tz, r] of [
      [-0.5, 0.65, 0.2, 0.22],
      [0.3, 0.85, -0.25, 0.17],
      [-0.2, 0.85, -0.3, 0.17],
      [0.6, 0.55, 0.2, 0.25],
    ] as const) {
      b.add(new THREE.CylinderGeometry(r, r, 0.2, 18), DRUM_SHELL, {
        position: [dx + tx, ty, dz + tz],
      });
      b.add(new THREE.CylinderGeometry(0.012, 0.012, ty, 6), CHROME, {
        position: [dx + tx, ty / 2, dz + tz],
      });
    }
    for (const [cx, cy, cz] of [
      [-0.85, 1.2, -0.3],
      [0.9, 1.3, -0.4],
    ] as const) {
      b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.01, 20), GOLD, {
        position: [dx + cx, cy, dz + cz],
        rotation: [0.2, 0, 0],
      });
      b.add(new THREE.CylinderGeometry(0.012, 0.012, cy, 6), CHROME, {
        position: [dx + cx, cy / 2, dz + cz],
      });
    }
    // the marimba's frame and resonator tubes (its bars light up apart)
    const m = STATIONS.marimba;
    const [mx, mz] = m.at;
    b.add(new THREE.BoxGeometry(2.4, 0.08, 0.7), ROSEWOOD, {
      position: [mx, 0.78, mz],
    });
    for (let i = 0; i < 8; i++)
      b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.5 - i * 0.04, 8), CHROME, {
        position: [mx - 1.05 + i * 0.3, 0.5 + i * 0.02, mz],
      });
    for (const lx of [-1.1, 1.1])
      b.add(new THREE.BoxGeometry(0.06, 0.78, 0.6), ROSEWOOD, {
        position: [mx + lx, 0.39, mz],
      });
    return b.build();
  }, []);
}

// One shared Color mutated by the color functions below and copied into the
// instance buffer straight away (so `useFrame` allocates no colors).
const scratch = new THREE.Color();
const KEY_LIT = hdr("#ffd84f", 2);
const BAR_LIT = hdr("#ffb02e", 2);
const HEAD_LIT = hdr("#ffffff", 2);
/** Piano key color: the lit gold, else black (every third from the second)
 * or ivory. The color functions all return the shared `scratch`. */
const keyColor = (i: number, on: boolean) =>
  on ? scratch.copy(KEY_LIT) : scratch.set(i % 3 === 1 ? "#1a1a1a" : "#f8f4ea");
const barColor = (_: number, on: boolean) =>
  on ? scratch.copy(BAR_LIT) : scratch.set("#8a4a2a");
/** Floor pad color: a rainbow hue per pad, bright and boosted when lit. */
const padColor = (i: number, on: boolean) =>
  scratch.setHSL(i / 8, 0.9, on ? 0.7 : 0.25).multiplyScalar(on ? 2.5 : 1);
const headColor = (_: number, on: boolean) =>
  on ? scratch.copy(HEAD_LIT) : scratch.set("#e8e4dc");

/** Colors one instrument's eight parts, lighting the note just played when
 * it was played on `station` within the last `GLOW` seconds (`now` and
 * `last.at` are `performance.now()` ms). */
function tint(
  mesh: THREE.InstancedMesh | null,
  station: string,
  last: { station: string; note: number; at: number } | null,
  now: number,
  color: (i: number, on: boolean) => THREE.Color,
) {
  if (!mesh) return;
  for (let i = 0; i < 8; i++) {
    const on =
      last !== null &&
      last.station === station &&
      last.note === i &&
      now - last.at < GLOW * 1000;
    mesh.setColorAt(i, color(i, on));
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** The parts that light when played: piano keys, marimba bars, floor pads
 * and drum heads, one instanced mesh each, eight notes per instrument. */
function Playable() {
  const keys = useRef<THREE.InstancedMesh>(null);
  const bars = useRef<THREE.InstancedMesh>(null);
  const pads = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  // one geometry and one material per instrument kind (freed on unmount)
  const geo = useMemo(
    () => ({
      key: new THREE.BoxGeometry(0.16, 0.05, 0.45),
      bar: new THREE.BoxGeometry(0.24, 0.05, 1),
      pad: new THREE.BoxGeometry(0.56, 0.04, 1.3),
      head: new THREE.CylinderGeometry(1, 1, 0.02, 18),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      key: new THREE.MeshBasicMaterial({ toneMapped: false }),
      bar: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
      pad: new THREE.MeshBasicMaterial({ toneMapped: false }),
      head: new THREE.MeshBasicMaterial({ toneMapped: false }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
    [geo, mats],
  );
  // where each note's part sits: eight matrices per instrument (piano keys
  // 0.17 m apart, marimba bars 0.3 m apart and shortening, floor pads 0.6 m
  // apart, and the drum heads as [x, y, z, radius] offsets from the kit)
  const parts = useMemo(() => {
    const m = new THREE.Matrix4();
    const [px, pz] = STATIONS.piano.at;
    const [mx, mz] = STATIONS.marimba.at;
    const [fx, fz] = STATIONS.floor_piano.at;
    const [dx, dz] = STATIONS.drums.at;
    const drumHeads: [number, number, number, number][] = [
      // the first (kick) head is turned upright below to face out of the drum
      [0, 0.4, -0.04, 0.38],
      [-0.5, 0.76, 0.2, 0.21],
      [0.3, 0.96, -0.25, 0.16],
      [-0.2, 0.96, -0.3, 0.16],
      [0.6, 0.66, 0.2, 0.24],
      [-0.85, 1.21, -0.3, 0.3],
      [0.9, 1.31, -0.4, 0.3],
      [0.6, 0.67, 0.2, 0.1],
    ];
    return {
      keys: Array.from({ length: 8 }, (_, i) =>
        m.makeTranslation(px - 0.6 + i * 0.17, 1.07, pz + 1.0).clone(),
      ),
      bars: Array.from({ length: 8 }, (_, i) =>
        m
          .makeTranslation(mx - 1.05 + i * 0.3, 0.85, mz)
          .scale(new THREE.Vector3(1, 1, 1 - i * 0.06))
          .clone(),
      ),
      pads: Array.from({ length: 8 }, (_, i) =>
        m.makeTranslation(fx - 2.1 + i * 0.6, 0.02, fz).clone(),
      ),
      heads: drumHeads.map(([hx, hy, hz, r], i) =>
        // the kick (index 0) shares its shell's X quarter-turn so the head
        // stands upright facing the player; the rest are flat discs
        m
          .compose(
            new THREE.Vector3(dx + hx, hy, dz + hz),
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(1, 0, 0),
              i === 0 ? Math.PI / 2 : 0,
            ),
            new THREE.Vector3(r, 1, r),
          )
          .clone(),
      ),
    };
  }, []);
  useFrame(() => {
    const { last } = studio.get();
    const now = performance.now();
    tint(keys.current, "piano", last, now, keyColor);
    tint(bars.current, "marimba", last, now, barColor);
    tint(pads.current, "floor_piano", last, now, padColor);
    tint(heads.current, "drums", last, now, headColor);
  });
  useEffect(() => {
    for (const [mesh, list] of [
      [keys.current, parts.keys],
      [bars.current, parts.bars],
      [pads.current, parts.pads],
      [heads.current, parts.heads],
    ] as const) {
      if (!mesh) continue;
      list.forEach((mat, i) => mesh.setMatrixAt(i, mat));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [parts]);
  return (
    <>
      <instancedMesh ref={keys} args={[geo.key, mats.key, 8]} />
      <instancedMesh ref={bars} args={[geo.bar, mats.bar, 8]} />
      <instancedMesh ref={pads} args={[geo.pad, mats.pad, 8]} />
      <instancedMesh ref={heads} args={[geo.head, mats.head, 8]} />
    </>
  );
}

/**
 * Loft Studios on Gallery Row: exposed brick and foam panels, a grand
 * piano with its lid up, a red drum kit on a rug, a marimba and a light-up
 * floor piano. Walk up to one and play it from the panel or keys 1 to 8.
 * `onPick` is the floor-click handler; `player`'s position selects the
 * station.
 */
export function Studio({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  const calm = useReducedMotion();
  const shell = useShell();
  // the walls, window, console and panels as one merged Kit (not disposed on
  // unmount, like `shell`)
  const room = useMemo(() => {
    const kit = new Kit();
    buildStudio(kit);
    return kit.build();
  }, []);
  useEffect(
    () => () => {
      disposeGroup(room);
      disposeGroup(shell);
    },
    [room, shell],
  );
  const lamp = useRef<THREE.PointLight>(null);
  const at = useMemo<[number, number]>(() => [0, 0], []);
  useFrame(({ clock }) => {
    // walk up to an instrument and it's the one you play (a no-op while you
    // stay at the same station); the ceiling lamp breathes below
    at[0] = player.pos.x;
    at[1] = player.pos.z;
    const near = stationNear(at);
    if (near) pick(near);
    if (lamp.current && !calm)
      lamp.current.intensity = 6 + Math.sin(clock.elapsedTime * 0.7) * 0.8;
  });
  return (
    <>
      <color attach="background" args={["#140a14"]} />
      <hemisphereLight args={["#ffe8d0", "#3a1a2a", 1.5]} />
      <pointLight
        position={[0, 2.4, -8.6]}
        color="#ffb86a"
        intensity={5}
        distance={9}
      />
      <pointLight
        ref={lamp}
        position={[0, 3.8, -1]}
        color="#ffd8a0"
        intensity={6}
        distance={16}
      />
      <Floor
        width={W}
        depth={D}
        color="#c89a7a"
        texture={{ id: "herringbone_parquet", scale: 0.5 }}
        matte
        roughness={0.62}
        low={{ metalness: 0, roughness: 0.62 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["music-studio"]} color="#ffe066" />
      <primitive object={room} />
      <primitive object={shell} />
      <Playable />
      <AssetBoundary>
        <Suspense fallback={null}>
          <Prop
            model="Sofa_01"
            dir="nightlife"
            width={2.2}
            depth={0.9}
            height={0.9}
            position={[0, 0, z0 - 3.4]}
            shade="#a89484"
          />
          <Prop
            model="office-chair"
            dir="home"
            width={0.6}
            depth={0.6}
            height={1.0}
            yaw={Math.PI}
            shade="#40404a"
            position={[0.3, 0, z0 - 2.7]}
          />
          <Prop
            model="metal_stool_01"
            dir="nightlife"
            width={0.4}
            depth={0.4}
            height={0.65}
            position={[5.6, 0, -1.7]}
          />
          <Prop
            model="mid_century_lounge_chair"
            dir="nightlife"
            width={0.9}
            depth={0.9}
            height={0.9}
            yaw={Math.PI / 2 + 0.4}
            position={[-6.3, 0, 2.2]}
          />
          <Prop
            model="tool_cart"
            dir="nightlife"
            width={0.7}
            depth={0.45}
            height={0.9}
            yaw={-Math.PI / 2}
            position={[7.4, 0, 3.3]}
          />
          <Prop
            model="Ukulele_01"
            dir="nightlife"
            width={0.5}
            depth={0.1}
            height={0.17}
            yaw={Math.PI / 2}
            position={[-7.85, 1.7, -1.5]}
          />
          <PropSet
            model="potted_plant_01"
            dir="nightlife"
            width={0.6}
            depth={0.6}
            height={1.1}
            at={[
              [-7.3, 0, 4.9, 0.3],
              [7.3, 0, 5.0, 1.4],
            ]}
          />
          <PropSet
            model="wooden_crate_02"
            dir="shops"
            width={0.9}
            depth={0.6}
            height={0.6}
            at={[
              [7.3, 0, -2.3, 0.1],
              [7.3, 0.6, -2.3, -0.2],
              [-7.4, 0, -3.4, 0],
            ]}
          />
          <Prop
            model="boombox"
            dir="shops"
            width={0.5}
            depth={0.2}
            height={0.3}
            yaw={-Math.PI / 2}
            position={[7.4, 0.9, 3.3]}
          />
          <Prop
            model="desk_lamp_arm_01"
            dir="nightlife"
            width={0.3}
            depth={0.3}
            height={0.45}
            position={[-2.1, 0.92, z0 - 1.55]}
          />
        </Suspense>
      </AssetBoundary>
      <VenueFolk room="music-studio" />
      <VenueChats room="music-studio" />
      <TalkingNpc
        name="Nell"
        role="dj"
        look={ENGINEER_LOOK}
        mood="sit"
        hold="sit-upright"
        at={[0.3, 0.02, -8.7]}
        rot={Math.PI}
        seed={442}
        context={{ venue: "music-studio" }}
      />
      <NeonText
        text="LOFT STUDIOS"
        color="#ffe066"
        font={MARQUEE}
        width={4.6}
        k={3}
        position={[0, 3.5, z0 + 0.05]}
      />
      <NeonText
        text="on air"
        color="#ff2f4a"
        font={SCRIPT}
        width={1.4}
        k={3}
        position={[5.7, 3.3, z0 + 0.05]}
        flicker
      />
      <group
        position={[STATIONS.drums.at[0] + 1.7, 0, STATIONS.drums.at[1] + 0.6]}
        rotation-y={-0.8}
      >
        <CrowdFigure look={BANDMATE} move="clap" seed={441} />
      </group>
    </>
  );
}
