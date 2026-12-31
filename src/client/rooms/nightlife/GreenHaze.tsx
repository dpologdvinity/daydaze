// Green Haze, the 18+ weed and shroom lounge: a warm white shell with a wood
// slat back wall and white ceiling (./greenhaze/build.ts), jar counter, grow
// wall, couch nooks with regulars, a canvas mushroom mural and the budtender.
// 18+ only: this component does not check the age itself; the door is shut by
// `roomAllowed` / ADULT_ROOMS in src/game/core/age.ts (client flag ADULT_OK in
// src/client/adult.ts), so never route real players here before the age check
// ships. Layout comes from src/game/venues/nightlife/greenHaze.ts.

import { setGraded } from "./lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import {
  BOUNDS,
  BUDTENDER,
  COUCH_SEATS,
  COUNTER,
  GROW,
  NOOKS,
  PLANTERS,
} from "../../../game/venues/nightlife/greenHaze.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { surface } from "../../city/worldTexture.ts";
import { useReducedMotion } from "../../motion.ts";
import { buildGreenHazeShop, CEILING } from "./greenhaze/build.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { isMesh } from "../../world/guards.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { Batch } from "../shared/batch.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex, GOLD, hdr } from "../shared/materials.ts";
import { MARQUEE, Neon, NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Sparkles } from "../shared/Sparkles.tsx";
import { takeGift } from "../../inventory/pouchDesk.ts";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";

/** The couch seat Sage lounges on (the one the player isn't offered): the
 * west nook's back-b seat; falls back to the origin if none is marked. */
const SAGE_SEAT = COUCH_SEATS.find((s) => s.taken)?.at ?? [0, 0];

/** Neon accent colors for the grow-light and mural glow (sRGB hex). */
const GREEN = "#7dff6b";
const PURPLE = "#b14dff";
/**
 * Room footprint from the venue rules; W and D are its width (x) and depth (z)
 * in meters, H the ceiling height in meters.
 */
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;
const H = CEILING; // one shared height: walls end at the ceiling plane

// warm white paint, flat: a licensed shop's walls, not a plaster texture
const WALL = new THREE.MeshStandardMaterial({
  color: "#efe8da",
  roughness: 0.9,
});
/**
 * Slat wall and counter wood: tiling surface texture, scale = repeats per
 * meter.
 */
const WOOD = surface("wood_veneer", {
  scale: 1,
  color: "#8a5a3a",
  roughness: 0.6,
});
/** Couch fabric for the even-numbered nooks. */
const VELVET = surface("velour_velvet", {
  scale: 1.5,
  color: "#2d6a4f",
  roughness: 0.9,
});
/** Couch fabric for the odd-numbered nooks. */
const PLUM = surface("velour_velvet", {
  scale: 1.5,
  color: "#5a2a6a",
  roughness: 0.9,
});
/** Rug under each couch nook. */
const RUG = surface("carpet", { scale: 0.8, color: "#c08a4a" });
const BRASS = GOLD;
// polished concrete: a light, mottled warm gray that the set's relief rides on
const CONCRETE = canvasTex(
  128,
  128,
  (ctx) => {
    ctx.fillStyle = "#c9c4ba";
    ctx.fillRect(0, 0, 128, 128);
    let r = 13;
    const rand = () => {
      r = (r * 16807) % 2147483647;
      return r / 2147483647;
    };
    for (let i = 0; i < 90; i++) {
      const g = 170 + Math.floor(rand() * 60);
      ctx.fillStyle = `rgba(${g},${g - 4},${g - 12},0.22)`;
      const s = 6 + rand() * 22;
      ctx.fillRect(rand() * 128, rand() * 128, s, s);
    }
  },
  [3, 3],
);
/**
 * Faint glass for the counter case, grow-wall pane and jars; low opacity
 * keeps the stock behind it readable.
 */
const GLASS = new THREE.MeshStandardMaterial({
  color: "#dff8ef",
  transparent: true,
  opacity: 0.22,
  roughness: 0.04,
  metalness: 0.1,
});
/**
 * Unlit emissive strip: color is pushed above 1 (hdr) and not tone-mapped so
 * it blooms like a purple LED bar.
 */
const GROW_LIGHT = new THREE.MeshBasicMaterial({
  color: hdr("#d07bff", 2.4),
  toneMapped: false,
});
/** Dark satin lid shared by every instanced jar. */
const JAR_LID = new THREE.MeshStandardMaterial({
  color: "#141018",
  roughness: 0.4,
  metalness: 0.4,
});

