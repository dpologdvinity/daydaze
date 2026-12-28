// The Catwalk's set dressing, on top of the runway, walls and show in
// `Catwalk.tsx`: a lighting rig of truss and stage lights over the runway, LED
// walls and pilasters, vanity stations and garment rails backstage, back-row
// sofas with their guests, chandeliers, camera tripods, dress forms and
// mannequins. Models are downloaded (see docs/assets.md, "Catwalk") and live in
// `public/models/catwalk/`; every repeated piece is instanced, and the glow is
// emissive color, never a real light (the room already uses its four).
import { useFrame } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
  type ReactNode,
  type RefObject,
} from "react";
import * as THREE from "three";
import {
  FLOOR_BOUNDS,
  RAILS,
  SOFAS,
  VANITIES,
} from "../../../../game/events/catwalk.ts";
import type { Look } from "../../../../game/avatar/look.ts";
import { useReducedMotion } from "../../../motion.ts";
import { isMesh } from "../../../world/guards.ts";
import { AssetBoundary } from "../../shared/AssetBoundary.tsx";
import { CrowdFigure } from "../../shared/CrowdFigure.tsx";
import { Batch } from "../../shared/batch.ts";
import { bulb } from "../../shared/details.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { Prop, useFitted, useFittedParts } from "../../shared/Prop.tsx";

/** Where the downloaded models live under `public/models/`. */
const DIR = "catwalk";
/** Height of the lighting rig's underside, in a 7 m hall. */
const TRUSS_Y = 5.6;
/** One truss segment is 1.25 m long and 0.29 m square. */
const SEG = 1.25;
const TRUSS_SIZE = 0.29;
const PINK = "#ff4fb3";
/** Scratch objects for placing instances once, never inside a frame loop. */
const DUMMY = new THREE.Object3D();

/** A model or image may fail to load: the room carries on without it. */
function Optional({ children }: { children: ReactNode }): JSX.Element {
  return (
    <AssetBoundary>
      <Suspense fallback={null}>{children}</Suspense>
    </AssetBoundary>
  );
}

/** A three.js resource made once per mount and disposed when the room goes. */
function useOwned<T extends { dispose(): void }>(make: () => T): T {
  // shortcut: made once per mount; the makers read no props, so no deps to track
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const item = useMemo(make, []);
  useEffect(() => () => item.dispose(), [item]);
  return item;
}

type Spot = { x: number; y: number; z: number; ry: number; rz?: number };

/** Writes `spots` into an instanced mesh's matrices when they change. */
function useInstances(
  mesh: RefObject<THREE.InstancedMesh | null>,
  spots: readonly Spot[],
) {
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    spots.forEach((s, i) => {
      DUMMY.position.set(s.x, s.y, s.z);
      DUMMY.rotation.set(0, s.ry, s.rz ?? 0);
      DUMMY.updateMatrix();
      m.setMatrixAt(i, DUMMY.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [mesh, spots]);
}

const RAIL_X = 2.5;
/** Two rails down the runway's sides and four cross trusses between them. */
const TRUSS_SPOTS: readonly Spot[] = (() => {
  const y = TRUSS_Y - TRUSS_SIZE;
  const out: Spot[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 10; i++)
      out.push({
        x: side * RAIL_X,
        y,
        z: -9.5 + SEG / 2 + i * SEG,
        ry: Math.PI / 2,
      });
  for (const z of [-9.5, -5.75, -2, 1.75])
    for (let i = 0; i < 4; i++) out.push({ x: -1.875 + i * SEG, y, z, ry: 0 });
  return out;
})();

/** Stage lights hang off both rails, each turned in toward the runway. */
const LIGHT_SPOTS: readonly Spot[] = [-1, 1].flatMap((side) =>
  [-9, -7.4, -5.8, -4.2, -2.6, -1, 0.6, 2.2].map((z): Spot => ({
    x: side * RAIL_X,
    y: TRUSS_Y - TRUSS_SIZE - 0.5,
    z,
    ry: side < 0 ? Math.PI / 2 : -Math.PI / 2,
  })),
);

/** The overhead rig: truss and the stage lights hung from it. */
function Rig(): JSX.Element {
  const truss = useFitted(
    "truss",
    { width: SEG, depth: TRUSS_SIZE, height: TRUSS_SIZE },
    DIR,
  );
  const light = useFitted(
    "stagelights",
    { width: 0.39, depth: 0.36, height: 0.5 },
    DIR,
  );
  const trussRef = useRef<THREE.InstancedMesh>(null);
  const lightRef = useRef<THREE.InstancedMesh>(null);
  useInstances(trussRef, TRUSS_SPOTS);
  useInstances(lightRef, LIGHT_SPOTS);
  const steel = useOwned(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#9a96a8",
        metalness: 0.6,
        roughness: 0.4,
      }),
  );
  const lamp = useOwned(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1c1824",
        metalness: 0.5,
        roughness: 0.5,
      }),
  );
  return (
    <>
      <instancedMesh
        ref={trussRef}
        args={[truss.geometry, steel, TRUSS_SPOTS.length]}
      />
      <instancedMesh
        ref={lightRef}
        args={[light.geometry, lamp, LIGHT_SPOTS.length]}
      />
    </>
  );
}

