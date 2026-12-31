// The Skylark rooftop bar, built like a Lower Manhattan one: a wood deck behind
// a painted parapet and glass rails, a pergola over a reclaimed-wood bar with
// a marble top, patio heaters, picnic and cafe tables, planters, a fire pit
// and string lights, with the city all round and below at the hour on the
// city clock (see real/RoofSky.tsx). The rails, pergola, bar and signs are one
// merged Kit (./rooftop/build.ts). The bartender's tap calls drink("cocktail")
// (a mocktail below the 18+ tier); the Last Call hotspot at the end of the bar
// ("skylark-bar" in src/game/hotspots.ts) is offered by ui/panels/VenueGames.tsx,
// not drawn here.

import { setGraded } from "./lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec3 } from "../../../game/venues/water/amusementPark.ts";
import {
  BAR,
  DJ_BOOTH,
  FEATHER_BAR,
  FIRE,
  KIOSK,
  LOUNGE_CHAIRS,
  PERGOLA,
  PICNIC_AT,
  SOFA,
  STOOL_XS,
  STOOL_Z,
} from "../../../game/venues/nightlife/rooftop.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { drink } from "../../effects/drunk.ts";
import { useReducedMotion } from "../../motion.ts";
import { Bulbs } from "../water/amusementpark/Bulbs.tsx";
import { Kit } from "../shops/food/real/kit.ts";
import { WINDOWS } from "../activities/plaza/Sky.tsx";
import { RoofSky } from "../real/RoofSky.tsx";
import { SkylarkNpcs } from "./rooftop/Npcs.tsx";
import {
  buildRoof,
  LOBBY_Z,
  RAIL_X,
  RAIL_Z,
  STREET_Y,
} from "./rooftop/build.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { hdr } from "../shared/materials.ts";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Bottles, type ShelfRow } from "../shared/Bottles.tsx";
import { surface } from "../../city/worldTexture.ts";

// Shared materials (module level so the pieces batch): dark wood for the
// elevator kiosk walls, rough stone for the fire pit bowl.
const KIOSK_PANEL = surface("wood_plank_wall", {
  scale: 0.8,
  color: "#5a4a40",
  roughness: 0.8,
});
const STONE = surface("rock_face", { scale: 1.5, color: "#a8949c" });

// two tiers of bottles on the back cabinet (north end, behind BAR): one on its
// top, one on a riser. y and z are meters; z is the room z of each row.
const ROWS: readonly ShelfRow[] = [
  { x0: BAR.x0 + 0.2, x1: BAR.x1 - 0.2, y: 1, z: -5.68, count: 22 },
  { x0: BAR.x0 + 0.3, x1: BAR.x1 - 0.3, y: 1.22, z: -5.86, count: 20 },
];

/**
 * Towers all round, below and about the deck, as one merged mesh: lit windows
 * tiled at one size on every face (UV scaled so 4 m of wall repeats the window
 * tile). 64 towers on a ring 26-106 m out, placed by a fixed pseudo-random
 * hash of the index so the skyline is the same every visit. Heights are
 * relative to STREET_Y (the street, 30 m below the deck).
 */
function skylineGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 64; i++) {
    const n = Math.sin(i * 12.9898) * 43758.5453;
    const r = n - Math.floor(n);
    const a = (i / 64) * Math.PI * 2 + r * 0.08;
    const dist = 26 + ((r * 7.1) % 1) * 80;
    const w = 6 + ((r * 3.7) % 1) * 9;
    const d = 6 + ((r * 5.3) % 1) * 9;
    // near towers top out below the deck, so you look down on them; the
    // far ones rise above it, round the horizon
    const h = dist > 60 ? 30 + ((r * 9.7) % 1) * 40 : 14 + ((r * 9.7) % 1) * 14;
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, uv.getX(k) * (w / 4), uv.getY(k) * (h / 4));
    g.translate(Math.sin(a) * dist, STREET_Y + h / 2, Math.cos(a) * dist);
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Skyline parts have mismatched attributes.");
  return merged;
}

// z (meters) of the posts the festoon strands pass through, north to south
const POST_ZS = [-5.8, -3.2, -0.6, 2, 4.5, 6.9];