/**
 * The budtender's outfit and features; one Look object per NPC, as elsewhere
 * in the rooms.
 */
const BUDTENDER_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "braids",
  hairColor: "#1b1014",
  lips: "lips-90s-caramel-ombre",
  brows: "brows-sculpted-espresso",
  outfit: "jeans",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};
/** The lounger on the couch who chats with the player. */
const LOUNGER: Look = {
  skin: "#f3d4c4",
  hairStyle: "shag",
  hairColor: "#7b4dff",
  lips: "lips-nude-pink-gloss",
  brows: "brows-y2k-thin",
  outfit: "fur",
  outfitColor: "#9b5cff",
  shadow: "#d23cff",
};
/**
 * Seated and standing regulars: position [x, y, z] in meters, yaw `rot` in
 * radians, and their outfit.
 */
const REGULARS: readonly {
  at: [number, number, number];
  rot: number;
  look: Look;
}[] = [
  {
    at: [3.2, 0, 3.4],
    rot: -2.4,
    look: {
      skin: "#633c29",
      hairStyle: "afro",
      hairColor: "#1b1014",
      lips: "lips-burgundy-cherry",
      brows: "brows-fox-snatched",
      outfit: "flares",
      outfitColor: "#ffb02e",
      shadow: "#ffb02e",
    },
  },
  {
    at: [-1.8, 0, 2.6],
    rot: 2.6,
    look: {
      skin: "#e6b48e",
      hairStyle: "pixie",
      hairColor: "#ff4fb3",
      lips: "lips-hot-pink-glam",
      brows: "brows-feathered-honey",
      outfit: "jeans",
      outfitColor: "#141018",
      shadow: "#ff2f9a",
    },
  },
];

