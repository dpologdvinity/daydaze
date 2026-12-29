// The Swell Surf Co. room (`surf-shack` in `src/game/rooms.ts`): the beach
// shack (`./surf/build.ts`), board rack and chairs, and the break where you
// ride a wave. While a ride is on, Break seats the player on the board and
// holds the camera through cameraHold; when it ends it frees the seat and puts
// her back on the sand. Ride rules are `src/game/minigames/surf.ts`, the shack
// layout `src/game/venues/water/surfShack.ts`, ride state `./surf/session.ts`
// and the paddle/lean overlay `./surf/SurfPanel.tsx`. Axes: the shack and sand
// are at the south (+z); the wave breaks far north at BREAK_Z = -16.

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { inPocket, pocketAt } from "../../../game/minigames/surf.ts";
import {
  BOUNDS,
  BREAK_Z,
  FACE_SCALE,
  RENTER,
  SHACK,
  TROPHY_SPOT,
} from "../../../game/venues/water/surfShack.ts";
import { useReducedMotion } from "../../motion.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import { placePlayer, type Player } from "../../world/PlayerController.tsx";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { buildSurf } from "./surf/build.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { gradientTex, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { Palm } from "../shared/Palm.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenueFolk } from "../shared/VenueFolk.tsx";
import { createSurfAudioController } from "../../../audio/surfAudio.ts";
import { surfing, tick } from "./surf/session.ts";

// The sand's rectangle (meters) and its width (x) and depth (z).
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;
/** The wave: its width along the shore, and its face's height (meters). */
const WAVE_W = 40;
const WAVE_H = 2.2;
// Sky dome texture (horizon to zenith), module-level and never disposed.
const SKY = gradientTex([
  [0, "#ffe0b0"],
  [0.4, "#bfe8ff"],
  [1, "#3a9ae8"],
]);

// Kai the board renter's look.
const RENTER_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "waves",
  hairColor: "#f1d78f",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "cargo-crop",
  outfitColor: "#3fe0d0",
  shadow: "#ffb02e",
};

// Dune, the surfer posing on the sand.
const SURFER_LOOK: Look = {
  skin: "#e6b48e",
  hairStyle: "waves",
  hairColor: "#c8a05a",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "cargo-crop",
  outfitColor: "#ff7a59",
  shadow: "#ffb02e",
};

/** The wave's face: a strip bent up into a curl, deep blue at the trough
 * to turquoise near the lip and foam on the crest. The plane's Y (-0.5..0.5)
 * becomes the profile parameter `w` 0..1 (trough to lip); X stays the width.
 * The caller disposes it. */