/** A horizontal LED gradient: bands of hot pink, violet and cyan on dark
 * pixels, repeating so scrolling its offset loops forever. */
function ledTexture(): THREE.CanvasTexture {
  const tex = canvasTex(
    512,
    128,
    (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, "#ff2f9a");
      g.addColorStop(0.33, "#7b4dff");
      g.addColorStop(0.66, "#2fd8ff");
      g.addColorStop(1, "#ff2f9a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 128);
      // the pixel grid: dark gaps between 8 px LEDs
      ctx.fillStyle = "rgba(8,2,16,0.7)";
      for (let x = 0; x < 512; x += 8) ctx.fillRect(x, 0, 2, 128);
      for (let y = 0; y < 128; y += 8) ctx.fillRect(0, y, 512, 2);
    },
    [1, 1],
  );
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** The backstage LED walls either side of the entrance arch, scrolling. */
function LedWalls(): JSX.Element {
  const tex = useOwned(ledTexture);
  const calm = useReducedMotion();
  const mat = useOwned(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        color: hdr("#ffffff", 1.4),
        toneMapped: false,
      }),
  );
  useFrame((_, dt) => {
    if (!calm) tex.offset.x = (tex.offset.x + dt * 0.03) % 1;
  });
  const z = FLOOR_BOUNDS.z0 + 0.03;
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 4.8, 2.3, z]} material={mat}>
          <planeGeometry args={[5.6, 4]} />
        </mesh>
      ))}
    </>
  );
}

/** Pilasters along both side walls, each with a glowing strip down its face. */
const PILASTER_BODY = new THREE.MeshStandardMaterial({
  color: "#241830",
  roughness: 0.35,
  metalness: 0.4,
});

function buildPilasters(): THREE.Group {
  const b = new Batch();
  const body = PILASTER_BODY;
  const post = new THREE.BoxGeometry(0.36, 5.2, 0.2);
  const strip = new THREE.BoxGeometry(0.06, 5, 0.05);
  for (const side of [-1, 1])
    for (const z of [-5, -1, 3, 6.5]) {
      const x = side * (FLOOR_BOUNDS.x1 - 0.1);
      b.add(post, body, {
        position: [x, 2.6, z],
        rotation: [0, Math.PI / 2, 0],
      });
      b.add(strip, bulb(PINK), {
        position: [x - side * 0.11, 2.6, z],
        rotation: [0, Math.PI / 2, 0],
      });
    }
  const group = b.build();
  // the batch merged copies; the source boxes are no longer needed
  post.dispose();
  strip.dispose();
  return group;
}

/** Hollywood bulbs around each vanity's oval mirror, in the vanity's own
 * frame (its front is +z): center, radii and how many. */
const BULBS = 14;
const MIRROR = { y: 1.19, z: -0.03, rx: 0.3, ry: 0.35 } as const;
const BULB_SPOTS: readonly Spot[] = VANITIES.flatMap((p) =>
  Array.from({ length: BULBS }, (_, k): Spot => {
    const a = (k / BULBS) * Math.PI * 2;
    // rotate the vanity-local offset by its yaw (about y) into the room
    const lx = Math.cos(a) * MIRROR.rx;
    const lz = MIRROR.z;
    return {
      x: p.x + lx * Math.cos(p.yaw) + lz * Math.sin(p.yaw),
      y: MIRROR.y + Math.sin(a) * MIRROR.ry,
      z: p.z - lx * Math.sin(p.yaw) + lz * Math.cos(p.yaw),
      ry: 0,
    };
  }),
);

