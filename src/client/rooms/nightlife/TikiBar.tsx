// The Coconut Grove tiki bar on Beachside, built like a classic one: bamboo
// and tapa-cloth walls, a low thatch ceiling, a bamboo-clad bar under a
// thatch canopy with a shelf of tiki mugs, blowfish lamps, wooden lanterns,
// peacock chairs, rattan lounges round a fire bowl and the open back onto a
// painted sunset. The shell, bar and lounges are one merged Kit
// (./tikibar/build.ts); torch and fire flames share its FLAME material, so
// their flicker in useFrame moves them all at once. Layout comes from
// src/game/venues/nightlife/tikiBar.ts. There is no drink hook here: Malia only
// chats, so nothing in the room is age-gated.

import { setGraded } from "./lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  BAR,
  BARTENDER,
  BOUNDS,
  FIRE,
  STOOL_XS,
  STOOL_Z,
} from "../../../game/venues/nightlife/tikiBar.ts";
import { useReducedMotion } from "../../motion.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { Bottles } from "../shared/Bottles.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex } from "../shared/materials.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { BACK_Z, buildTiki, FLAME } from "./tikibar/build.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (the open back), z1 south (the door).
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

// Malia's look; the two regulars below reuse it with their own skin, hair and outfit.
const BARTENDER_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "mermaid",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "sundress",
  outfitColor: "#ffb02e",
  shadow: "#3fe0d0",
};
const REGULARS: readonly Look[] = [
  {
    ...BARTENDER_LOOK,
    skin: "#f3d4c4",
    hairStyle: "waves",
    hairColor: "#f1d78f",
    outfit: "cargo-crop",
    outfitColor: "#ff2f9a",
  },
  {
    ...BARTENDER_LOOK,
    skin: "#c48d68",
    hairStyle: "coils",
    hairColor: "#4a2a1c",
    outfit: "hoodie-bikers",
    outfitColor: "#3fe0d0",
  },
];

/**
 * A 512x256 sunset over the water for the open back of the bar: sky gradient
 * and sun disc in the top 160 px, sea and the sun's glitter road below.
 */
function sunsetTex() {
  return canvasTex(512, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 160);
    sky.addColorStop(0, "#3a1a6a");
    sky.addColorStop(0.5, "#ff5a8a");
    sky.addColorStop(1, "#ffb24a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = "#fff0a0";
    ctx.beginPath();
    ctx.arc(300, 160, 46, Math.PI, 0);
    ctx.fill();
    const sea = ctx.createLinearGradient(0, 160, 0, 256);
    sea.addColorStop(0, "#ff7a6a");
    sea.addColorStop(0.15, "#2a4a8a");
    sea.addColorStop(1, "#0a1a3a");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 160, 512, 96);
    // the sun's road across the water
    ctx.fillStyle = "rgba(255,220,140,0.55)";
    for (let y = 164; y < 256; y += 6) {
      const w = 60 - (y - 160) * 0.3 + ((y * 7) % 13);
      ctx.fillRect(300 - w / 2, y, w, 2);
    }
  });
}

/**
 * Back-bar shelf rows on the back counter at z = BACK_Z: heights in meters,
 * each holding `count` bottles between the bar's ends (inset 0.3 m).
 */
const SHELF_ROWS = [1.3, 1.75].map((y) => ({
  x0: BAR.x0 + 0.3,
  x1: BAR.x1 - 0.3,
  y,
  z: BACK_Z,
  count: 16,
}));

/**
 * The Coconut Grove on Beachside: a bamboo bar under a thatched
 * canopy, tiki totems and torches, blowfish lamps and floats glowing
 * overhead, rattan lounges round a fire bowl and the open back looking out
 * at the sunset. Malia pours.
 */
