// Museo ng Little Manila scene: eight exhibits on plinths. The bahay kubo,
// jeepney, banig and sari-sari store are Meshy models (the old simple shapes
// stand in while they load); the rest are built from simple shapes. Tapping a
// plaque starts the guided view (`./museum/tour.ts`): the Guide moves the
// player to the exhibit's viewpoint and takes the camera through `cameraHold`
// while an exhibit is in focus. Mounted by the room switch in
// `src/client/rooms/`; exhibit layout and rules live in
// `src/game/venues/outdoors/museum.ts`, the fit-out in `./museum/shop.ts`.
// Hall frame: x -8..8 (+x east), z -6..6 (+z south, toward the door), y up.

import { MuseumRelayMarkers } from "./museum/MuseumRelayMarkers.tsx";
import { SecretClue } from "./museum/SecretClue.tsx";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import {
  EXHIBITS,
  FLOOR_BOUNDS,
  viewpoint,
  type ExhibitKind,
} from "../../../game/venues/outdoors/museum.ts";
import {
  meshyDir,
  type MeshyProp,
} from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  JEEPNEY_CHROME,
  JEEPNEY_DARK,
  JEEPNEY_SHELL,
  JEEPNEY_TRIM,
} from "../../city/traffic/carGeometry.ts";
import { parolGeometry } from "../../city/street/Parols.tsx";
import { useReducedMotion } from "../../motion.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { placePlayer } from "../../world/PlayerController.tsx";
import { cameraHold } from "../../world/cameraHold.ts";
import { look as lookAt, tour } from "./museum/tour.ts";
import { playMuseumCue, preloadMuseumSounds } from "./museum/museumAudio.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { Batch } from "../shared/batch.ts";
import { plant, poster, rug } from "../shared/details.ts";
import { GOLD as GILT } from "../shared/materials.ts";
import { surface } from "../../city/worldTexture.ts";
import { canvasTex, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { DonationDisplay } from "./museum/DonationDisplay.tsx";
import { buildMuseumShop, caseItems } from "./museum/shop.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { useEmbedded } from "../shared/embedded.ts";

/** Gold of the MUSEO sign and the portal pads. */
const GOLD = "#ffd166";
/** Hall width (x) and depth (z) in meters. */
const W = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
const D = FLOOR_BOUNDS.z1 - FLOOR_BOUNDS.z0;

// cream plaster over a narra wainscot, plinths in dark wood
const PLASTER = new THREE.MeshStandardMaterial({
  color: "#f1e8d6",
  roughness: 0.9,
});
const NARRA = surface("wood_veneer", {
  scale: 1.2,
  color: "#8a5232",
  roughness: 0.5,
});
const LEATHER = surface("brown_leather", { scale: 2, color: "#c08a6a" });

/** Wainscot (1 m narra panels on three walls with a gilt rail), a gallery of
 * framed pictures, a viewing bench, a rug and plants, batched into one group.
 * Built once; the caller owns the result. */
function buildDressing() {
  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  b.add(box, NARRA, {
    position: [0, 0.5, FLOOR_BOUNDS.z0 + 0.01],
    scale: [W, 1, 0.02],
  });
  for (const x of [FLOOR_BOUNDS.x0 + 0.01, FLOOR_BOUNDS.x1 - 0.01])
    b.add(box, NARRA, { position: [x, 0.5, 0], scale: [0.02, 1, D] });
  for (const [x, z, ry] of [
    [0, FLOOR_BOUNDS.z0 + 0.02, 0],
    [FLOOR_BOUNDS.x0 + 0.02, 0, Math.PI / 2],
    [FLOOR_BOUNDS.x1 - 0.02, 0, -Math.PI / 2],
  ] as const)
    b.add(box, GILT, {
      position: [x, 1.02, z],
      rotation: [0, ry, 0],
      scale: [ry ? D : W, 0.04, 0.03],
    });
  // pictures between the exhibits, hung salon-style: each row is [z, y, poster
  // design, size]; the east wall mirrors z so the two walls do not match
  for (const [z, y, d, s] of [
    [-2, 2.2, 1, 0.9],
    [1.6, 2.4, 7, 0.7],
    [4.6, 2.1, 3, 0.8],
  ] as const) {
    poster(
      b,
      { x: FLOOR_BOUNDS.x0 + 0.03, y, z, ry: Math.PI / 2 },
      d,
      s,
      s * 1.25,
      GILT,
    );
    poster(
      b,
      { x: FLOOR_BOUNDS.x1 - 0.03, y, z: -z, ry: -Math.PI / 2 },
      d + 1,
      s,
      s * 1.25,
      GILT,
    );
  }
  for (const x of [-3.8, 3.8])
    poster(
      b,
      { x, y: 2.3, z: FLOOR_BOUNDS.z0 + 0.03 },
      x < 0 ? 5 : 4,
      0.9,
      1.1,
      GILT,
    );
  // a viewing bench mid-gallery: leather on narra legs
  b.add(box, LEATHER, { position: [0, 0.45, -0.8], scale: [2, 0.12, 0.6] });
  for (const x of [-0.85, 0.85])
    b.add(box, NARRA, { position: [x, 0.2, -0.8], scale: [0.12, 0.4, 0.5] });
  rug(b, { x: 0, z: -0.8 }, 4.4, 2.6, "#e8b080");
  plant(b, { x: -7.4, z: 5.4 }, 1.5);
  plant(b, { x: 7.4, z: 5.4 }, 1.5);
  plant(b, { x: 0, z: -5.4 }, 1.2);
  return b.build();
}

/** A woven banig texture: five bright colors in a diamond plait over a 16 x 16
 * grid of 16 px cells (256 px square). */
function banigTexture() {
  return canvasTex(256, 256, (ctx) => {
    const colors = ["#e63946", "#ffd166", "#2a9d8f", "#9b5cff", "#f4a261"];
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.abs((x % 8) - 4) + Math.abs((y % 8) - 4);
        ctx.fillStyle = colors[(d + Math.floor(y / 8)) % colors.length];
        ctx.fillRect(x * 16, y * 16, 16, 16);
        ctx.fillStyle = "rgb(0 0 0 / 0.12)";
        ctx.fillRect(x * 16 + ((x + y) % 2 ? 0 : 8), y * 16, 8, 16);
      }
  });
}