/** A psychedelic mushroom mural (swirls over a night sky and five spotted toadstools), painted once per mount onto a 512x256 canvas. */
function muralTex() {
  return canvasTex(512, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#2a0a4a");
    sky.addColorStop(1, "#0a3a2a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 256);
    // swirls
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = ["#ff4fb3", "#ffd84f", "#3fe0d0", "#b14dff"][i % 4];
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let a = 0; a < 12; a += 0.1) {
        const r = 4 + a * 5;
        const x = 30 + i * 58 + Math.cos(a) * r * 0.5;
        const y = 70 + Math.sin(a) * r * 0.35;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // a row of fat toadstools with spotted caps
    const caps = ["#e63946", "#ff8a3d", "#b14dff", "#ff4fb3", "#ffd84f"];
    for (let i = 0; i < 5; i++) {
      const x = 60 + i * 100;
      const s = 0.8 + (i % 2) * 0.35;
      ctx.fillStyle = "#f4ead2";
      ctx.fillRect(x - 12 * s, 170 - 10 * s, 24 * s, 80 * s);
      ctx.fillStyle = caps[i] ?? "#e63946";
      ctx.beginPath();
      ctx.ellipse(x, 170 - 10 * s, 52 * s, 40 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(
          x - 34 * s + k * 13 * s,
          150 - 10 * s - ((k * 7) % 3) * 8 * s,
          5 * s,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  });
}

/**
 * The room's shell and furniture, merged per material: three painted walls,
 * the mural, the glass counter and shelves, the grow wall's glass and light
 * bars, and the two couch nooks (rug, L of couches, low table with brass
 * legs, ashtray and a glass bong). The mural texture is owned by the caller.
 */
function useShell(mural: THREE.Texture) {
  return useMemo(() => {
    const b = new Batch();
    const MURAL = new THREE.MeshBasicMaterial({ map: mural });
    // painted walls on three sides
    b.add(new THREE.BoxGeometry(W + 0.4, H, 0.3), WALL, {
      position: [0, H / 2, z0 - 0.15],
    });
    for (const x of [x0 - 0.15, x1 + 0.15])
      b.add(new THREE.BoxGeometry(0.3, H, D), WALL, {
        position: [x, H / 2, 0],
      });
    // the mural on the east wall over the east nook (faces west into the room)
    b.add(new THREE.PlaneGeometry(5.6, 2.8), MURAL, {
      position: [x1 - 0.01, 2.3, 0.6],
      rotation: [0, -Math.PI / 2, 0],
    });
    // the glass counter: a wood base, a glass case with a brass rail
    const cx = (COUNTER.x0 + COUNTER.x1) / 2;
    const cz = (COUNTER.z0 + COUNTER.z1) / 2;
    const cw = COUNTER.x1 - COUNTER.x0;
    const cd = COUNTER.z1 - COUNTER.z0;
    b.add(new THREE.BoxGeometry(cw, 0.6, cd), WOOD, {
      position: [cx, 0.3, cz],
    });
    b.add(new THREE.BoxGeometry(cw, 0.5, cd), GLASS, {
      position: [cx, 0.85, cz],
    });
    b.add(new THREE.BoxGeometry(cw + 0.06, 0.04, 0.04), BRASS, {
      position: [cx, 1.11, COUNTER.z1],
    });
    // shelves behind the counter
    for (const y of [1.5, 2.1, 2.7])
      b.add(new THREE.BoxGeometry(cw, 0.05, 0.35), WOOD, {
        position: [cx, y, z0 + 0.2],
      });
    // the grow wall: glass front, purple light bars
    const gx = (GROW.x0 + GROW.x1) / 2;
    const gz = (GROW.z0 + GROW.z1) / 2;
    const gd = GROW.z1 - GROW.z0;
    b.add(new THREE.BoxGeometry(0.04, 2.6, gd), GLASS, {
      position: [GROW.x1, 1.3, gz],
    });
    for (const y of [1.2, 2.5])
      b.add(new THREE.BoxGeometry(0.6, 0.05, gd - 0.2), GROW_LIGHT, {
        position: [gx, y, gz],
      });
    // the shelf sits on the lower light bar: wider and higher so no faces are coplanar
    b.add(new THREE.BoxGeometry(0.66, 0.05, gd - 0.2), WOOD, {
      position: [gx, 1.26, gz],
    });
    // two nooks: an L of couches round a low table on a rug
    NOOKS.forEach(({ table: [tx, tz] }, i) => {
      const side = tx < 0 ? -1 : 1;
      const fabric = i === 0 ? VELVET : PLUM;
      b.add(new THREE.BoxGeometry(2.8, 0.02, 2.8), RUG, {
        position: [tx, 0.01, tz],
      });
      // the long couch against the side wall (x = tx + side * 1.4, with its
      // tall back), and a shorter one along the table's north side
      b.add(new THREE.BoxGeometry(0.9, 0.45, 2.6), fabric, {
        position: [tx + side * 1.4, 0.23, tz],
      });
      b.add(new THREE.BoxGeometry(0.25, 0.55, 2.6), fabric, {
        position: [tx + side * 1.8, 0.65, tz],
      });
      b.add(new THREE.BoxGeometry(2, 0.45, 0.9), fabric, {
        position: [tx + side * 0.2, 0.23, tz - 1.5],
      });
      b.add(new THREE.BoxGeometry(2, 0.55, 0.25), fabric, {
        position: [tx + side * 0.2, 0.65, tz - 1.9],
      });
      // the low table, its brass ashtray and a glass bong
      b.add(new THREE.BoxGeometry(1.1, 0.06, 1.1), WOOD, {
        position: [tx, 0.4, tz],
      });
      for (const [lx, lz] of [
        [-0.45, -0.45],
        [0.45, -0.45],
        [-0.45, 0.45],
        [0.45, 0.45],
      ] as const)
        b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.37, 6), BRASS, {
          position: [tx + lx, 0.19, tz + lz],
        });
      b.add(new THREE.CylinderGeometry(0.09, 0.07, 0.03, 16), BRASS, {
        position: [tx + 0.25, 0.445, tz + 0.2],
      });
      b.add(
        new THREE.LatheGeometry(
          [
            [0.08, 0],
            [0.09, 0.08],
            [0.03, 0.16],
            [0.025, 0.45],
            [0.04, 0.5],
          ].map(([r, y]) => new THREE.Vector2(r, y)),
          14,
        ),
        GLASS,
        { position: [tx - 0.2, 0.43, tz - 0.1] },
      );
    });
    return b.build();
  }, [mural]);
}

/**
 * Jars on the counter, spaced evenly along its length (0.4 m in from each
 * end). JAR_AT rows are [x, y, z, yaw] in meters/radians; y is the counter's
 * glass-case top.
 */
const JAR_COUNT = 10;
const JAR_AT = Array.from(
  { length: JAR_COUNT },
  (_, i) =>
    [
      COUNTER.x0 +
        0.4 +
        i * ((COUNTER.x1 - COUNTER.x0 - 0.8) / (JAR_COUNT - 1)),
      0.62,
      (COUNTER.z0 + COUNTER.z1) / 2,
      i * 0.6,
    ] as const,
);
/** Every other jar gets a rolled joint beside it, offset 0.27 m east and 0.18 m south. */
const JOINT_AT = JAR_AT.filter((_, i) => i % 2 === 0).map(
  ([x, y, z], i) => [x + 0.27, y, z + 0.18, i * 0.4] as const,
);
/**
 * Plants per shelf row on the grow wall; POT_AT rows are [x, y, z, yaw] on two
 * shelves (y = 0 and 1.25 m).
 */
const PLANT_COUNT = 6;
const POT_AT = [0, 1.25].flatMap((y) =>
  Array.from(
    { length: PLANT_COUNT },
    (_, i) =>
      [
        (GROW.x0 + GROW.x1) / 2,
        y,
        GROW.z0 + 0.3 + i * ((GROW.z1 - GROW.z0 - 0.6) / (PLANT_COUNT - 1)),
        i * 0.75,
      ] as const,
  ),
);
/** Each plant sits 0.16 m above its pot. */
const PLANT_AT = POT_AT.map(([x, y, z, yaw]) => [x, y + 0.16, z, yaw] as const);

/** Product models (buds, joints, plants) with instanced glass jars, lids and pots: three instanced draw calls plus the model sets. */
function Stock() {
  const jars = useRef<THREE.InstancedMesh>(null);
  const lids = useRef<THREE.InstancedMesh>(null);
  const pots = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(
    () => ({
      jar: new THREE.CylinderGeometry(0.08, 0.08, 0.2, 14),
      lid: new THREE.CylinderGeometry(0.085, 0.085, 0.04, 14),
      pot: new THREE.CylinderGeometry(0.15, 0.11, 0.18, 12),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
    },
    [geo],
  );
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    JAR_AT.forEach(([x, y, z], i) => {
      jars.current?.setMatrixAt(i, m.makeTranslation(x, y + 0.1, z));
      lids.current?.setMatrixAt(i, m.makeTranslation(x, y + 0.22, z));
    });
    POT_AT.forEach(([x, y, z], i) => {
      pots.current?.setMatrixAt(i, m.makeTranslation(x, y + 0.09, z));
    });
    for (const r of [jars, lids, pots])
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        r.current.computeBoundingSphere();
      }
  }, []);
  return (
    <>
      <instancedMesh ref={jars} args={[geo.jar, GLASS, JAR_COUNT]} />
      <instancedMesh ref={lids} args={[geo.lid, JAR_LID, JAR_COUNT]} />
      <instancedMesh ref={pots} args={[geo.pot, JAR_LID, POT_AT.length]} />
      <ShopSet
        dir="green-haze"
        model="cannabis-bud"
        width={0.14}
        depth={0.14}
        height={0.15}
        paint="#829e4d"
        at={JAR_AT}
      />
      <ShopSet
        dir="green-haze"
        model="cannabis-joints"
        width={0.14}
        depth={0.14}
        height={0.06}
        at={JOINT_AT}
      />
      <ShopSet
        dir="green-haze"
        model="cannabis-plant"
        width={0.49}
        depth={0.49}
        height={0.8}
        paint="#438638"
        at={PLANT_AT}
      />
    </>
  );
}

