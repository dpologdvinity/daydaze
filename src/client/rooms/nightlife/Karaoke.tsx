// The Karaoke Loft scene, built like a Koreatown singing room: acoustic fabric
// and mirrored walls (one merged Kit, ./karaoke/build.ts), plum banquettes with
// low tables, a stage with mic and footlights, a mirror ball and the lyric
// screen with its bouncing ball. The screen shows notes, never lyrics. Tapping
// the server Jo (./karaoke/Npcs.tsx) calls drink("cocktail"), which serves a
// mocktail below the 18+ tier. The singing session itself lives in
// ./karaoke/Stage.tsx and ./karaoke/session.ts.

import { setGraded } from "./lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { MIC, STAGE } from "../../../game/karaoke/karaoke.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { drink } from "../../effects/drunk.ts";
import { useReducedMotion } from "../../motion.ts";
import { KaraokeNpcs } from "./karaoke/Npcs.tsx";
import { SingStage } from "./karaoke/Stage.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { type Beam, Beams } from "../shared/Beams.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex, hdr } from "../shared/materials.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { buildKaraoke, CART_AT } from "./karaoke/build.ts";
import { MirrorBall } from "./pulse/Set.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Bottles, type ShelfRow } from "../shared/Bottles.tsx";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";

/**
 * Side walls at x = ±WALL_X and the back wall at z = BACK_Z, in meters; VIOLET
 * and PINK are the neon accents (sRGB hex).
 */
const WALL_X = 5.8;
const BACK_Z = -6;
const VIOLET = "#b06bff";
const PINK = "#ff6ac8";
/** The lyric screen: width, height and center height in meters (it hangs just in front of the back wall). */
const SCREEN = { w: 4.4, h: 2.3, y: 2.6 } as const;

// Two short (length 1.1 x the cone) beams from the ceiling toward the mic.
const BEAMS: readonly Beam[] = [
  { position: [-2.4, 4.2, -1.5], color: PINK, phase: 0, length: 1.1 },
  { position: [2.4, 4.2, -1.5], color: VIOLET, phase: 2, length: 1.1 },
];

