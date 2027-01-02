// Skyline Supply, a bodega-style corner market: mustard walls, gondola aisles
// under hanging signs, a glass-door cooler wall, a deli and coffee counter,
// checkouts with a lotto display and a cat, a produce stand. The static
// fit-out is one merged group (market/build.ts); the shelves are stocked with
// instanced Quaternius food props and the produce stand holds three Meshy
// crates of carabao mangos. Part of the shops rooms (see ./README.md); layout
// (aisles, produce, checkouts, cashier, guard) comes from
// src/game/venues/dining/market.ts. Axes: +x east, +z south (the door),
// -z north (the freezer wall).

import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
} from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import {
  AISLES,
  BOUNDS,
  CASHIER,
  CHECKOUTS,
  GROCER,
  GUARD,
  PRODUCE,
} from "../../../game/venues/dining/market.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { HdriLight } from "../shared/HdriLight.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import {
  H,
  SHELF_LEVELS,
  buildMarket,
  ceilingMaterial,
} from "./market/build.ts";
import { cartGagOn } from "../../../game/dance/venueDances.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex } from "../shared/materials.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { PropSet } from "../shared/Prop.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { VendingMachines } from "../shared/VendingMachines.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { marketSellDesk } from "./market/marketDesk.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters; the room is not centered on z = 0. */
const W = x1 - x0;
const D = z1 - z0;

/** Rosa, the cashier. */
const CASHIER_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "low-pony",
  hairColor: "#1b1014",
  lips: "lips-90s-caramel-ombre",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};
/** Dre, the guard by the door. */
const GUARD_LOOK: Look = {
  skin: "#633c29",
  hairStyle: "top-knot",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-fox-snatched",
  outfit: "jeans",
  outfitColor: "#141018",
  shadow: "#2e7dff",
};
/** Tomas, the grocer at the produce counter. */
const GROCER_LOOK: Look = {
  skin: "#d8a07a",
  hairStyle: "bob",
  hairColor: "#3b2418",
  lips: "lips-90s-caramel-ombre",
  brows: "brows-sculpted-espresso",
  outfit: "denim-shirt",
  outfitColor: "#3a9d5d",
  shadow: "#3a9d5d",
};
/** Two ambient shoppers: position [x, y, z], yaw (0 faces south, +z) and look. */
const SHOPPERS: readonly {
  at: [number, number, number];
  rot: number;
  look: Look;
}[] = [
  {
    at: [-4.3, 0, -2.4],
    rot: Math.PI / 2,
    look: {
      ...CASHIER_LOOK,
      skin: "#f3d4c4",
      hairStyle: "waves",
      hairColor: "#f1d78f",
      outfit: "flares",
      outfitColor: "#ff2f9a",
      shadow: "#ff2f9a",
    },
  },
  {
    at: [2.5, 0, -6.4],
    rot: Math.PI,
    look: {
      ...CASHIER_LOOK,
      skin: "#94603f",
      hairStyle: "afro",
      outfit: "mini",
      outfitColor: "#ffb02e",
      shadow: "#ffb02e",
    },
  },
];

/**
 * Invented (not real-brand) labels for the product boxes: an atlas of eight
 * 64 by 128 cells, each a color band and a name. `Boxes` picks a cell per
 * instance with a vertex attribute.
 */
function productTex() {
  const names = [
    "CRUNCH",
    "FIZZ",
    "OATY",
    "PUFFS",
    "CHOCO",
    "MANGO",
    "RAMEN",
    "SALSA",
  ];
  const colors = [
    "#e63946",
    "#3fe0d0",
    "#ffd84f",
    "#ff8a3d",
    "#7b4dff",
    "#ff4fb3",
    "#2e7dff",
    "#7dff6b",
  ];
  return canvasTex(512, 128, (ctx) => {
    names.forEach((n, i) => {
      const x = i * 64;
      ctx.fillStyle = colors[i] ?? "#ffffff";
      ctx.fillRect(x, 0, 64, 128);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 6, 46, 52, 30);
      ctx.fillStyle = "#141018";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(n, x + 32, 66);
    });
  });
}

