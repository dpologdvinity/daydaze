// Orbit 9, a club on a space station: one wall is a window onto a ringed
// planet and the stars (a CC-BY planet and star sphere, public/models/space-*),
// the DJ plays from a stage in front of it, LED tiles pulse on the floor, the
// soda bar and the lounge are built from Quaternius' CC0 Sci-Fi Essentials
// props. Layout comes from src/game/venues/nightlife/orbit.ts. The bartender's
// tap calls drink("cocktail"): below the 18+ tier that is a soft-drink toast,
// on 18+ servers it is a real drink. Bassline (decks) and Star Siege (cabinet)
// hotspots are offered by ui/panels/VenueGames.tsx, not drawn here.

import { setGraded } from "./lightGrade.ts";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ROOMS } from "../../../game/rooms.ts";
import {
  BAR,
  SHELF_X,
  CABINET,
  DANCE,
  JUKEBOX,
  LOUNGE_CHAIRS,
  LOUNGE_TABLES,
  STAGE,
  STOOL_X,
  STOOL_ZS,
  WINDOW_Z,
} from "../../../game/venues/nightlife/orbit.ts";
import { drink } from "../../effects/drunk.ts";
import { useReducedMotion } from "../../motion.ts";
import { surface } from "../../city/worldTexture.ts";
import { type Beam, Beams } from "../shared/Beams.tsx";
import { BarStools } from "../shared/BarStools.tsx";
import { Batch } from "../shared/batch.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { LedFloor } from "../shared/LedFloor.tsx";
import { hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { OrbitMeshyDecor } from "./orbit/MeshyDecor.tsx";
import { OrbitNpcs } from "./orbit/Npcs.tsx";
import { buildOrbit, spaceCarpet } from "./orbit/build.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { isMesh } from "../../world/guards.ts";

/**
 * Room shell in meters: side walls at x = ±WALL_X, the open street side at z =
 * FRONT_Z, ceiling at HEIGHT. VIOLET, CYAN and PINK are the neon accents (sRGB
 * hex).
 */
const WALL_X = 8;
const FRONT_Z = 7.2;
const HEIGHT = 5.2;
const VIOLET = "#9b7bff";
const CYAN = "#4fe3ff";
const PINK = "#ff4fb3";
/** The window in the back wall (z = WINDOW_Z): its half-width and its sill and head heights, meters. */
const WINDOW = { half: 6.6, y0: 0.9, y1: 4.7 } as const;

// navy painted steel panels; only the LED strips and screens glow
const HULL = surface("metal_plate", {
  scale: 1.2,
  color: "#2a3560",
  metalness: 0.2,
  roughness: 0.7,
});
const COUNTER = surface("brushed_concrete", {
  scale: 1,
  color: "#5a6488",
  metalness: 0.2,
  roughness: 0.5,
});
// Three ceiling beams (room-local meters) aimed at the dance floor; `phase` is radians.
const BEAMS: readonly Beam[] = [
  { position: [-4.5, 4.9, -1.5], color: VIOLET, phase: 0 },
  { position: [4.5, 4.9, -1.5], color: CYAN, phase: 2 },
  { position: [0, 4.9, 2.5], color: PINK, phase: 4 },
];
// Shared unlit neon materials (HDR colors so they bloom), one per accent.
const NEON = {
  cyan: new THREE.MeshBasicMaterial({ color: hdr(CYAN, 3), toneMapped: false }),
  violet: new THREE.MeshBasicMaterial({
    color: hdr(VIOLET, 3),
    toneMapped: false,
  }),
  pink: new THREE.MeshBasicMaterial({ color: hdr(PINK, 3), toneMapped: false }),
};
/** Unit cube shared by every box in buildShell (scaled per instance). */
const BOX = new THREE.BoxGeometry(1, 1, 1);

/** Walls, the window's frame and struts, the stage, the bar and the neon
 * trim: every box of one material merged into one mesh. */
function buildShell() {
  const b = new Batch();
  const wall = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => b.add(BOX, HULL, { position: [x, y, z], scale: [w, h, d] });
  // back wall round the window: sill, head and the two end bays
  wall(0, WINDOW.y0 / 2, WINDOW_Z, 16, WINDOW.y0, 0.4);
  wall(0, (WINDOW.y1 + HEIGHT) / 2, WINDOW_Z, 16, HEIGHT - WINDOW.y1, 0.4);
  for (const s of [-1, 1])
    wall(
      s * (WINDOW.half + (WALL_X - WINDOW.half) / 2),
      HEIGHT / 2,
      WINDOW_Z,
      WALL_X - WINDOW.half,
      HEIGHT,
      0.4,
    );
  // side walls; the front stays open to the camera, like every room
  const depth = FRONT_Z - WINDOW_Z;
  for (const s of [-1, 1]) {
    wall(
      s * (WALL_X + 0.15),
      HEIGHT / 2,
      (FRONT_Z + WINDOW_Z) / 2,
      0.3,
      HEIGHT,
      depth,
    );
  }
  // struts across the window
  for (const x of [-3.3, 0, 3.3])
    wall(
      x,
      (WINDOW.y0 + WINDOW.y1) / 2,
      WINDOW_Z + 0.02,
      0.16,
      WINDOW.y1 - WINDOW.y0,
      0.24,
    );
  // the DJ stage
  const sw = STAGE.x1 - STAGE.x0;
  const sd = STAGE.z1 - STAGE.z0;
  b.add(BOX, COUNTER, {
    position: [0, STAGE.height / 2, (STAGE.z0 + STAGE.z1) / 2],
    scale: [sw, STAGE.height, sd],
  });
  // the soda bar: a steel front and a lit top
  const bw = BAR.back - BAR.front;
  const bl = BAR.z1 - BAR.z0;
  b.add(BOX, COUNTER, {
    position: [(BAR.front + BAR.back) / 2, 0.52, (BAR.z0 + BAR.z1) / 2],
    scale: [bw, 1.04, bl],
  });
  b.add(BOX, HULL, {
    position: [(BAR.front + BAR.back) / 2 - 0.05, 1.07, (BAR.z0 + BAR.z1) / 2],
    scale: [bw + 0.1, 0.05, bl + 0.1],
  });
  // neon: round the window, the stage's front, the bar's foot and the airlock
  const trim = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => b.add(BOX, mat, { position: [x, y, z], scale: [w, h, d] });
  trim(
    NEON.cyan,
    0,
    WINDOW.y1 - 0.04,
    WINDOW_Z + 0.22,
    WINDOW.half * 2,
    0.05,
    0.04,
  );
  trim(
    NEON.cyan,
    0,
    WINDOW.y0 + 0.04,
    WINDOW_Z + 0.22,
    WINDOW.half * 2,
    0.05,
    0.04,
  );
  trim(NEON.violet, 0, STAGE.height + 0.02, STAGE.z1 + 0.01, sw, 0.04, 0.04);
  trim(
    NEON.pink,
    BAR.front - 0.02,
    0.06,
    (BAR.z0 + BAR.z1) / 2,
    0.04,
    0.05,
    bl,
  );
  // the airlock's threshold
  trim(NEON.cyan, 0, 0.04, FRONT_Z - 0.02, 2.6, 0.05, 0.04);
  return b.build();
}

/** The merged shell, built once. */
function Shell() {
  const shell = useMemo(buildShell, []);
  return <primitive object={shell} />;
}

/** The planet and the stars outside the window. They hold still under
 * reduced motion; otherwise the planet turns very slowly. */
function Outside() {
  const planet = useGLTF("/models/space/space-planet.glb");
  const stars = useGLTF("/models/space/space-stars.glb");
  const calm = useReducedMotion();
  const turn = useRef<THREE.Group>(null);
  const sphere = useMemo(() => {
    const out = stars.scene.clone(true);
    out.traverse((o) => {
      if (isMesh(o)) {
        o.frustumCulled = false;
        const m = o.material;
        if (m instanceof THREE.MeshStandardMaterial) {
          const lit = m.clone();
          lit.side = THREE.DoubleSide;
          lit.fog = false;
          lit.depthWrite = false;
          o.material = lit;
        }
      }
    });
    return out;
  }, [stars]);
  const world = useMemo(() => {
    const out = planet.scene.clone(true);
    out.traverse((o) => {
      if (!isMesh(o)) return;
      o.frustumCulled = false;
      const m = o.material;
      if (m instanceof THREE.MeshStandardMaterial) {
        // lit from within, so the far side of the window glows
        const lit = m.clone();
        lit.fog = false;
        lit.emissive = new THREE.Color("#ffffff");
        lit.emissiveMap = lit.map;
        lit.emissiveIntensity = 0.7;
        o.material = lit;
      }
    });
    return out;
  }, [planet]);
  useEffect(
    () => () => {
      for (const root of [sphere, world])
        root.traverse((o) => {
          if (isMesh(o) && o.material instanceof THREE.Material)
            o.material.dispose();
        });
    },
    [sphere, world],
  );
  useFrame((_, dt) => {
    if (turn.current && !calm) turn.current.rotation.y += dt * 0.02;
  });
  return (
    <>
      {/* the star sphere is 90 m across and centered behind the window so the
          player's camera stays inside it; the planet sits far beyond the window */}
      <group position={[0, 0, -20]} scale={90}>
        <primitive object={sphere} />
      </group>
      <group position={[3.5, -4.2, -42]} scale={1} rotation={[0.4, 0, -0.35]}>
        <group ref={turn}>
          <primitive object={world} />
        </group>
      </group>
    </>
  );
}

/** Stools, the SODA BAR neon, the back shelf unit and three mugs on the counter. */
function Bar() {
  const stools = useMemo(
    () => STOOL_ZS.map((z) => [STOOL_X, 0, z, Math.PI / 2] as const),
    [],
  );
  const cz = (BAR.z0 + BAR.z1) / 2;
  return (
    <>
      <BarStools at={stools} color="#2b6bff" />
      <NeonText
        text="SODA BAR"
        color={CYAN}
        font={MARQUEE}
        width={2.6}
        k={3.4}
        position={[WALL_X - 0.02, 3.3, cz]}
        rotation-y={-Math.PI / 2}
      />
      <Suspense fallback={null}>
        <Prop
          model="scifi-shelves-widetall"
          width={0.5}
          depth={4.4}
          height={2.6}
          position={[SHELF_X + 0.25, 0, cz]}
        />
        {[-0.5, 0.6, 1.7].map((dz) => (
          <Prop
            key={dz}
            model="scifi-mug"
            width={0.14}
            depth={0.14}
            height={0.14}
            position={[(BAR.front + BAR.back) / 2, 1.1, cz + dz]}
          />
        ))}
      </Suspense>
    </>
  );
}

/** Two low desks with a pair of chairs each (turned to face their desk) and a crate. */
function Lounge() {
  return (
    <Suspense fallback={null}>
      {LOUNGE_TABLES.map(([x, z], i) => (
        <Prop
          key={`t${i}`}
          model="scifi-desk-medium"
          width={0.9}
          depth={0.9}
          height={0.5}
          position={[x, 0, z]}
        />
      ))}
      {LOUNGE_CHAIRS.map(({ at, table }, i) => {
        const [tx, tz] = LOUNGE_TABLES[table];
        return (
          <Prop
            key={`c${i}`}
            model="bar_chair_round_01"
            dir="food"
            width={0.45}
            depth={0.45}
            height={0.85}
            position={[at[0], 0, at[1]]}
            yaw={Math.atan2(tx - at[0], tz - at[1])}
          />
        );
      })}
      <Prop
        model="scifi-crate"
        width={0.9}
        depth={0.9}
        height={0.9}
        position={[-7.1, 0, 6.2]}
      />
    </Suspense>
  );
}

/** Four lights: hemisphere fill, a cyan dance-floor point (pulses unless reduced motion), a violet back point and a pink bar point. */
function Lights() {
  const calm = useReducedMotion();
  const cyan = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (cyan.current)
      setGraded(
        cyan.current,
        6 + (calm ? 0 : Math.sin(clock.elapsedTime * 3.1) * 1.5),
      );
  });
  return (
    <>
      <hemisphereLight args={["#8a96d8", "#2a1a50", 0.4]} />
      <pointLight
        ref={cyan}
        position={[DANCE[0], 3.8, DANCE[1]]}
        color={CYAN}
        intensity={6}
        distance={11}
      />
      <pointLight
        position={[0, 2.4, -6.6]}
        color={VIOLET}
        intensity={4}
        distance={7}
      />
      <pointLight
        position={[BAR.front - 1, 2.6, 1.3]}
        color={PINK}
        intensity={2.5}
        distance={6}
      />
    </>
  );
}