// the lyric screen: a dusk gradient, a stave of notes for the ball to
// bounce along and a title band. No words: you sing your own.
const SCREEN_TEX = canvasTex(512, 256, (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#2a0a4a");
  g.addColorStop(1, "#ff4f8a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  for (let y = 120; y <= 200; y += 20) ctx.fillRect(40, y, 432, 2);
  ctx.fillStyle = "#fff1fb";
  ctx.font = "700 64px serif";
  ctx.textAlign = "center";
  const notes = ["♪", "♫", "♪", "♩", "♫", "♪"];
  notes.forEach((n, i) => ctx.fillText(n, 80 + i * 70, 150 + ((i * 37) % 50)));
  ctx.font = "700 34px sans-serif";
  ctx.fillText("♥  KARAOKE LOFT  ♥", 256, 60);
});

/** The ball hops note to note across the screen, and the progress bar
 * fills under it. */
function Screen() {
  const calm = useReducedMotion();
  const ball = useRef<THREE.Mesh>(null);
  const bar = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    const beat = (t * 1.6) % 6;
    const hop = beat % 1;
    if (ball.current) {
      ball.current.position.x =
        -SCREEN.w * 0.34 + Math.floor(beat) * SCREEN.w * 0.137 + hop * 0.6;
      ball.current.position.y = 0.15 + Math.sin(hop * Math.PI) * 0.35;
    }
    if (bar.current) bar.current.scale.x = Math.max(0.001, (t * 0.05) % 1);
  });
  return (
    <group position={[0, SCREEN.y, BACK_Z + 0.08]}>
      <mesh position-z={-0.03}>
        <boxGeometry args={[SCREEN.w + 0.2, SCREEN.h + 0.2, 0.05]} />
        <meshStandardMaterial color="#0a0610" roughness={0.4} />
      </mesh>
      <mesh>
        <planeGeometry args={[SCREEN.w, SCREEN.h]} />
        <meshBasicMaterial map={SCREEN_TEX} toneMapped={false} />
      </mesh>
      <mesh ref={ball} position-z={0.05}>
        <sphereGeometry args={[0.08, 16, 10]} />
        <meshBasicMaterial color={hdr("#ffe28a", 2.4)} toneMapped={false} />
      </mesh>
      {/* the progress bar grows from its left end, the group's pivot */}
      <group
        ref={bar}
        position={[-SCREEN.w * 0.4, -SCREEN.h * 0.4, 0.03]}
        scale-x={0.001}
      >
        <mesh position-x={SCREEN.w * 0.4}>
          <boxGeometry args={[SCREEN.w * 0.8, 0.05, 0.01]} />
          <meshBasicMaterial color={hdr(PINK, 2)} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

// Bottles on the two shelves of the drinks cart at CART_AT (./karaoke/build.ts),
// unrotated: x along world x, z in world z, y shelf height in meters.
const ROWS: readonly ShelfRow[] = [0.42, 0.86].map((y) => ({
  x0: CART_AT[0] - 0.45,
  x1: CART_AT[0] + 0.45,
  y,
  z: CART_AT[1] - 0.05,
  count: 7,
}));

/** The stage's glowing front edge, footlights and the mic stand (props only). */
function Stage() {
  const w = STAGE.x1 - STAGE.x0;
  const lights = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
  return (
    <>
      <mesh position={[0, STAGE.height, STAGE.z1]}>
        <boxGeometry args={[w, 0.025, 0.04]} />
        <meshBasicMaterial color={hdr(PINK, 3)} toneMapped={false} />
      </mesh>
      {/* footlights along the stage's front edge */}
      {lights.map((x) => (
        <mesh
          key={x}
          position={[x, STAGE.height + 0.01, STAGE.z1 - 0.12]}
          rotation-x={-Math.PI / 2}
        >
          <circleGeometry args={[0.07, 12]} />
          <meshBasicMaterial color={hdr("#ffe2b0", 2.2)} toneMapped={false} />
        </mesh>
      ))}
      {/* the mic stand, just behind where the singer stands */}
      <group position={[MIC[0], STAGE.height, MIC[1] - 0.35]}>
        <mesh position-y={0.75}>
          <cylinderGeometry args={[0.012, 0.012, 1.5, 6]} />
          <meshStandardMaterial
            color="#c9c9d4"
            metalness={0.9}
            roughness={0.3}
          />
        </mesh>
        <mesh position={[0, 1.5, 0.08]} rotation-x={0.6}>
          <capsuleGeometry args={[0.025, 0.1, 4, 8]} />
          <meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position-y={0.01} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.16, 16]} />
          <meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} />
        </mesh>
      </group>
    </>
  );
}

/** The Sapphire Encore trophy (Meshy, 28 cm) fitted at 2x, on a deeper brass
 * stretch of the east drinks ledge between the two booths, in front of a lit
 * violet back panel. It all hangs on the wall over the banquettes, so
 * nothing on the floor changes. */
// Shelf slab center, in room meters (x against the east wall, y height, z along
// it) with its width (x) and length (z).
const SHELF = { x: WALL_X - 0.2, y: 1.165, z: 0.5, w: 0.4, len: 0.7 } as const;
const BRASS_SLAB = new THREE.MeshStandardMaterial({
  color: "#9a7a3c",
  metalness: 0.5,
  roughness: 0.4,
});
const SLAB_GLOW = new THREE.MeshBasicMaterial({
  color: hdr("#ffb070", 1.8),
  toneMapped: false,
});
const BACK_GLOW = new THREE.MeshBasicMaterial({
  color: hdr(VIOLET, 0.7),
  toneMapped: false,
});
const TROPHY_SHADE = hdr("#ffffff", 1.8);