function waveGeometry() {
  const g = new THREE.PlaneGeometry(WAVE_W, 1, 80, 24);
  const pos = g.attributes.position;
  const color = new Float32Array(pos.count * 3);
  const deep = new THREE.Color("#0a5a9a");
  const face = new THREE.Color("#35d0e0");
  const foam = new THREE.Color("#f4ffff");
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    // w runs 0 at the trough to 1 at the lip
    const w = pos.getY(i) + 0.5;
    const a = w * Math.PI * 0.85;
    const y = Math.sin(a) * WAVE_H * 0.55 + w * WAVE_H * 0.45;
    const z = -Math.sin(a * 0.5) * 2.4 + Math.max(0, w - 0.75) * 3.2;
    pos.setXYZ(i, pos.getX(i), y, z);
    c.copy(deep).lerp(face, Math.min(1, w * 1.4));
    if (w > 0.82) c.lerp(foam, (w - 0.82) / 0.18);
    color.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

/** The merged shack and beach furnishings, built once on mount and disposed
 * on unmount. Their raycast is disabled, so only the sand takes clicks. */
function useBeach() {
  const group = useMemo(() => {
    const g = buildSurf();
    // none of it takes clicks: only the sand does
    g.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    return g;
  }, []);
  useEffect(() => () => disposeGroup(group), [group]);
  return group;
}

/** The downloaded props: buoys hung under the roof, a life ring on the wall,
 * shells and a till on the counter, crates of wax and flip-flops. Each `at`
 * row is [x, y, z, yaw]. */
function Models() {
  const buoys = useMemo(
    () =>
      [
        [SHACK.x0 + 1.2, 2.1, SHACK.z1 - 0.6, 0],
        [SHACK.x1 - 1.2, 2.2, SHACK.z1 - 0.7, 1],
      ] as const,
    [],
  );
  const ring = useMemo(
    () => [[SHACK.x1 - 0.12, 1.3, SHACK.z1 - 0.35, -Math.PI / 2]] as const,
    [],
  );
  const shells = useMemo(
    () =>
      [
        [SHACK.x0 + 0.3, 1.33, 5.0, 0.5],
        [SHACK.x0 + 0.3, 1.33, 2.6, 2],
      ] as const,
    [],
  );
  const till = useMemo(
    () => [[SHACK.x0 + 0.3, 1.33, 3.9, Math.PI / 2]] as const,
    [],
  );
  const crates = useMemo(
    () =>
      [
        [SHACK.x0 + 1.4, 0.2, SHACK.z1 - 0.5, 0.2],
        [SHACK.x0 + 2.0, 0.2, SHACK.z1 - 0.5, -0.1],
        [SHACK.x0 + 1.7, 0.6, SHACK.z1 - 0.5, 0.1],
      ] as const,
    [],
  );
  return (
    <>
      <ShopSet
        model="ocean_buoy"
        width={0.35}
        depth={0.35}
        height={0.5}
        at={buoys}
      />
      <ShopSet
        model="lifebuoy"
        width={0.7}
        depth={0.15}
        height={0.7}
        at={ring}
      />
      <ShopSet
        model="lambis_shell"
        width={0.2}
        depth={0.15}
        height={0.15}
        at={shells}
      />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
      <ShopSet
        model="wooden_crate_02"
        width={0.5}
        depth={0.4}
        height={0.4}
        at={crates}
      />
    </>
  );
}

/** The ocean, the wave, the board, and the ride: while riding, the board
 * carries her along the face and the camera rides alongside. The ride's x
 * (`surf.x`, kept within +-REACH by the
 * rules) is scaled by `FACE_SCALE` to meters along the wave;
 * its sign of `v` sets which way she faces (+x east or -x west). The
 * `pocket` ring marks the sweet spot to steer into. */
function Break({ player }: { player: Player }) {
  const calm = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const wave = useMemo(waveGeometry, []);
  useEffect(() => () => wave.dispose(), [wave]);
  const waveRef = useRef<THREE.Mesh>(null);
  const board = useRef<THREE.Mesh>(null);
  const pocket = useRef<THREE.Mesh>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const audio = useMemo(() => createSurfAudioController(), []);
  useEffect(() => {
    audio.preload();
    return () => {
      audio.dispose();
      player.seat = null;
      if (cameraHold.by === "surf-shack") cameraHold.by = null;
    };
  }, [audio, player]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (waveRef.current && !calm)
      waveRef.current.position.y = -0.3 + Math.sin(t * 0.8) * 0.12;
    tick(dt);
    const s = surfing.get();
    const riding = s.on;
    const pocketed = riding && inPocket(s.surf);
    audio.update(riding, s.surf.state, s.surf.v, pocketed);
    // note: this also clears a hold some other room set (see cameraHold)
    cameraHold.by = riding ? "surf-shack" : null;
    if (board.current) board.current.visible = riding;
    if (pocket.current)
      pocket.current.visible = riding && s.surf.state === "riding";
    if (!riding) {
      if (player.seat) {
        player.seat = null;
        placePlayer(player, 0, z0 + 0.6);
      }
      return;
    }
    const x = s.surf.x * FACE_SCALE;
    // high on the face in the pocket, sliding down it when out
    const up = inPocket(s.surf) ? 1.1 : 0.6;
    const y = -0.3 + up + (calm ? 0 : Math.sin(t * 2.2) * 0.06);
    const z = BREAK_Z + 1.4;
    // roll the board into the turn (radians per unit of sideways speed)
    const lean = s.surf.v * 0.08;
    const wiped = s.surf.state === "wiped";
    // eslint-disable-next-line no-restricted-syntax -- one-time lazy init of the player's seat, not per frame
    player.seat ??= { position: new THREE.Vector3(), yaw: 0 };
    player.seat.position.set(x, wiped ? -1.4 : y + 0.08, z);
    player.seat.yaw = s.surf.v >= 0 ? Math.PI / 2 : -Math.PI / 2;
    player.seat.sit = false;
    if (board.current) {
      board.current.position.set(x, wiped ? -0.2 : y, z);
      board.current.rotation.set(0, s.surf.v >= 0 ? 0 : Math.PI, lean);
    }
    if (pocket.current)
      pocket.current.position.set(
        pocketAt(s.surf.seed, s.surf.t) * FACE_SCALE,
        y - 0.02,
        z + 0.2,
      );
    eye.set(x * 0.6, 3.2, z + 9);
    look.set(x, 0.8, z);
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 2.5));
    camera.lookAt(look);
  });
  return (
    <>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, -0.25, (z0 + BREAK_Z) / 2 - 10]}
      >
        <planeGeometry args={[200, 60]} />
        <meshStandardMaterial
          color="#1a8ac0"
          roughness={0.15}
          metalness={0.1}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.24, z0 - 1.2]}>
        <planeGeometry args={[200, 2.4]} />
        <meshStandardMaterial
          color="#bff4ff"
          transparent
          opacity={0.7}
          roughness={0.3}
        />
      </mesh>
      <mesh ref={waveRef} geometry={wave} position={[0, -0.3, BREAK_Z]}>
        <meshStandardMaterial
          vertexColors
          roughness={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={board} visible={false} scale={[1.1, 0.05, 0.28]}>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#ff2f9a" roughness={0.25} />
      </mesh>
      <mesh ref={pocket} visible={false} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.9 * FACE_SCALE - 0.08, 0.9 * FACE_SCALE, 32]} />
        <meshBasicMaterial
          color={hdr("#ffffff", 1.4)}
          transparent
          opacity={0.5}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