/** The vanity stations: a table, oval mirror and a ring of bulbs around it. */
function Vanities(): JSX.Element {
  const bulbs = useRef<THREE.InstancedMesh>(null);
  useInstances(bulbs, BULB_SPOTS);
  const glow = useOwned(
    () =>
      new THREE.MeshBasicMaterial({
        color: hdr("#ffe3b0", 3),
        toneMapped: false,
      }),
  );
  return (
    <>
      {VANITIES.map((p) => (
        <Prop
          key={p.z}
          model="vanity"
          dir={DIR}
          width={0.97}
          depth={0.63}
          height={1.5}
          yaw={p.yaw}
          position={[p.x, 0, p.z]}
        />
      ))}
      <instancedMesh ref={bulbs} args={[undefined, glow, BULB_SPOTS.length]}>
        <sphereGeometry args={[0.022, 6, 4]} />
      </instancedMesh>
    </>
  );
}

/** Garment rails along the east wall. */
function Rails(): JSX.Element {
  return (
    <>
      {RAILS.map((p) => (
        <Prop
          key={p.z}
          model="garmentrail"
          dir={DIR}
          width={1.5}
          depth={0.6}
          height={1.6}
          yaw={p.yaw}
          position={[p.x, 0, p.z]}
        />
      ))}
    </>
  );
}

/** Pastel shirts hung along each garment rail's bar, one instanced mesh per
 * material, each shirt turned a little off the bar so its front shows. */
const SHIRT_COLORS = ["#ffb3d9", "#c9b3ff", "#b3ecff", "#fff2b3", "#ffd0b3"];
const HANGER_SPOTS: readonly (Spot & { color: string })[] = RAILS.flatMap(
  (p, r) =>
    [-0.52, -0.26, 0, 0.26, 0.52].map((dz, i) => ({
      x: p.x,
      y: 0.85,
      z: p.z + dz,
      ry: Math.PI / 2 + (i % 2 ? 0.4 : -0.4),
      color: SHIRT_COLORS[(r + i) % SHIRT_COLORS.length],
    })),
);