/** The merged shop and its one-sided ceiling, built once on mount and disposed on unmount. */
function useShell() {
  const built = useMemo(() => {
    const group = buildMarket();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, (z0 + z1) / 2);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.map?.dispose();
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

// Each product kind shares one instanced mesh across the aisles or produce bin.
/** Quaternius food/junk models stocked on shelves, one instanced set each. */
const SHELF_GOODS = [
  "food-Bread",
  "food-PeanutButter",
  "food-KetchupBottle",
  "food-MustardBottle",
  "food-ChocolateBar",
  "junk-SodaCan",
] as const;
/** Models in the produce bins, one bin (and instanced set) per kind, west to east. */
const PRODUCE_GOODS = [
  "food-Apple",
  "food-Apple_Green",
  "food-Orange",
  "food-Tomato",
  "food-Broccoli",
] as const;
/**
 * Per-kind instance rows [x, y, z, yaw] for the shelves, filled once at module
 * load: on each side of each aisle, each level and each odd slot k (1..15) of
 * 16 along the aisle; the even slots hold the labeled `Boxes`. The kind rotates
 * with slot, level and aisle so neighbors differ. Yaw PI faces the west side
 * out to the aisle, 0 the east side.
 */
const shelfStock = SHELF_GOODS.map(
  (): (readonly [number, number, number, number])[] => [],
);
for (const [aisleIndex, aisle] of AISLES.entries())
  for (const side of [-1, 1])
    SHELF_LEVELS.forEach((y, level) => {
      for (let k = 1; k < 16; k += 2) {
        const kind =
          (Math.floor(k / 4) + level + aisleIndex) % SHELF_GOODS.length;
        shelfStock[kind].push([
          aisle.x + side * 0.24,
          y,
          aisle.z0 + 0.2 + (k * (aisle.z1 - aisle.z0 - 0.4)) / 15,
          side < 0 ? Math.PI : 0,
        ]);
      }
    });
/** Per-bin rows [x, y, z, yaw]: 18 pieces in a loose two-layer pile, lined up along the stand. */
const produceStock = PRODUCE_GOODS.map((_, bin) =>
  Array.from(
    { length: 18 },
    (_, j) =>
      [
        PRODUCE.x0 +
          0.4 +
          bin * ((PRODUCE.x1 - PRODUCE.x0 - 0.8) / 4) +
          ((j % 4) - 1.5) * 0.13,
        0.71 + Math.floor(j / 8) * 0.08,
        PRODUCE.z0 + 0.3 + (Math.floor(j / 4) % 2) * 0.6 + (j % 3) * 0.12,
        ((j % 4) * Math.PI) / 2,
      ] as const,
  ),
);
/**
 * Packaged staples with labels: one instanced box mesh over every shelf, on
 * the even slots the modeled food leaves free. A per-instance `aLabel`
 * attribute shifts the UV into one of the eight label cells in the shader.
 */
function Boxes() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const label = useMemo(productTex, []);
  const geometry = useMemo(() => new THREE.BoxGeometry(0.22, 0.3, 0.14), []);
  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "attribute float aLabel;\nvoid main() {")
        .replace(
          "#include <uv_vertex>",
          "#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aLabel) / 8.0;",
        );
    };
    return mat;
  }, [label]);
  useEffect(
    () => () => {
      label.dispose();
      geometry.dispose();
      material.dispose();
    },
    [label, geometry, material],
  );
  const count = AISLES.length * 2 * SHELF_LEVELS.length * 8;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Matrix4().makeRotationY(Math.PI);
    const labels = new Float32Array(count);
    let i = 0;
    for (const aisle of AISLES)
      for (const side of [-1, 1])
        SHELF_LEVELS.forEach((y, level) => {
          for (let k = 0; k < 16; k += 2) {
            matrix.makeTranslation(
              aisle.x + side * 0.24,
              y + 0.15,
              aisle.z0 + 0.2 + (k * (aisle.z1 - aisle.z0 - 0.4)) / 15,
            );
            if (side < 0) matrix.multiply(rotation);
            mesh.setMatrixAt(i, matrix);
            labels[i++] = (k * 3 + level + (aisle.x > 0 ? 4 : 0)) % 8;
          }
        });
    geometry.setAttribute(
      "aLabel",
      new THREE.InstancedBufferAttribute(labels, 1),
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, geometry]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} />;
}

// carabao mango crates along the front edge of the produce stand (top y 0.7),
// clear of the bins' stock behind them
const MANGO_CRATES: readonly (readonly [number, number, number, number])[] = [
  [PRODUCE.x0 + 0.75, 0.7, PRODUCE.z1 - 0.25, 0.1],
  [(PRODUCE.x0 + PRODUCE.x1) / 2, 0.7, PRODUCE.z1 - 0.25, -0.05],
  [PRODUCE.x1 - 0.75, 0.7, PRODUCE.z1 - 0.25, 0.08],
];