/**
 * Swell Surf Co. on Shore Boulevard: a teal plank shack with a pink tin
 * roof and boards stacked inside, a rack of rentals, beach chairs under an
 * umbrella, and the break beyond, where you paddle out and ride a wave.
 * Kai rents the boards. Swimsuits on. `onPick` is the floor click handler;
 * `player` is seated on the board during a ride.
 */
export function SurfShack({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  const beach = useBeach();
  return (
    <>
      <mesh scale={[300, 300, 300]}>
        <sphereGeometry args={[1, 24, 12]} />
        <meshBasicMaterial map={SKY} side={THREE.BackSide} fog={false} />
      </mesh>
      <mesh position={[-40, 30, -180]}>
        <circleGeometry args={[10, 40]} />
        <meshBasicMaterial
          color={hdr("#fff2c8", 1.8)}
          toneMapped={false}
          fog={false}
        />
      </mesh>
      <fog attach="fog" args={["#cfeeff", 60, 260]} />
      <hemisphereLight args={["#fff4e0", "#c8a888", 2.2]} />
      <directionalLight
        position={[-10, 14, -12]}
        color="#fff0d8"
        intensity={2}
      />
      <Floor
        width={W}
        depth={D}
        center={[(x0 + x1) / 2, (z0 + z1) / 2]}
        color="#f4e0b8"
        texture={{ id: "coast_sand_01", scale: 0.4 }}
        matte
        roughness={0.95}
        low={{ metalness: 0, roughness: 0.95 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["surf-shack"]} color="#3fe0d0" />
      <primitive object={beach} />
      <Break player={player} />
      <Palm position={[-8.6, 0, 1]} scale={1.4} />
      <Palm position={[3.2, 0, 6]} scale={1.2} />
      <Models />
      <AssetBoundary>
        <Suspense fallback={null}>
          <PropSet
            model="towel"
            dir="beach"
            width={0.9}
            depth={1.7}
            height={0.3}
            at={[
              [-7.0, 0.01, 1.8, 0.2],
              [2.0, 0.01, -0.6, -0.4],
              [3.6, 0.01, -0.3, 0.9],
            ]}
          />
          <Prop
            model="sandcastle"
            dir="beach"
            width={0.8}
            depth={0.8}
            height={0.6}
            position={[0.8, 0, -1.3]}
          />
          <Prop
            model="boombox"
            dir="shops"
            width={0.5}
            depth={0.2}
            height={0.3}
            yaw={0.5}
            position={[-1.9, 0, -1.2]}
          />
        </Suspense>
      </AssetBoundary>
      <AssetBoundary>
        <Suspense fallback={null}>
          {/* the Sunset Barrel trophy (Meshy, 30 cm) fitted at 1.7x, on the counter */}
          <Prop
            model="surf-shack-pearl-crest"
            dir={meshyDir("surf-shack-pearl-crest")}
            width={0.22}
            depth={0.22}
            height={0.5}
            yaw={-Math.PI / 2}
            position={[TROPHY_SPOT.x, TROPHY_SPOT.y, TROPHY_SPOT.z]}
          />
        </Suspense>
      </AssetBoundary>
      <VenueFolk room="surf-shack" />
      <VenueChats room="surf-shack" />
      <TalkingNpc
        name="Dune"
        role="swimmer"
        look={SURFER_LOOK}
        mood="pose"
        hold="pose-relaxed"
        at={[-6.2, 0, 2.9]}
        rot={0}
        seed={572}
        context={{ venue: "surf-shack", neighborhood: "beachside" }}
      />
      <NeonText
        text="SWELL SURF CO."
        color="#3fe0d0"
        font={MARQUEE}
        width={3.2}
        k={1.6}
        position={[(SHACK.x0 + SHACK.x1) / 2 + 0.6, 2.6, SHACK.z0 + 0.14]}
      />
      <TalkingNpc
        name="Kai"
        role="lifeguard"
        look={RENTER_LOOK}
        mood="idle"
        at={[RENTER[0] + 0.9, 0.2, RENTER[1]]}
        rot={-Math.PI / 2}
        seed={571}
        greet
        context={{ venue: "surf-shack", neighborhood: "beachside" }}
      />
    </>
  );
}