/** Festoon strands zigzagging rail to rail between posts, sagging midway. */
function festoons(): { bulbs: Vec3[]; wires: Float32Array } {
  const zs = POST_ZS;
  const bulbs: Vec3[] = [];
  const wire: number[] = [];
  for (let k = 0; k < zs.length - 1; k++) {
    // one strand: rail to rail across the deck; the next strand starts at that
    // rail and returns, so the strands zigzag
    {
      const [x0, x1] = k % 2 ? [RAIL_X, -RAIL_X] : [-RAIL_X, RAIL_X];
      const z0 = zs[k];
      const z1 = zs[k + 1];
      const at = (t: number): Vec3 => [
        x0 + (x1 - x0) * t,
        3.5 - Math.sin(Math.PI * t) * 0.7,
        z0 + (z1 - z0) * t,
      ];
      for (let i = 1; i < 16; i++) bulbs.push(at(i / 16));
      for (let i = 0; i < 16; i++)
        wire.push(...at(i / 16), ...at((i + 1) / 16));
    }
  }
  return { bulbs, wires: new Float32Array(wire) };
}

/**
 * String-light festoons, built once at module load: sagging wires strung rail
 * to rail, with a bulb every 1/16 of each span.
 */
const FESTOONS = festoons();
/** Warm bulb tints (sRGB hex), picked per bulb. */
const BULB_COLORS = ["#ffc878", "#ffb45a", "#ffd9a0"];

/** The elevator kiosk in the south-west corner: dark panelling, brass doors in
 * a glowing frame, and the bar's name in neon over them. */
function Kiosk() {
  const width = KIOSK.x1 - KIOSK.x0;
  return (
    <group position={[(KIOSK.x0 + KIOSK.x1) / 2, 0, KIOSK.front + 0.6]}>
      <mesh position-y={1.45} material={KIOSK_PANEL}>
        <boxGeometry args={[width, 2.9, 1.2]} />
      </mesh>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} position={[x, 1.15, -0.62]}>
          <boxGeometry args={[0.82, 2.3, 0.04]} />
          <meshStandardMaterial
            color="#c9a26a"
            metalness={0.9}
            roughness={0.35}
          />
        </mesh>
      ))}
      <mesh position={[0, 1.2, -0.61]}>
        <boxGeometry args={[1.9, 2.5, 0.02]} />
        <meshBasicMaterial color={hdr("#7fd8ff", 1.6)} toneMapped={false} />
      </mesh>
      <NeonText
        text="Skylark"
        color="#7fd8ff"
        font={SCRIPT}
        width={2.8}
        k={3.4}
        position={[0, 2.62, -0.64]}
        rotation-y={Math.PI}
      />
    </group>
  );
}

/** The fire pit: a stone bowl with flames that lick and a light that flickers. */
function FirePit() {
  const calm = useReducedMotion();
  const flames = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = flames.current;
    // flames lick by scaling each cone's height; frozen under reduced motion
    if (g && !calm)
      for (let i = 0; i < g.children.length; i++)
        g.children[i].scale.y = 1 + Math.sin(t * (7 + i * 2.3) + i) * 0.25;
    if (light.current)
      setGraded(
        light.current,
        3 + (calm ? 0 : Math.sin(t * 11) * 0.5 + Math.sin(t * 6.7) * 0.4),
      );
  });
  return (
    <group position={[FIRE[0], 0, FIRE[1]]}>
      <mesh position-y={0.2} material={STONE}>
        <cylinderGeometry args={[0.45, 0.38, 0.4, 20]} />
      </mesh>
      <group ref={flames} position-y={0.4}>
        {[
          [0, 0, 0.42],
          [0.12, 0.06, 0.3],
          [-0.1, -0.08, 0.34],
        ].map(([x, z, h], i) => (
          <mesh key={i} position={[x, h / 2, z]}>
            <coneGeometry args={[0.11, h, 8]} />
            <meshBasicMaterial
              color={hdr(i ? "#ffb02e" : "#ff6a2a", 2.4)}
              toneMapped={false}
              transparent
              opacity={0.9}
            />
          </mesh>
        ))}
      </group>
      <pointLight
        ref={light}
        position={[0, 1, 0]}
        color="#ff8a3d"
        intensity={3}
        distance={6}
      />
    </group>
  );
}

/** The Meshy feather bar and star pergola, each in its own asset slot so a
 * failed load leaves the deck as it was. Satin metals go black at night with
 * no environment map to reflect, so their metalness is lowered. */
function Decor() {
  const [bx, bz] = FEATHER_BAR.at;
  const [px, pz] = PERGOLA.at;
  return (
    <>
      <AssetSlot>
        <Prop
          model="skylark-feather-bar"
          dir={meshyDir("skylark-feather-bar")}
          width={FEATHER_BAR.width}
          depth={FEATHER_BAR.depth}
          height={FEATHER_BAR.height}
          metalness={0.2}
          position={[bx, 0, bz]}
        />
      </AssetSlot>
      <AssetSlot>
        <Prop
          model="skylark-star-pergola"
          dir={meshyDir("skylark-star-pergola")}
          width={2.57}
          depth={2.11}
          height={PERGOLA.height}
          metalness={0.2}
          position={[px, 0, pz]}
        />
      </AssetSlot>
    </>
  );
}