/** The islands texture (256 x 320): Luzon, the Visayas and Mindanao as green shapes on blue. */
function islandsTexture() {
  return canvasTex(256, 320, (ctx) => {
    ctx.fillStyle = "#1d4e89";
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = "#7ee8a2";
    const blob = (x: number, y: number, rx: number, ry: number, r = 0) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    };
    blob(110, 80, 30, 62, 0.25);
    blob(90, 150, 18, 10, 0.4);
    for (let i = 0; i < 14; i++)
      blob(100 + ((i * 37) % 70), 170 + ((i * 23) % 50), 6 + (i % 4) * 2, 4, i);
    blob(150, 250, 44, 34, -0.3);
    blob(60, 200, 8, 30, 0.6);
    ctx.fillStyle = "#fff4dc";
    ctx.font = "700 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("7,000+ ISLANDS", 128, 306);
  });
}

/** Baybayin-style brush strokes: a 4 x 4 wall of characters in the script's
 * rounded hand (drawn as strokes, not a font; the glyphs are decorative, not
 * real Baybayin text). */
function scriptTexture() {
  return canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = "#f4ead5";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#3a2418";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const x = 32 + col * 60;
        const y = 34 + row * 60;
        const k = row * 4 + col;
        ctx.beginPath();
        ctx.moveTo(x - 16, y + 6);
        ctx.quadraticCurveTo(x - 4, y - 18 + (k % 3) * 6, x + 4, y + 2);
        ctx.quadraticCurveTo(x + 12, y + 18, x + 18, y - 6 + (k % 2) * 8);
        ctx.stroke();
        if (k % 3 === 0) {
          ctx.beginPath();
          ctx.arc(x, y - 22, 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
  });
}

/** The barong exhibit's two display figures: a plain blouse look ... */
const MANNEQUIN: Look = {
  skin: "#c48d68",
  hairStyle: "sleek-bob",
  hairColor: "#1b1014",
  lips: "lips-nude-pink-gloss",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#e8e2ff",
  shadow: "#ffd1f0",
};

/** ... and the same figure restyled in the terno's sequined pink. */
const TERNO: Look = {
  ...MANNEQUIN,
  hairStyle: "top-knot",
  outfit: "sequin-slip",
  outfitColor: "#ff2f9a",
};