/** Everything stocked on the shelves, bins and produce stand. */
function Goods() {
  return (
    <>
      <Boxes />
      <Suspense fallback={null}>
        {SHELF_GOODS.map((model, i) => (
          <PropSet
            key={model}
            model={model}
            width={0.2}
            depth={0.2}
            height={0.28}
            at={shelfStock[i]}
          />
        ))}
        {PRODUCE_GOODS.map((model, i) => (
          <PropSet
            key={model}
            model={model}
            width={0.13}
            depth={0.13}
            height={0.13}
            at={produceStock[i]}
          />
        ))}
        {/* the Meshy crates are optional: a failed load drops only them */}
        <AssetBoundary>
          <PropSet
            model="mango-crate"
            dir={meshyDir("mango-crate")}
            width={0.55}
            depth={0.45}
            height={0.4}
            at={MANGO_CRATES}
          />
        </AssetBoundary>
      </Suspense>
    </>
  );
}

/**
 * Skyline Supply, Downtown's grocery store: bright aisles of labeled boxes
 * and cans, produce in crates by the door, a glowing freezer wall, two
 * checkouts with Rosa at the till and a guard by the door. Buy a snack or a
 * water from the dock.
 */
export function Market({ onPick }: { onPick: PickHandler }): JSX.Element {
  const shell = useShell();
  // reset the produce sell sheet whenever the player leaves the market
  useEffect(() => () => marketSellDesk.set({ open: false }), []);
  // decided once per visit, from the real clock hour (see cartGagOn)
  const gag = useMemo(() => cartGagOn(Date.now()), []);
  const till = useMemo(
    () =>
      [
        [
          CHECKOUTS[0].x + 0.1,
          0.94,
          (CHECKOUTS[0].z0 + CHECKOUTS[0].z1) / 2 + 0.2,
          Math.PI / 2,
        ],
        [
          CHECKOUTS[1].x + 0.1,
          0.94,
          (CHECKOUTS[1].z0 + CHECKOUTS[1].z1) / 2 + 0.2,
          Math.PI / 2,
        ],
      ] as const,
    [],
  );
  return (
    <>
      <color attach="background" args={["#e8e4f4"]} />
      <HdriLight file="anniversary_lounge" intensity={0.15} />
      {/* 4500 K fluorescents from the troffers, a cold 6000 K at the coolers */}
      <hemisphereLight args={["#f2f6ec", "#9a9488", 1.5]} />
      <pointLight
        position={[0, 2.5, 0]}
        color="#f4f8ec"
        intensity={12}
        distance={18}
      />
      <pointLight
        position={[0, 2.2, -6.2]}
        color="#cfe6ff"
        intensity={4}
        distance={9}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, (z0 + z1) / 2]}
        color="#d6ccb4"
        texture={{ id: "long_white_tiles", scale: 0.5 }}
        matte
        roughness={0.65}
        low={{ metalness: 0, roughness: 0.5 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.market} color="#ff4fb3" />
      <Suspense fallback={null}>
        <VendingMachines room="market" />
      </Suspense>
      <primitive object={shell} />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
      <Goods />
      <NeonText
        text="SKYLINE SUPPLY"
        color="#ff4fb3"
        font={MARQUEE}
        width={4.6}
        k={2.6}
        position={[x0 + 0.06, 1.85, -1.5]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <TalkingNpc
        name="Rosa"
        role="cashier"
        look={CASHIER_LOOK}
        mood="idle"
        at={[CASHIER[0], 0, CASHIER[1]]}
        rot={-Math.PI / 2}
        seed={421}
        greet
        context={{ venue: "market", neighborhood: "downtown" }}
      />
      <TalkingNpc
        name="Dre"
        role="guard"
        look={GUARD_LOOK}
        mood="idle"
        at={[GUARD[0], 0, GUARD[1]]}
        rot={Math.PI}
        seed={422}
        context={{ venue: "market", neighborhood: "downtown" }}
      />
      <TalkingNpc
        name="Tomas"
        role="grocer"
        look={GROCER_LOOK}
        mood="idle"
        at={[GROCER[0], 0, GROCER[1]]}
        rot={Math.PI / 2}
        seed={425}
        onTap={() => marketSellDesk.set({ open: true })}
        context={{ venue: "market", neighborhood: "downtown" }}
      />
      {SHOPPERS.map((s, i) => (
        <group key={i} position={s.at} rotation-y={s.rot}>
          <CrowdFigure
            look={s.look}
            // the first shopper's rare gag: the shopping cart dance down the aisle
            move={i === 0 && gag ? "shopping-cart" : undefined}
            seed={423 + i}
          />
        </group>
      ))}
    </>
  );
}