function Hangers(): JSX.Element {
  const parts = useFittedParts(
    "shirthanger",
    { width: 0.46, depth: 0.1, height: 0.56 },
    DIR,
  );
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    const color = new THREE.Color();
    refs.current.forEach((m, k) => {
      if (!m) return;
      HANGER_SPOTS.forEach((s, i) => {
        DUMMY.position.set(s.x, s.y, s.z);
        DUMMY.rotation.set(0, s.ry, 0);
        DUMMY.updateMatrix();
        m.setMatrixAt(i, DUMMY.matrix);
        // the shirt is tinted; the wooden hanger (the last part) keeps its color
        m.setColorAt(
          i,
          color.set(k === parts.length - 1 ? "#ffffff" : s.color),
        );
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [parts]);
  return (
    <>
      {parts.map((part, k) => (
        <instancedMesh
          key={k}
          ref={(m) => {
            refs.current[k] = m;
          }}
          args={[part.geometry, part.material, HANGER_SPOTS.length]}
        />
      ))}
    </>
  );
}

/** The back-row sofas, with a guest sitting on some of them. */
function Sofas({ looks }: { looks: readonly Look[] }): JSX.Element {
  return (
    <>
      {SOFAS.map((p, i) => (
        <group key={`${p.x}${p.z}`} position={[p.x, 0, p.z]} rotation-y={p.yaw}>
          <Prop model="sofa" dir={DIR} width={1.9} depth={0.9} height={0.85} />
          {looks.length > 0 && i % 3 !== 1 && (
            <group position={[i % 2 ? 0.35 : -0.3, 0.07, -0.14]}>
              <CrowdFigure
                look={looks[(i + 3) % looks.length]}
                mood="sit"
                seed={340 + i}
              />
            </group>
          )}
        </group>
      ))}
    </>
  );
}

/** Chandeliers hung from the ceiling over the lobby and the seating. */
const CHANDELIER_SPOTS: readonly Spot[] = (
  [
    [-4.5, 4],
    [4.5, 4],
    [-5.4, -3],
    [5.4, -3],
  ] as const
).map(([x, z]) => ({ x, y: 6.6 - 1.6, z, ry: 0 }));

/** Chandeliers, instanced: the model's own green glass shade is swapped for a
 * warm gold so they sit with the room's pinks. */
function Chandeliers(): JSX.Element {
  const chandelier = useFitted(
    "chandelier",
    { width: 0.9, depth: 0.9, height: 1.6 },
    DIR,
  );
  const gold = useOwned(() => {
    const m = chandelier.material.clone();
    if (m instanceof THREE.MeshStandardMaterial) {
      m.map = null;
      m.color.set("#f2c46d");
      m.metalness = 0.85;
      m.roughness = 0.3;
      // lit by its own color: a glow, not a real light
      m.emissiveMap = null;
      m.emissive.set("#ffb347");
      m.emissiveIntensity = 0.7;
    }
    return m;
  });
  const ref = useRef<THREE.InstancedMesh>(null);
  useInstances(ref, CHANDELIER_SPOTS);
  return (
    <instancedMesh
      ref={ref}
      args={[chandelier.geometry, gold, CHANDELIER_SPOTS.length]}
    />
  );
}

/** Press cameras on tripods in the photographers' pit, aimed at the runway. */
function Cameras(): JSX.Element {
  return (
    <>
      {[-1, 1].map((side) => (
        <Prop
          key={side}
          model="camera"
          dir={DIR}
          width={0.7}
          depth={0.7}
          height={1.6}
          yaw={Math.PI + side * 0.35}
          position={[side * 3.1, 0, 4.4]}
        />
      ))}
    </>
  );
}

/** Dress forms by the backstage arch, mannequins and flower tables by the door. */
function Forms(): JSX.Element {
  return (
    <>
      <Prop
        model="dressform1900"
        dir={DIR}
        width={0.35}
        depth={0.31}
        height={1.5}
        position={[-3.4, 0, -10.3]}
      />
      <Prop
        model="dressform2"
        dir={DIR}
        width={0.41}
        depth={0.47}
        height={1.5}
        position={[3.4, 0, -10.3]}
      />
      {[-4.4, 6.6].map((x) => (
        <Prop
          key={x}
          model="mannequin"
          dir={DIR}
          width={1.59}
          depth={0.31}
          height={1.7}
          paint="#f3e8ff"
          metalness={0.2}
          position={[x, 0, 8.1]}
        />
      ))}
      {[-3.2, 3.2].map((x) => (
        <Prop
          key={x}
          model="bouquet"
          dir={DIR}
          width={0.9}
          depth={0.9}
          height={1}
          position={[x, 0, 8.3]}
        />
      ))}
      <Prop
        model="standmirror"
        dir={DIR}
        width={0.43}
        depth={0.7}
        height={1.8}
        yaw={Math.PI / 2}
        position={[-7.2, 0, 3.4]}
      />
    </>
  );
}

/** The whole Catwalk dressing; `looks` dress the guests on the sofas. */
export function CatwalkDressing({
  looks,
}: {
  looks: readonly Look[];
}): JSX.Element {
  const pilasters = useMemo(buildPilasters, []);
  // the merged geometry is this mount's; the materials are shared module state
  useEffect(
    () => () =>
      pilasters.traverse((o) => {
        if (isMesh(o)) o.geometry.dispose();
      }),
    [pilasters],
  );
  return (
    <>
      <primitive object={pilasters} />
      <LedWalls />
      <Optional>
        <Rig />
      </Optional>
      <Optional>
        <Vanities />
      </Optional>
      <Optional>
        <Rails />
      </Optional>
      <Optional>
        <Hangers />
      </Optional>
      <Optional>
        <Sofas looks={looks} />
      </Optional>
      <Optional>
        <Chandeliers />
      </Optional>
      <Optional>
        <Cameras />
      </Optional>
      <Optional>
        <Forms />
      </Optional>
    </>
  );
}