/** The Meshy models (public/models/meshy/museum/) that replace a simple shape,
 * each fitted to fill about 90% of the 1.3 m plinth top (1.17 m): the fit box
 * in meters. */
const MODELS: Partial<
  Record<
    ExhibitKind,
    { model: MeshyProp; width: number; depth: number; height: number }
  >
> = {
  "bahay-kubo": { model: "bahay-kubo", width: 1.17, depth: 1.17, height: 1.8 },
  // long axis along the plinth's front, side-on to the viewer
  jeepney: { model: "jeepney", width: 1.17, depth: 1.17, height: 1.4 },
  banig: { model: "banig", width: 1.17, depth: 0.6, height: 2 },
  "sari-sari": { model: "sari-sari", width: 1.2, depth: 1.2, height: 1.3 },
};

/** The piece on an exhibit's plinth: its Meshy model where there is one, with
 * the simple-shape piece standing in while it loads. */
function Piece({ kind }: { kind: ExhibitKind }) {
  const fit = MODELS[kind];
  if (!fit) return <ShapePiece kind={kind} />;
  return (
    <AssetBoundary fallback={<ShapePiece kind={kind} />}>
      <Suspense fallback={<ShapePiece kind={kind} />}>
        <Prop dir={meshyDir(fit.model)} position-y={0.8} {...fit} />
      </Suspense>
    </AssetBoundary>
  );
}

/** A piece on an exhibit's plinth, built from simple shapes. Plinth top is
 * 0.8 m, so groups sit at y 0.8 to 0.9; flat pieces float above it at 1.6 to
 * 1.9 m like wall hangings. Local +z is toward the viewer. */
function ShapePiece({ kind }: { kind: ExhibitKind }) {
  const banig = useMemo(banigTexture, []);
  const islands = useMemo(islandsTexture, []);
  const script = useMemo(scriptTexture, []);
  const parol = useMemo(parolGeometry, []);
  switch (kind) {
    case "bahay-kubo":
      return (
        <group position-y={0.9} scale={0.7}>
          {[-0.5, 0.5].flatMap((x) =>
            [-0.4, 0.4].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 0.3, z]}>
                <cylinderGeometry args={[0.04, 0.04, 0.6, 6]} />
                <meshStandardMaterial color="#8a6a3a" />
              </mesh>
            )),
          )}
          <mesh position-y={0.85}>
            <boxGeometry args={[1.2, 0.5, 1]} />
            <meshStandardMaterial color="#d9b36a" roughness={0.9} />
          </mesh>
          <mesh position-y={1.45} rotation-y={Math.PI / 4}>
            <coneGeometry args={[1.05, 0.8, 4]} />
            <meshStandardMaterial color="#8a6a3a" roughness={1} />
          </mesh>
        </group>
      );
    case "jeepney":
      return (
        <group position-y={0.9} scale={0.28} rotation-y={0.5}>
          <mesh geometry={JEEPNEY_SHELL}>
            <meshStandardMaterial
              color="#e63946"
              metalness={0.3}
              roughness={0.4}
            />
          </mesh>
          <mesh geometry={JEEPNEY_TRIM}>
            <meshStandardMaterial color="#ffd166" />
          </mesh>
          <mesh geometry={JEEPNEY_CHROME}>
            <meshStandardMaterial
              color="#e8e8f0"
              metalness={0.9}
              roughness={0.2}
            />
          </mesh>
          <mesh geometry={JEEPNEY_DARK}>
            <meshStandardMaterial color="#141018" />
          </mesh>
        </group>
      );
    case "parol":
      return (
        <mesh
          geometry={parol}
          position-y={1.9}
          rotation-y={Math.PI / 2}
          scale={1.2}
        >
          <meshBasicMaterial color={hdr("#ffd84f", 1.6)} toneMapped={false} />
        </mesh>
      );
    case "baybayin":
      return (
        <mesh position-y={1.6}>
          <planeGeometry args={[1.3, 1.3]} />
          <meshStandardMaterial map={script} />
        </mesh>
      );
    case "banig":
      return (
        <mesh position-y={1.6}>
          <planeGeometry args={[1.3, 1.6]} />
          <meshStandardMaterial map={banig} roughness={1} />
        </mesh>
      );
    case "islands":
      return (
        <mesh position-y={1.7}>
          <planeGeometry args={[1.2, 1.5]} />
          <meshStandardMaterial map={islands} />
        </mesh>
      );
    case "barong":
      return (
        <>
          <group position={[-0.3, 0.8, 0]}>
            <CrowdFigure look={MANNEQUIN} seed={331} />
          </group>
          <group position={[0.3, 0.8, 0]}>
            <CrowdFigure look={TERNO} seed={332} />
          </group>
        </>
      );
    case "sari-sari":
      return (
        <group position-y={0.8}>
          <mesh position-y={0.55}>
            <boxGeometry args={[1.2, 1.1, 0.6]} />
            <meshStandardMaterial color="#2a9d8f" />
          </mesh>
          <mesh position={[0, 0.7, 0.31]}>
            <planeGeometry args={[0.8, 0.45]} />
            <meshBasicMaterial color={hdr("#fff1d6", 1.1)} />
          </mesh>
          {[-0.25, 0, 0.25].map((x, i) => (
            <mesh key={x} position={[x, 0.62, 0.36]}>
              <cylinderGeometry args={[0.07, 0.07, 0.18, 10]} />
              <meshStandardMaterial
                color={["#ff4fb3", "#ffd166", "#7ee8a2"][i]}
                transparent
                opacity={0.8}
              />
            </mesh>
          ))}
          <mesh position={[0, 1.2, 0.1]}>
            <boxGeometry args={[1.4, 0.06, 0.9]} />
            <meshStandardMaterial color="#8a6a3a" />
          </mesh>
        </group>
      );
  }
}