export function TikiBar({ onPick }: { onPick: PickHandler }): JSX.Element {
  const calm = useReducedMotion();
  const sunset = useMemo(sunsetTex, []);
  useEffect(() => () => sunset.dispose(), [sunset]);
  const room = useMemo(() => {
    const kit = new Kit();
    buildTiki(kit);
    return kit.build();
  }, []);
  const fire = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (calm) return;
    // one flicker factor f (about 0.87-1.13) drives the shared flame color and the fire light
    const t = clock.elapsedTime;
    const f = 1 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05;
    FLAME.color.setRGB(3 * f, 1.8 * f, 0.5 * f);
    if (fire.current) setGraded(fire.current, 7 * f);
  });
  const stools = useMemo(
    () => STOOL_XS.map((x) => [x, 0, STOOL_Z, Math.PI] as const),
    [],
  );
  return (
    <>
      <color attach="background" args={["#1c0e1c"]} />
      <fog attach="fog" args={["#2a1220", 16, 38]} />
      <hemisphereLight args={["#ffc090", "#2a1818", 0.3]} />
      <pointLight
        position={[-1, 2.5, -3.4]}
        color="#ffa040"
        intensity={5}
        distance={10}
      />
      <pointLight
        ref={fire}
        position={[FIRE[0], 1.2, FIRE[1]]}
        color="#ff8a3d"
        intensity={7}
        distance={8}
      />
      <pointLight
        position={[-4, 2.4, 3]}
        color="#ff7a3a"
        intensity={2}
        distance={8}
      />
      <Floor
        width={W}
        depth={D}
        color="#3a3430"
        texture={{ id: "dark_wooden_planks", scale: 0.5 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.75 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["tiki-bar"]} color="#ffb02e" />
      <primitive object={room} />
      <mesh position={[0, 3, z0 - 9]}>
        <planeGeometry args={[W * 2.4, W * 1.2]} />
        <meshBasicMaterial map={sunset} fog={false} />
      </mesh>
      <Bottles rows={SHELF_ROWS} seed={33} />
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
          model="brass_goblets"
          dir="nightlife"
          width={0.3}
          depth={0.2}
          height={0.12}
          allParts
          at={[-3.4, -0.6, 1.8].map((x) => [x, 1.1, BAR.z1 - 0.15, 0] as const)}
        />
        <PropSet
          model="wooden_lantern_01"
          dir="nightlife"
          width={0.3}
          depth={0.3}
          height={0.5}
          allParts
          at={[
            [x0 + 1.2, 0, 2, 0],
            [x1 - 1.2, 0, -5.5, 0],
          ]}
        />
        <Prop
          model="ocean_buoy"
          dir="shops"
          width={0.5}
          depth={0.5}
          height={0.6}
          position={[x0 + 0.4, 1.9, 2.6]}
        />
        <PropSet
          model="wicker_basket_01"
          dir="food"
          width={0.6}
          depth={0.6}
          height={0.5}
          allParts
          at={[
            [x1 - 1.0, 0, 6.2, 0.5],
            [x0 + 1.0, 0, 6.2, 1.2],
          ]}
        />
        <PropSet
          model="potted_plant_04"
          dir="food"
          width={0.8}
          depth={0.8}
          height={1.8}
          allParts
          at={[
            [-5, 0, z1 - 0.5, 0],
            [5, 0, z1 - 0.5, 2],
          ]}
        />
      </Suspense>
      <TalkingNpc
        name="Malia"
        role="bartender"
        look={BARTENDER_LOOK}
        mood="idle"
        at={[BARTENDER[0], 0, BARTENDER[1]]}
        rot={0}
        seed={491}
        greet
        context={{ venue: "tiki-bar", neighborhood: "beachside" }}
      />
      <group position={[-7, 0, -5.4]} rotation-y={0.6}>
        <CrowdFigure
          look={REGULARS[0] ?? BARTENDER_LOOK}
          move="salsa"
          seed={492}
        />
      </group>
      <group position={[-6.2, 0, -4.4]} rotation-y={-2.5}>
        <CrowdFigure
          look={REGULARS[1] ?? BARTENDER_LOOK}
          move="chatting"
          seed={493}
        />
      </group>
    </>
  );
}
