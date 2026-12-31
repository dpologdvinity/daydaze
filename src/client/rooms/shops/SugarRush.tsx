// Sugar Rush, the Y2K pop club scene: gradient walls, butterflies flexing on
// the walls (one instanced draw call), an LED floor, podiums, an acrylic bar,
// blow-up chairs and the DJ booth. Tapping the bartender orders a cocktail via
// `drink("cocktail")`: the buzz system only absorbs it on an 18+ tier; at 13+
// the player gets the soft-drink (mocktail) response and no buzz. The static
// fit-out is ./sugarrush/build.ts and the people are ./sugarrush/Npcs.tsx; the
// layout is src/game/venues/dining/sugarRush.ts. Part of the shops rooms (see
// ./README.md). Axes: +x east (the bar), +z south (the street door), -z north
// (the DJ booth on the back wall).

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ROOMS } from "../../../game/rooms.ts";
import {
  CHAIR_X,
  CHAIR_ZS,
  DANCE,
  CANDY_MOON,
  DJ,
  RIBBON_TREE,
  PODIUM_RADIUS,
  PODIUM_TOP,
  PODIUMS,
  STOOL_X,
  STOOL_ZS,
} from "../../../game/venues/dining/sugarRush.ts";
import { drink } from "../../effects/drunk.ts";
import { useReducedMotion } from "../../motion.ts";
import { MirrorBall } from "../nightlife/pulse/Set.tsx";
import { type Beam, Beams } from "../shared/Beams.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { LedFloor } from "../shared/LedFloor.tsx";
import { canvasTex, hdr } from "../shared/materials.ts";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { Sparkles } from "../shared/Sparkles.tsx";
import { SugarRushNpcs } from "./sugarrush/Npcs.tsx";
import { BarStools } from "../shared/BarStools.tsx";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { HdriLight } from "../shared/HdriLight.tsx";
import {
  BABY_BLUE,
  H as HEIGHT,
  PINK,
  buildSugar,
  ceilingMaterial,
  checkerTexture,
} from "./sugarrush/build.ts";

/** Side walls stand at x = +-6 and the back wall at z = -6 (meters), just past the walkable FLOOR_BOUNDS. */
const WALL_X = 6;
const BACK_Z = -6;

/** The four colored spotlight beams, aimed at the dance floor; `phase` offsets their sweep. */
const BEAMS: readonly Beam[] = [
  { position: [-4, 3.9, -5.8], color: PINK, phase: 0 },
  { position: [4, 3.9, -5.8], color: BABY_BLUE, phase: 2 },
  { position: [-5.5, 3.6, 3], color: BABY_BLUE, phase: 1 },
  { position: [5.5, 3.6, 3], color: PINK, phase: 3 },
];

/** A white butterfly, wings open, tinted per instance for the swarm on the walls. */
const BUTTERFLY = canvasTex(128, 128, (ctx) => {
  ctx.translate(64, 64);
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(side * 26, -16, 26, 30, side * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 20, 24, 18, 22, -side * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#3a2050";
  ctx.fillRect(-3, -34, 6, 70);
});

/** Number of butterflies on the walls (the instance count). */
const BUTTERFLIES = 24;
/** Reused math objects so the per-frame wing animation allocates nothing. */
const butterflyScratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(),
  e: new THREE.Euler(),
};

/**
 * Where each butterfly rests, computed once from a hash of its index: round
 * robin over the back wall (yaw 0, faces south) and the west and east walls
 * (yaw +-PI/2, facing in), 1.9 to 3.8 m up and 8 cm off the wall.
 */
const PERCHES: readonly { at: THREE.Vector3; yaw: number; color: string }[] =
  Array.from({ length: BUTTERFLIES }, (_, i) => {
    const n = Math.sin(i * 78.233) * 43758.5453;
    const r = n - Math.floor(n);
    const wall = i % 3;
    const along = -4.6 + ((i * 0.83) % 1) * 9.2;
    const y = 1.9 + r * 1.9;
    const color = [PINK, BABY_BLUE, "#c9a2ff", "#fff1fb"][i % 4];
    if (wall === 0)
      return { at: new THREE.Vector3(along, y, BACK_Z + 0.08), yaw: 0, color };
    const x = wall === 1 ? -WALL_X + 0.08 : WALL_X - 0.08;
    return {
      at: new THREE.Vector3(x, y, along * 0.9),
      yaw: wall === 1 ? Math.PI / 2 : -Math.PI / 2,
      color,
    };
  });