/** The trophy shelf: brass slab, glow strip, violet back panel and the Meshy trophy. */
function TrophyShelf() {
  return (
    <group position={[SHELF.x, SHELF.y, SHELF.z]}>
      <mesh material={BRASS_SLAB}>
        <boxGeometry args={[SHELF.w, 0.04, SHELF.len]} />
      </mesh>
      {/* a warm strip along the slab's front edge lights the trophy's base */}
      <mesh position={[-SHELF.w / 2 - 0.004, 0, 0]} material={SLAB_GLOW}>
        <boxGeometry args={[0.008, 0.012, SHELF.len - 0.04]} />
      </mesh>
      {/* the back panel: a violet glow behind the trophy, brass-capped */}
      <mesh position={[SHELF.w / 2 - 0.025, 0.4, 0]} material={BACK_GLOW}>
        <boxGeometry args={[0.03, 0.76, SHELF.len - 0.1]} />
      </mesh>
      <mesh position={[SHELF.w / 2 - 0.035, 0.785, 0]} material={BRASS_SLAB}>
        <boxGeometry args={[0.05, 0.03, SHELF.len - 0.06]} />
      </mesh>
      <Prop
        model="karaoke-moonnote"
        dir={meshyDir("karaoke-moonnote")}
        width={0.3}
        depth={0.3}
        height={0.56}
        yaw={-Math.PI / 2}
        shade={TROPHY_SHADE}
        position={[-0.03, 0.02, 0]}
      />
    </group>
  );
}

/** The merged Kit shell, the cart's bottles, the trophy shelf and the neon sign. */
function Walls() {
  const shell = useMemo(() => {
    const kit = new Kit();
    buildKaraoke(kit);
    return kit.build();
  }, []);
  return (
    <>
      <primitive object={shell} />
      <Bottles rows={ROWS} seed={19} />
      <AssetSlot>
        <TrophyShelf />
      </AssetSlot>
      <NeonText
        text="Karaoke"
        color={VIOLET}
        font={SCRIPT}
        width={3.2}
        k={3}
        flicker
        position={[-WALL_X + 0.06, 2.9, -2.4]}
        rotation-y={Math.PI / 2}
      />
    </>
  );
}

/** A hemisphere fill, a pink spot over the mic (pulses unless reduced motion) and a warm room light. */
function Lights() {
  const calm = useReducedMotion();
  const spot = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (spot.current)
      setGraded(
        spot.current,
        4 + (calm ? 0 : Math.sin(clock.elapsedTime * 1.7) * 0.8),
      );
  });
  return (
    <>
      <hemisphereLight args={["#c8a8d8", "#3a2030", 0.3]} />
      <pointLight
        ref={spot}
        position={[MIC[0], 3.2, MIC[1] + 1]}
        color={PINK}
        intensity={4}
        distance={7}
      />
      <pointLight
        position={[0, 2.6, 2.2]}
        color="#ffb070"
        intensity={2.2}
        distance={7}
      />
    </>
  );
}

/**
 * The Karaoke Loft, up the stair off Bassline Alley: charcoal acoustic walls with mirror bays,
 * a carpeted floor, a stage with footlights and a mic stand under a pink
 * spot, a big screen where a ball hops along the notes (the note lanes
 * while someone sings, see ./karaoke/Stage.tsx), and banquettes with a
 * drinks ledge down both walls.
 */
export function Karaoke({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  return (
    <>
      <color attach="background" args={["#0c0418"]} />
      <fog attach="fog" args={["#1c0a2a", 10, 26]} />
      <Lights />
      <Beams beams={BEAMS} aim={MIC} />
      <Floor
        width={WALL_X * 2}
        depth={11.8}
        center={[0, -0.1]}
        color="#6a4a68"
        texture={{ id: "carpet", scale: 0.8 }}
        matte
        roughness={0.95}
        low={{ metalness: 0, roughness: 0.95 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.karaoke} color={VIOLET} />
      <Walls />
      <Stage />
      <Screen />
      <SingStage player={player} screen={{ ...SCREEN, z: BACK_Z + 0.08 }} />
      <MirrorBall position={[0, 3.7, 0.6]} />
      <KaraokeNpcs onDrink={orderCocktail} />
    </>
  );
}

// Default for the bartender's tap (age-gated by drink()); declared last, used at render.
const orderCocktail = () => drink("cocktail");