/** Stools, sofa, loveseats, DJ booth, tables and planters (Poly Haven and house models). */
function Furniture() {
  const stools = useMemo(
    () => STOOL_XS.map((x) => [x, 0, STOOL_Z - 0.05, Math.PI] as const),
    [],
  );
  return (
    <Suspense fallback={null}>
      <PropSet
        model="bar_chair_round_01"
        dir="food"
        width={0.45}
        depth={0.45}
        height={1.0}
        allParts
        at={stools}
      />
      <Prop
        model="sofa"
        width={3}
        depth={0.95}
        height={0.85}
        yaw={Math.PI / 2}
        position={[SOFA.at[0], 0, SOFA.at[1]]}
      />
      {/* two cream loveseats round the fire (House Interior Pack) */}
      {LOUNGE_CHAIRS.map(({ at, yaw }) => (
        <Prop
          key={at.join()}
          model="sofa-small"
          dir="home"
          width={1.0}
          depth={0.85}
          height={0.9}
          yaw={yaw}
          paint="#e8dcc6"
          position={[at[0], 0, at[1]]}
        />
      ))}
      <Prop
        model="dj-booth"
        width={DJ_BOOTH.x1 - DJ_BOOTH.x0}
        depth={DJ_BOOTH.z1 - DJ_BOOTH.z0}
        height={1.15}
        position={[
          (DJ_BOOTH.x0 + DJ_BOOTH.x1) / 2,
          0,
          (DJ_BOOTH.z0 + DJ_BOOTH.z1) / 2,
        ]}
      />
      <Prop
        model="wooden_picnic_table"
        dir="nightlife"
        width={1.8}
        depth={1.6}
        height={0.8}
        position={[PICNIC_AT[0], 0, PICNIC_AT[1]]}
      />
      <Prop
        model="outdoor_table_chair_set_01"
        dir="nightlife"
        width={1.6}
        depth={1.6}
        height={0.95}
        position={[-1.6, 0, 4.4]}
      />
      <PropSet
        model="planter_box_03"
        dir="nightlife"
        width={1.2}
        depth={0.5}
        height={0.9}
        allParts
        at={[
          [-7.6, 0, -3.6, Math.PI / 2],
          [7.6, 0, -1.2, Math.PI / 2],
          [7.6, 0, 3.6, Math.PI / 2],
          [7.6, 0, -4.4, Math.PI / 2],
          [-4.4, 0, 6.4, 0],
        ]}
      />
    </Suspense>
  );
}

/**
 * The Skylark: a rooftop bar 30 m over Nightlife Row. A wooden deck behind
 * a parapet and glass rails, string lights zigzagging overhead, the city lit
 * up all round and below at the hour of the city clock, a bar under a
 * pergola, a sofa by the fire pit, standing tables and a DJ in the corner.
 */
export function RooftopBar({ onPick }: { onPick: PickHandler }) {
  const skyline = useMemo(skylineGeometry, []);
  const roof = useMemo(() => {
    const kit = new Kit();
    buildRoof(kit);
    return kit.build();
  }, []);
  const light = useDaylight();
  // neon above 0.4 means dusk or night: the string lights come on and the bar
  // light brightens
  const evening = light.neon > 0.4;
  const wires = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(FESTOONS.wires, 3));
    return g;
  }, []);
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={STREET_Y}
        fog={[50, 190]}
        fill={0.55}
        sun={2.4}
      />
      <pointLight
        position={[(BAR.x0 + BAR.x1) / 2, 2.4, BAR.front + 0.8]}
        color="#ffb070"
        intensity={evening ? 4 : 1}
        distance={8}
      />
      <Floor
        width={RAIL_X * 2}
        depth={LOBBY_Z - RAIL_Z}
        center={[0, (LOBBY_Z + RAIL_Z) / 2]}
        color="#c8b090"
        texture={{ id: "wood_floor_deck", scale: 0.6 }}
        matte
        roughness={0.8}
        low={{ metalness: 0, roughness: 0.85 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["rooftop-bar"]} color="#7fd8ff" />
      <primitive object={roof} />
      <Bottles rows={ROWS} seed={11} />
      <Kiosk />
      <FirePit />
      <Furniture />
      {evening && (
        <>
          <Bulbs points={FESTOONS.bulbs} colors={BULB_COLORS} radius={0.045} />
          <lineSegments geometry={wires}>
            <lineBasicMaterial color="#6a5a50" />
          </lineSegments>
        </>
      )}
      <Decor />
      <SkylarkNpcs onDrink={orderCocktail} />
    </>
  );
}

// Default for the bartender's tap (age-gated by drink()); declared last, used at render.
const orderCocktail = () => drink("cocktail");