/** Butterflies on the walls, flexing their wings: one draw call. */
function Butterflies() {
  const calm = useReducedMotion();
  const ref = useRef<THREE.InstancedMesh>(null);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = calm ? 0 : clock.elapsedTime;
    const { m, q, p, s, e } = butterflyScratch;
    for (let i = 0; i < BUTTERFLIES; i++) {
      const perch = PERCHES[i];
      p.copy(perch.at);
      p.y += Math.sin(t * 0.8 + i) * 0.06;
      q.setFromEuler(e.set(0, perch.yaw, Math.sin(t * 0.5 + i * 2) * 0.3));
      // wings fold towards the body and open again
      s.set(0.35 + Math.abs(Math.sin(t * 3 + i * 1.7)) * 0.65, 1, 1);
      mesh.setMatrixAt(i, m.compose(p, q, s.multiplyScalar(0.32)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={(mesh) => {
        ref.current = mesh;
        if (!mesh) return;
        PERCHES.forEach((perch, i) =>
          mesh.setColorAt(i, hdr(perch.color, 1.3)),
        );
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }}
      args={[undefined, undefined, BUTTERFLIES]}
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={BUTTERFLY}
        alphaTest={0.5}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </instancedMesh>
  );
}

/**
 * The merged fit-out (build.ts), its ceiling plane (12 by 12.4 m centered at
 * z 0.1; the floor's center is z 0.2), the neon runs and the sign. Built once
 * and disposed on unmount; nothing in it takes clicks.
 */
function Walls() {
  const built = useMemo(() => {
    const group = buildSugar();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, HEIGHT, 0.1);
    ceiling.scale.set(WALL_X * 2, 1, 12.4);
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
  return (
    <>
      <primitive object={built.group} />
      {/* baby-blue neon running the length of each wall */}
      {[-1, 1].map((side) =>
        [0.25, 3.3].map((y) => (
          <mesh key={`${side}${y}`} position={[side * (WALL_X - 0.04), y, 0]}>
            <boxGeometry args={[0.03, 0.03, 12]} />
            <meshBasicMaterial color={hdr(BABY_BLUE, 3)} toneMapped={false} />
          </mesh>
        )),
      )}
      <NeonText
        text="Sugar Rush"
        color={PINK}
        font={SCRIPT}
        width={5.2}
        k={3.8}
        flicker
        position={[0, 3.25, BACK_Z + 0.06]}
      />
    </>
  );
}

/** Chrome podiums with a pink ring of light round each top. */
function Podiums() {
  return (
    <>
      {PODIUMS.map(([x, z]) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position-y={PODIUM_TOP / 2}>
            <cylinderGeometry
              args={[PODIUM_RADIUS, PODIUM_RADIUS, PODIUM_TOP, 28]}
            />
            <meshStandardMaterial
              color="#e8e2ff"
              metalness={1}
              roughness={0.18}
            />
          </mesh>
          <mesh position-y={PODIUM_TOP} rotation-x={Math.PI / 2}>
            <torusGeometry args={[PODIUM_RADIUS, 0.025, 8, 40]} />
            <meshBasicMaterial color={hdr(PINK, 3)} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** The stools along the bar (the bar itself is in the merged group). */
function Bar() {
  const stools = useMemo(
    () => STOOL_ZS.map((z) => [STOOL_X, 0, z, Math.PI / 2] as const),
    [],
  );
  return <BarStools at={stools} color="#ff5fb8" />;
}

/** Blow-up chairs in see-through pink vinyl: a seat ring and a back ring. */
function Chairs() {
  const vinyl = (
    <meshStandardMaterial
      color="#ff8ad8"
      transparent
      opacity={0.72}
      roughness={0.12}
      metalness={0.1}
    />
  );
  return (
    <>
      {CHAIR_ZS.map((z) => (
        <group
          key={z}
          position={[CHAIR_X - 0.05, 0, z]}
          rotation-y={Math.PI / 2}
        >
          <mesh position-y={0.3} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.32, 0.16, 12, 24]} />
            {vinyl}
          </mesh>
          <mesh position={[0, 0.66, -0.3]} rotation-x={-0.25}>
            <torusGeometry args={[0.3, 0.13, 12, 24]} />
            {vinyl}
          </mesh>
        </group>
      ))}
    </>
  );
}

/** The DJ booth model, fitted to the booth's footprint (`DJ`) at 1.15 m high, at the back. */
function Booth() {
  return (
    <Suspense fallback={null}>
      <Prop
        model="dj-booth"
        width={DJ.x1 - DJ.x0}
        depth={DJ.z1 - DJ.z0}
        height={1.15}
        position={[(DJ.x0 + DJ.x1) / 2, 0, (DJ.z0 + DJ.z1) / 2]}
      />
    </Suspense>
  );
}

/** The Meshy decor (positions in game/venues/dining/sugarRush.ts): the ribbon
 * tree in the north-east corner and the candy moon on a glowing shelf over
 * the west podium. Each model has its own error boundary, so a failed load
 * leaves the room (and the shelf) intact. */
function Decor() {
  const { at, shelfTop, shelf, size } = CANDY_MOON;
  return (
    <>
      <AssetSlot>
        <Prop
          dir={meshyDir(RIBBON_TREE.model)}
          model={RIBBON_TREE.model}
          position={[RIBBON_TREE.at[0], 0, RIBBON_TREE.at[1]]}
          yaw={RIBBON_TREE.yaw}
          glow={0.4}
          {...RIBBON_TREE.size}
        />
      </AssetSlot>
      <mesh position={[at[0], shelfTop - shelf.thick / 2, at[1]]}>
        <boxGeometry args={[shelf.width, shelf.thick, shelf.depth]} />
        <meshStandardMaterial color="#ffd1f0" roughness={0.25} />
      </mesh>
      {/* a pink glow strip along the shelf's front edge */}
      <mesh position={[at[0], shelfTop - shelf.thick, at[1] + shelf.depth / 2]}>
        <boxGeometry args={[shelf.width, 0.03, 0.03]} />
        <meshBasicMaterial color={hdr(PINK, 3)} toneMapped={false} />
      </mesh>
      <AssetSlot>
        <Prop
          dir={meshyDir(CANDY_MOON.model)}
          model={CANDY_MOON.model}
          position={[at[0], shelfTop, at[1]]}
          glow={0.4}
          {...size}
        />
      </AssetSlot>
    </>
  );
}

/** The room's lighting: a sky/ground hemisphere, a pulsing pink point light over the dance floor and a fixed baby-blue one by the bar (two real lights). */
function ClubLights() {
  const calm = useReducedMotion();
  const pink = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (pink.current)
      pink.current.intensity =
        4 + (calm ? 0 : Math.sin(clock.elapsedTime * 4.13) * 1.5);
  });
  return (
    <>
      <hemisphereLight args={["#9ad8ff", "#ff6ac8", 0.5]} />
      <pointLight
        ref={pink}
        position={[DANCE[0], 3, DANCE[1]]}
        color={PINK}
        intensity={4}
        distance={8}
      />
      <pointLight
        position={[4.6, 2.4, 0.5]}
        color={BABY_BLUE}
        intensity={3}
        distance={6}
      />
    </>
  );
}

/**
 * Sugar Rush, Nightlife Row's Y2K pop club: bubblegum walls under baby-blue
 * neon, butterflies flexing their wings up the walls, a pastel LED floor
 * under a mirror ball, chrome podiums for the dancers, a glowing acrylic
 * bar and blow-up chairs. The bartender takes your order (a mocktail below
 * the 18+ tier); the DJ plays bubblegum pop.
 */
export function SugarRush({ onPick }: { onPick: PickHandler }) {
  const calm = useReducedMotion();
  const checker = useMemo(checkerTexture, []);
  useEffect(() => () => checker.dispose(), [checker]);
  return (
    <>
      <color attach="background" args={["#14051f"]} />
      <fog attach="fog" args={["#2a0a3a", 10, 26]} />
      <ClubLights />
      <Beams beams={BEAMS} aim={DANCE} />
      <HdriLight file="aft_lounge" intensity={0.25} />
      <Floor
        width={WALL_X * 2}
        depth={12.4}
        center={[0, 0.2]}
        color="#ffffff"
        map={checker}
        mirror={0.35}
        low={{ metalness: 0.1, roughness: 0.35 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["sugar-rush"]} color={PINK} />
      <Walls />
      <LedFloor
        center={DANCE}
        cols={6}
        rows={5}
        colors={[PINK, BABY_BLUE, "#c9a2ff", "#fff1fb"]}
      />
      <MirrorBall pole={0.6} />
      <Podiums />
      <Bar />
      <Chairs />
      <Booth />
      <Decor />
      <Butterflies />
      <Sparkles
        count={calm ? 0 : 80}
        scale={[11, 3.6, 11]}
        position={[0, 1.9, 0]}
        size={2.2}
        speed={calm ? 0 : 0.25}
        color="#ffd1f0"
        opacity={0.7}
      />
      <SugarRushNpcs onDrink={orderCocktail} />
    </>
  );
}

/** What the bartender's tap does: order a cocktail, which `drink` age-gates (mocktail, no buzz, at 13+). */
const orderCocktail = () => drink("cocktail");