/** Frames the exhibit the guide has picked, walking her to its viewpoint
 * (two meters in front of the plinth).
 * The plan is in room coordinates; in the city the room stands placed and
 * turned, so every point goes through the room's own world transform. */
// Renders only an empty group, used as the room's world transform.
function Guide({ player }: { player: Player }) {
  const calm = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const room = useRef<THREE.Group>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const at = useMemo(() => new THREE.Vector3(), []);
  const stand = useMemo(() => new THREE.Vector3(), []);
  useEffect(
    () => () => {
      // not lookAt(null): the scene may re-suspend and remount mid-tour (a late
      // asset), and that must not drop the exhibit; the panel ends the tour
      if (cameraHold.by === "museum") cameraHold.by = null;
    },
    [],
  );
  useFrame((_, dt) => {
    const { focus } = tour.get();
    const was = cameraHold.by === "museum";
    // another activity may own the camera: leave it to them
    if (focus === null) {
      if (was) cameraHold.by = null;
      return;
    }
    if (cameraHold.by !== null && !was) return;
    cameraHold.by = "museum";
    const g = room.current;
    if (!g) return;
    g.updateWorldMatrix(true, false);
    const e = EXHIBITS[focus];
    const [vx, vz] = viewpoint(e);
    g.localToWorld(stand.set(vx, 0, vz));
    // teleport on the first frame, or when she has wandered more than 3 m off
    if (!was || player.pos.distanceTo(at.set(stand.x, 0, stand.z)) > 3)
      placePlayer(player, stand.x, stand.z);
    // over her shoulder, at the piece: 1.6 m back along the exhibit's facing,
    // 2.2 m up, nudged 0.6 m east in room space (not turned with the yaw)
    g.localToWorld(
      eye.set(
        vx + Math.sin(e.yaw) * 1.6 + 0.6,
        2.2,
        vz + Math.cos(e.yaw) * 1.6,
      ),
    );
    g.localToWorld(at.set(e.at[0], 1.4, e.at[1]));
    // frame-rate independent ease; reduced motion snaps
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 3));
    camera.lookAt(at);
  });
  return <group ref={room} />;
}

/**
 * Museo ng Little Manila: a cream hall with warm wood, capiz-shell lamps
 * and a gold MUSEO sign; eight exhibits round the walls (a bahay kubo, a
 * jeepney, a parol, Baybayin, a banig, the islands, a barong and terno, a
 * sari-sari store), each on a plinth with a plaque you read from the guide.
 * `onPick` is the floor-click handler; `player` is the shared player the
 * Guide moves.
 */