// Default for the bartender's tap. The room calls it a soda bar, but the call
// is the shared age-gated drink("cocktail"), so 18+ servers get alcohol here.
const orderSoda = () => drink("cocktail");

/**
 * Orbit 9, the space-station club behind Gallery Row: a wall-wide window onto
 * a ringed planet and the stars, the DJ's stage in front of it, an LED dance
 * floor, a soda bar and a lounge. Bassline plays at the decks and Star Siege
 * on the cabinet.
 */
export function Orbit({ onPick }: { onPick: PickHandler }) {
  const dressing = useMemo(() => {
    const kit = new Kit();
    buildOrbit(kit);
    return kit.build();
  }, []);
  const carpet = useMemo(() => spaceCarpet(WALL_X * 2, FRONT_Z - WINDOW_Z), []);
  return (
    <>
      <color attach="background" args={["#05030c"]} />
      <Lights />
      <Beams beams={BEAMS} aim={DANCE} aimY={0} />
      <Floor
        width={WALL_X * 2}
        depth={FRONT_Z - WINDOW_Z}
        center={[0, (FRONT_Z + WINDOW_Z) / 2]}
        color="#a8b0d8"
        map={carpet}
        matte
        roughness={0.85}
        low={{ metalness: 0, roughness: 0.9 }}
        onPick={onPick}
      />
      <LedFloor
        center={DANCE}
        cols={12}
        rows={9}
        colors={["#5a3ab0", "#1f8aa8", "#a02a78", "#2a4ab8"]}
      />
      <PortalPads room={ROOMS.orbit} color={CYAN} />
      <Shell />
      <primitive object={dressing} />
      <Suspense fallback={null}>
        <Outside />
      </Suspense>
      <NeonText
        text="ORBIT 9"
        color={VIOLET}
        font={MARQUEE}
        width={4.6}
        k={3.6}
        position={[0, 5.6, WINDOW_Z + 0.25]}
      />
      <Bar />
      <Lounge />
      <OrbitMeshyDecor />
      <Suspense fallback={null}>
        <Prop
          model="dj-booth"
          width={2.2}
          depth={0.9}
          height={1.1}
          position={[0, STAGE.height, -6.9]}
        />
        <Prop
          model="jukebox"
          width={0.9}
          depth={0.6}
          height={1.7}
          position={[JUKEBOX[0], 0, JUKEBOX[1]]}
        />
        <Prop
          model="scifi-arcade"
          width={0.9}
          depth={0.8}
          height={1.8}
          position={[CABINET[0], 0, CABINET[1]]}
        />
      </Suspense>
      <OrbitNpcs onDrink={orderSoda} />
    </>
  );
}
