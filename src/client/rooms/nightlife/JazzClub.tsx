// The Midnight Horn jazz club (uptown on Park Avenue, styled like a Greenwich
// Village basement club):
// brick hung with framed black-and-white photos, a low black ceiling with
// exposed pipe, a wood stage with a four-piece band under amber spots, red
// velvet drapes, round candlelit tables with bentwood chairs and a marble bar
// with a wall of bottles. The shell, stage, band gear and bar are one merged
// Kit (./jazz/build.ts); tables, chairs, stools and a radio are Poly Haven
// models. Positions come from src/game/venues/nightlife/jazzClub.ts. Only the
// candle glow light (frozen under reduced motion) and the flickering neon sign
// animate. The back (north) wall carries a Meshy brass sculpture behind the
// band. There is no bartender or drink hook here; the back-bar bottles use the
// tier-aware labels in shared/Bottles.tsx.

import { setGraded } from "./lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, type JSX } from "react";
import type * as THREE from "three";
import {
  BAND,
  BAR,
  BOUNDS,
  SCULPTURE,
  STAGE,
  STOOL_X,
  STOOL_ZS,
  TABLES,
} from "../../../game/venues/nightlife/jazzClub.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { buildJazz } from "./jazz/build.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Bottles } from "../shared/Bottles.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";

const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

/** The band: the pianist, the bassist, the drummer and the horn player. */
const PIANIST: Look = {
  skin: "#633c29",
  hairStyle: "top-knot",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#141018",
  shadow: "#ffb02e",
};
const BAND_LOOKS: readonly Look[] = [
  PIANIST,
  {
    skin: "#e6b48e",
    hairStyle: "bob",
    hairColor: "#7b4dff",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "jeans",
    outfitColor: "#141018",
    shadow: "#d23cff",
  },
  {
    skin: "#94603f",
    hairStyle: "afro",
    hairColor: "#1b1014",
    lips: "lips-90s-caramel-ombre",
    brows: "brows-fox-snatched",
    outfit: "flares",
    outfitColor: "#ffb02e",
    shadow: "#ffb02e",
  },
  {
    skin: "#f3d4c4",
    hairStyle: "waves",
    hairColor: "#f1d78f",
    lips: "lips-burgundy-cherry",
    brows: "brows-feathered-honey",
    outfit: "mini",
    outfitColor: "#9b5cff",
    shadow: "#ff2f9a",
  },
];
/**
 * Dance clip per band member, in stage order (the band chatting, grooving and
 * clapping between sets).
 */
const BAND_MOVES = ["chatting", "groove", "clap", "groove"] as const;

/**
 * The back-bar's shelves, against the east wall behind the counter. Rows are
 * in <Bottles>' frame: x runs along the wall (room z, hence BAR.z0..z1), z out
 * from it; y is shelf height in meters.
 */
const SHELF_ROWS = [1.3, 1.85, 2.4].map((y) => ({
  x0: BAR.z0 + 0.3,
  x1: BAR.z1 - 0.3,
  y,
  z: 0.05,
  count: 16,
}));

/**
 * The Midnight Horn on Park Avenue: brick behind a low stage where a
 * four-piece band plays under amber spots, framed photos on the walls,
 * candlelit two-tops and a marble bar with a wall of bottles.
 */
export function JazzClub({ onPick }: { onPick: PickHandler }): JSX.Element {
  const calm = useReducedMotion();
  const room = useMemo(() => {
    const kit = new Kit();
    buildJazz(kit);
    return kit.build();
  }, []);
  const glow = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    // candlelight breathing over the room: intensity 4 +/- 0.4, about 4.8 s a cycle
    if (glow.current && !calm)
      setGraded(glow.current, 4 + Math.sin(clock.elapsedTime * 1.3) * 0.4);
  });
  const stools = useMemo(
    () => STOOL_ZS.map((z) => [STOOL_X, 0, z, Math.PI / 2] as const),
    [],
  );
  // each two-top: the seated chair (south, facing the table) and its partner
  const chairs = useMemo(
    () =>
      TABLES.flatMap(([x, z]) => [
        [x, 0, z + 0.85, Math.PI] as const,
        [x, 0, z - 0.85, 0] as const,
      ]),
    [],
  );
  return (
    <>
      <color attach="background" args={["#070509"]} />
      <fog attach="fog" args={["#0e0a12", 10, 26]} />
      <hemisphereLight args={["#a8a0b8", "#2a1010", 0.22]} />
      <pointLight
        position={[2.5, 2.9, -4.5]}
        color="#ffb868"
        intensity={8}
        distance={9}
      />
      <pointLight
        ref={glow}
        position={[-1, 2, 1]}
        color="#ffb24a"
        intensity={4}
        distance={10}
      />
      <pointLight
        position={[6.6, 2.4, 0]}
        color="#ff9a4a"
        intensity={3}
        distance={7}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, (z0 + z1) / 2]}
        color="#6a5446"
        texture={{ id: "dark_wooden_planks", scale: 0.5 }}
        matte
        roughness={0.65}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["jazz-club"]} color="#ffb070" />
      <primitive object={room} />
      <group position={[x1 - 0.2, 0, 0]} rotation-y={-Math.PI / 2}>
        <Bottles rows={SHELF_ROWS} seed={11} />
      </group>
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
        <PropSet
          model="round_wooden_table_01"
          dir="nightlife"
          width={0.8}
          depth={0.8}
          height={0.76}
          allParts
          at={TABLES.map(([x, z]) => [x, 0, z, 0] as const)}
        />
        <PropSet
          model="dining_chair_02"
          dir="nightlife"
          width={0.45}
          depth={0.45}
          height={0.9}
          allParts
          at={chairs}
        />
        <Prop
          model="vintage_radio_transceiver"
          dir="shops"
          width={0.3}
          depth={0.2}
          height={0.25}
          yaw={-Math.PI / 2}
          position={[x1 - 0.2, 1.3, 2.2]}
        />
      </Suspense>
      {/* the Meshy brass sculpture behind the band; its brass is toned down
          so the amber spots light it instead of leaving it black */}
      <AssetSlot>
        <Prop
          model="jazz-club-brass-wall-sculpture"
          dir={meshyDir("jazz-club-brass-wall-sculpture")}
          width={SCULPTURE.width}
          depth={SCULPTURE.depth}
          height={SCULPTURE.height}
          metalness={0.3}
          position={[SCULPTURE.x, SCULPTURE.bottom, z0 + SCULPTURE.depth / 2]}
        />
      </AssetSlot>
      {BAND.map((m, i) => (
        <group
          key={m.part}
          position={[m.at[0], STAGE.height, m.at[1]]}
          // the pianist (first) faces north to her piano; the rest face south
          // toward the room
          rotation-y={i === 0 ? Math.PI : 0}
        >
          <CrowdFigure
            look={BAND_LOOKS[i] ?? PIANIST}
            move={BAND_MOVES[i]}
            seed={461 + i}
          />
        </group>
      ))}
      <NeonText
        text="the midnight horn"
        color="#ff9a4a"
        font={SCRIPT}
        width={3.2}
        k={2.4}
        position={[0, 2.5, z0 + 0.05]}
        flicker
      />
    </>
  );
}