export function Museum({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  // inside its city building the NPC would greet from down the street, so
  // she greets only when the museum is its own room
  const embedded = useEmbedded();
  const dressing = useMemo(buildDressing, []);
  const fitout = useMemo(buildMuseumShop, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  useEffect(() => preloadMuseumSounds(), []);
  const items = useMemo(caseItems, []);
  return (
    <>
      <SecretClue venue="museum" onPick={onPick} />
      <MuseumRelayMarkers embedded={embedded} player={player} onPick={onPick} />
      <color attach="background" args={["#1a120c"]} />
      <fog attach="fog" args={["#2a1c12", 14, 34]} />
      <hemisphereLight args={["#fff1d6", "#4a2a18", 1.1]} />
      <pointLight
        position={[0, 4, 0]}
        color="#ffe3b0"
        intensity={8}
        distance={16}
      />
      <Floor
        width={W}
        depth={D}
        color="#d9c09a"
        texture={{ id: "oak_wood_planks", scale: 0.5 }}
        matte
        roughness={0.6}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.museum} color={GOLD} />
      {/* the walls: 0.2 m plaster slabs just outside the floor edge on the
          north and both side walls; the south (door) side is open */}
      {(
        [
          [0, FLOOR_BOUNDS.z0 - 0.1, W + 0.4, 0.2],
          [FLOOR_BOUNDS.x0 - 0.1, 0, 0.2, D],
          [FLOOR_BOUNDS.x1 + 0.1, 0, 0.2, D],
        ] as const
      ).map(([x, z, w, d]) => (
        <mesh key={`${x}${z}`} position={[x, 2.2, z]} material={PLASTER}>
          <boxGeometry args={[w, 4.4, d]} />
        </mesh>
      ))}
      <primitive object={dressing} />
      <primitive object={fitout} />
      <DonationDisplay />
      {/* the objects in the wall cases */}
      <ShopSet
        model="sungka_board"
        width={0.19}
        depth={0.8}
        height={0.1}
        at={items.sungka}
      />
      <ShopSet
        model="carved_wooden_plate"
        width={0.38}
        depth={0.38}
        height={0.08}
        at={items.plate}
      />
      <ShopSet
        model="brass_diya_lantern"
        metalness={0.25}
        width={0.2}
        depth={0.2}
        height={0.44}
        at={items.diya}
      />
      <NeonText
        text="MUSEO"
        color={GOLD}
        font={MARQUEE}
        width={3}
        k={3.2}
        position={[0, 3.4, FLOOR_BOUNDS.z0 + 0.045]}
      />
      {EXHIBITS.map((e, i) => (
        <group key={e.kind} position={[e.at[0], 0, e.at[1]]} rotation-y={e.yaw}>
          <mesh position-y={0.4} material={NARRA}>
            <boxGeometry args={[1.3, 0.8, 1.3]} />
          </mesh>
          {/* the plaque on the plinth's front, tilted 0.3 rad toward the viewer,
              tappable; the cue plays only when the focus actually changes */}
          <mesh
            position={[0, 0.55, 0.66]}
            rotation-x={-0.3}
            onClick={(ev) => {
              ev.stopPropagation();
              if (tour.get().focus !== i) playMuseumCue("plaque");
              lookAt(i);
            }}
          >
            <planeGeometry args={[0.6, 0.3]} />
            <meshStandardMaterial
              color="#c9a227"
              metalness={0.6}
              roughness={0.3}
            />
          </mesh>
          <Piece kind={e.kind} />
        </group>
      ))}
      <Suspense fallback={null}>
        <TalkingNpc
          name="Ate Rosa"
          role="ticket-cashier"
          look={{
            skin: "#94603f",
            hairStyle: "low-pony",
            hairColor: "#1b1014",
            lips: "lips-nude-pink-gloss",
            brows: "brows-feathered-honey",
            outfit: "blouse",
            outfitColor: "#e8e2ff",
            shadow: "#ffd1f0",
          }}
          mood="idle"
          at={[2.4, 0, 4.4]}
          rot={-Math.PI / 2}
          seed={333}
          greet={!embedded}
          context={{ venue: "museum", neighborhood: "little-manila" }}
        />
      </Suspense>
      <Guide player={player} />
    </>
  );
}