/** A green neon leaf: seven blades (fan angles in radians), each an outlined
 * diamond from the leaf's base, as polylines for <Neon>. */
function leafPoints(): THREE.Vector3[][] {
  return [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].map((a) => {
    const len = 1 - Math.abs(a) * 0.35;
    const tip = new THREE.Vector3(Math.sin(a) * len, Math.cos(a) * len, 0);
    const side = new THREE.Vector3(Math.cos(a), -Math.sin(a), 0).multiplyScalar(
      0.07,
    );
    const mid = tip.clone().multiplyScalar(0.5);
    return [
      new THREE.Vector3(0, 0, 0),
      mid.clone().add(side),
      tip,
      mid.clone().sub(side),
      new THREE.Vector3(0, 0, 0),
    ];
  });
}

/**
 * Green Haze on Gallery Row, 18+ only: warm white walls with a wood slat back
 * wall, a glass counter of jars, a grow wall under purple lights, two velvet
 * couch nooks, a mushroom mural and a neon leaf. The substances are offered
 * by the dispensary panel (client/inventory/WeedShopPanel.tsx); the door
 * stays shut below the 18+ tier (src/game/core/age.ts) until the age check ships.
 */
export function GreenHaze({ onPick }: { onPick: PickHandler }): JSX.Element {
  const calm = useReducedMotion();
  const mural = useMemo(muralTex, []);
  useEffect(() => () => mural.dispose(), [mural]);
  const shell = useShell(mural);
  // the merged shell's geometries and its per-call mural material
  useEffect(
    () => () => {
      disposeGroup(shell);
      shell.traverse((o) => {
        if (
          isMesh(o) &&
          o.material instanceof THREE.MeshBasicMaterial &&
          o.material.map === mural
        )
          o.material.dispose();
      });
    },
    [shell, mural],
  );
  const fitout = useMemo(buildGreenHazeShop, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const leaf = useMemo(leafPoints, []);
  const glow = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (glow.current && !calm)
      setGraded(glow.current, 5 + Math.sin(clock.elapsedTime * 0.8) * 1.2);
  });
  return (
    <>
      <color attach="background" args={["#08120c"]} />
      <fog attach="fog" args={["#26201a", 9, 24]} />
      <hemisphereLight args={["#fff0dc", "#3a2a3a", 1.5]} />
      <pointLight
        position={[0, 3.4, 1]}
        color="#ffd8a0"
        intensity={7}
        distance={14}
      />
      <pointLight
        ref={glow}
        position={[GROW.x1 + 0.6, 2, (GROW.z0 + GROW.z1) / 2]}
        color={PURPLE}
        intensity={5}
        distance={7}
      />
      <Floor
        width={W}
        depth={D}
        color="#ffffff"
        map={CONCRETE}
        texture={{ id: "brushed_concrete", scale: 0.5 }}
        matte
        roughness={0.5}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["green-haze"]} color={GREEN} />
      <primitive object={shell} />
      <primitive object={fitout} />
      <ShopSet
        dir="food"
        model="potted_plant_04"
        width={0.6}
        depth={0.6}
        height={1.3}
        at={PLANTERS.map(([x, z]) => [x, 0, z, 0] as const)}
      />
      <Stock />
      <group position={[-3.4, 2.7, z0 + 0.09]} scale={0.7}>
        {leaf.map((pts, i) => (
          <Neon key={i} points={pts} color={GREEN} k={3} radius={0.02} />
        ))}
      </group>
      <NeonText
        text="GREEN HAZE"
        color={GREEN}
        font={MARQUEE}
        width={4.4}
        k={3.2}
        position={[1.2, 3.4, z0 + 0.09]}
      />
      <NeonText
        text="stay lifted"
        color={PURPLE}
        font={SCRIPT}
        width={2.2}
        k={2.6}
        position={[1.2, 2.75, z0 + 0.09]}
        flicker
      />
      <NeonText
        text="18+"
        color="#ff4fb3"
        font={MARQUEE}
        width={0.9}
        k={3}
        position={[x0 + 0.05, 3.2, 3.6]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <Sparkles
        count={90}
        scale={[W - 1, 2.6, D - 1]}
        position={[0, 1.8, 0]}
        size={3}
        speed={calm ? 0 : 0.12}
        color="#d8ffe0"
        opacity={0.35}
      />
      <TalkingNpc
        name="Jade"
        role="budtender"
        look={BUDTENDER_LOOK}
        mood="idle"
        at={[BUDTENDER[0], 0, BUDTENDER[1]]}
        rot={0}
        seed={391}
        greet
        context={{ venue: "green-haze", neighborhood: "arts-district" }}
      />
      {/* a regular stretched out on the west couch: tapping her takes the day's free gift (takeGift, once per day) */}
      <TalkingNpc
        name="Sage"
        role="regular"
        look={LOUNGER}
        mood="sit"
        hold="sit-reclined"
        at={[SAGE_SEAT[0], 0.45 - 0.48, SAGE_SEAT[1]]}
        rot={Math.PI / 2}
        seed={392}
        context={{ venue: "green-haze", neighborhood: "arts-district" }}
        onTap={() => {
          takeGift();
        }}
      />
      {REGULARS.map((r, i) => (
        <group key={i} position={r.at} rotation-y={r.rot}>
          <CrowdFigure look={r.look} move="chatting" seed={393 + i} />
        </group>
      ))}
    </>
  );
}
