// A player's apartment: a rented walk-up one-bedroom (cream plaster, a painted
// brick back wall, an iron radiator under a double-hung window with a fire
// escape and skyline beyond, a second window with an air conditioner, hardwood
// floor) plus the furniture, art and pottery they placed, drawn from the home
// save (`HomeSave`, src/game/home/). The shell's fittings are one merged Kit
// (./apartmentbuild/build.ts); furniture is drawn per kind (instanced
// `PropSet`s, glows for lit lamps, wall pieces), picking up and putting down
// is `useCarry.tsx`, and the tap targets (lights, fridge, sinks) are
// `HomeUses.tsx`. A guest visiting someone's flat gets the same room without
// the owner-only pieces (carrying, photos, star chart, grow station). Lights: a
// hemisphere fill, one point light and the HDRI; the room's walls are 8 m (x)
// by 6 m (z) by 3 m.
import { ADULT_OK } from "../../adult.ts";
import { GrowStation } from "./apartmentbuild/GrowStation.tsx";
import { useThree } from "@react-three/fiber";
import { soldCount } from "../../../game/economy/consign.ts";
import { galleryConsign } from "../activities/gallery/consignSession.ts";
import { pottery } from "../activities/pottery/session.ts";
import { PotMesh } from "../activities/pottery/PotMesh.tsx";
import { derbyDesk } from "../water/marina/derbyDesk.ts";
import { hasDerbyTrophy } from "../../../game/events/contests.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  FURNITURE_CATALOG,
  footprint,
  printArtwork,
  type Furniture,
} from "../../../game/home/decor.ts";
import { homeSolids } from "../../../game/home/decorSolids.ts";
import { homeSeats } from "../../../game/seats.ts";
import { seatSolidsOf } from "../../../game/seatSolids.ts";
import { stepWalker3D } from "../../../game/walker3d.ts";
import { setApartmentStaticData } from "../../city/cityStaticStore.ts";
import {
  artworkUrl,
  fitInside,
  type ArtworkId,
} from "../../../game/venues/outdoors/artworks.ts";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Batch } from "../shared/batch.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { buildFlat } from "./apartmentbuild/build.ts";
import { plant, poster, stringLights } from "../shared/details.ts";
import { GOLD, canvasTex } from "../shared/materials.ts";
import { usePaintingTexture } from "../activities/gallery/painting.ts";
import { surface } from "../../city/worldTexture.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { windowSky } from "../../../game/city/weather/daylight.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { textureAspect, useArtTexture } from "../shared/artTexture.ts";
import { Tank } from "./aquascape/Tank.tsx";
import {
  DEFAULT_AQUASCAPE,
  type Aquascape,
} from "../../../game/home/aquascape.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { CityHobbyProp } from "../shared/CityHobbyProp.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import type { HomeSave } from "../../../game/home/home.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { BouquetModel } from "../shops/florist/BouquetModel.tsx";
import { floristDesk } from "../shops/florist/session.ts";
import type { Bouquet } from "../../../game/venues/dining/florist.ts";
import { bouquetDisplaySpot } from "../../../game/hobbies/gardenBouquets.ts";
import {
  groupApartmentFurniture,
  pieceKey,
  type FloorGroup,
} from "../../../game/home/uses.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { CookingDisplay } from "./homeCooking/CookingDisplay.tsx";
import { HomeUses } from "./HomeUses.tsx";
import { onlineSession } from "../../net/session.ts";
import { useCarry } from "./useCarry.tsx";
import { StarChart } from "../activities/stargazing/StarChart.tsx";
import { ApartmentPhotos } from "./ApartmentPhotos.tsx";
import { IndoorGreenhouse } from "./houseplants/IndoorGreenhouse.tsx";
import { homeUse, resetHome, useHomeClip } from "./homeUses.ts";

// Grid origin: the floor runs x -4..4 and z -3..3, one cell per meter. A
// furniture piece's `cell` is its top-left cell (cell[0] along x, cell[1] along
// z, counted from this corner); `rotation` is quarter turns about +y.
const ORIGIN = { x: -4, z: -3 };

/**
 * The rented flat: a rug-and-sofa living room with the practice shelf on the
 * right wall. Furniture comes from the saved home layout. `onPick` is the
 * floor click handler (wrapped by the carry logic), `home` the save, `player`
 * the live player (for carrying and the tap targets), `onShelf` opens the
 * practice shelf, and `onHome` saves a changed layout (absent for a guest, who
 * can only look). Online, the lights and screens switched off are the shared
 * `piecesOff` of the room.
 */
export function Apartment({
  onPick,
  home,
  player,
  onShelf,
  onHome,
}: {
  onPick: PickHandler;
  home: HomeSave;
  player: Player;
  onShelf: () => void;
  /** Changes the layout; absent for a guest, who can't carry furniture. */
  onHome?: ((home: HomeSave) => void) | undefined;
}) {
  const { off } = homeUse.use();
  const carry = useCarry(player, home, onHome, onPick);
  // the piece in her hands is neither drawn on the floor nor tappable
  const standing = useMemo(
    () => ({
      ...home,
      furniture: home.furniture.filter((f) => pieceKey(f) !== carry.hidden),
    }),
    [home, carry.hidden],
  );
  useHomeClip("apartment");
  // online, the lights and screens switched off are the room's, shared by
  // everyone inside; the room remembers them for those who arrive later
  useEffect(() => {
    const session = onlineSession();
    if (!session) return;
    homeUse.set({ off: session.piecesOff });
    return session.on("pieces", (off) => homeUse.set({ off }));
  }, []);
  // leaving the flat turns everything back on
  useEffect(() => resetHome, []);
  const apartmentPhysics = useMemo(() => {
    const seats = homeSeats(standing.furniture);
    return {
      statics: [...homeSolids(standing.furniture), ...seatSolidsOf(seats)],
      seatById: new Map(seats.map((s) => [s.id, s])),
      step3D: stepWalker3D,
    };
  }, [standing.furniture]);
  useEffect(() => {
    setApartmentStaticData(apartmentPhysics);
    return () => setApartmentStaticData(null);
  }, [apartmentPhysics]);
  const { wall, floorGroups } = useMemo(
    () => groupApartmentFurniture(standing.furniture, off),
    [standing.furniture, off],
  );
  // the window shows the real sky; the room's own lighting stays as designed
  const sky = new THREE.Color().setRGB(...windowSky(useDaylight()));
  return (
    <>
      <color attach="background" args={["#120a1c"]} />
      <HdriLight file="anniversary_lounge" intensity={0.45} />
      <hemisphereLight args={["#fff0e4", "#8a6a70", 1.5]} />
      <pointLight
        position={[0, 2.8, 0]}
        color="#ffd08a"
        intensity={6}
        distance={11}
      />
      <Floor
        width={8}
        depth={6}
        center={[0, 0]}
        color="#c4b09c"
        texture={{ id: "herringbone_parquet", scale: 0.5 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={carry.onPick}
      />
      <PortalPads room={ROOMS.apartment} color="#ffd166" />
      <Walls />
      <HungPainting />
      {onHome && <ApartmentPhotos />}
      {onHome && <StarChart />}
      <PotteryShelf />
      {onHome && <IndoorGreenhouse />}
      <BouquetVase
        furniture={standing.furniture}
        visiting={!onHome}
        shared={home.sharedBouquet}
      />
      {wall.map(({ item, lit, key }) => (
        <WallPiece key={key} item={item} lit={lit} />
      ))}
      {floorGroups.map((group) => (
        <FloorPropGroup
          key={group.key}
          group={group}
          aquascape={home.aquascape ?? DEFAULT_AQUASCAPE}
        />
      ))}
      <FurnitureGlows furniture={standing.furniture} off={off} />
      <HomeUses player={player} home={standing} />
      <CookingDisplay furniture={standing.furniture} />
      {carry.scene}
      {/* a window on the back wall, showing the sky at the city hour */}
      <mesh position={[-1.5, 1.7, -2.93]}>
        <boxGeometry args={[2, 1.2, 0.05]} />
        <meshBasicMaterial color={sky} toneMapped={false} />
      </mesh>
      {/* the accessible way in is the "Practice at the shelf" button in ApartmentPanel */}
      <mesh position={[3.4, 1.1, -2.2]} onClick={onShelf}>
        <boxGeometry args={[0.9, 2.2, 0.5]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.7} />
      </mesh>
      {ADULT_OK && onHome && <GrowStation />}
      {/* the second window, in the west wall, with an air conditioner on its sill */}
      <mesh position={[-3.945, 1.6, 2]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[1.4, 1.2]} />
        <meshBasicMaterial color={sky} toneMapped={false} />
      </mesh>
      <Suspense fallback={null}>
        <Prop
          model="exterior_aircon_unit"
          dir="nightlife"
          width={0.5}
          depth={0.7}
          height={0.5}
          yaw={Math.PI / 2}
          position={[-3.62, 0.98, 2]}
        />
        <Prop
          model="Ukulele_01"
          dir="nightlife"
          width={0.5}
          depth={0.1}
          height={0.17}
          yaw={Math.PI / 2}
          position={[-3.9, 1.9, -1.9]}
        />
      </Suspense>
    </>
  );
}

/** The player's own painting from Gallery 44, framed on the back wall
 * beside the poster once there is one. */
function HungPainting() {
  const tex = usePaintingTexture();
  if (!tex) return null;
  return (
    <group position={[2.4, 1.8, -2.93]}>
      <mesh material={GOLD}>
        <boxGeometry args={[0.8, 0.8, 0.04]} />
      </mesh>
      <mesh position-z={0.025}>
        <planeGeometry args={[0.7, 0.7]} />
        <meshStandardMaterial key={tex.uuid} map={tex} roughness={0.8} />
      </mesh>
    </group>
  );
}

let tvPicture: THREE.Texture | null = null;
/** What the TVs show: a retro game's sunset level, drawn once and shared by
 * every lit TV (a module-level texture, never disposed). */
function tvShow(): THREE.Texture {
  tvPicture ??= canvasTex(256, 192, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 192);
    sky.addColorStop(0, "#2a0f5c");
    sky.addColorStop(0.55, "#ff5fa8");
    sky.addColorStop(1, "#ffd27a");
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = "#fff2b0";
    g.beginPath();
    g.arc(180, 96, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1b0a33";
    for (let x = 0; x < 256; x += 32)
      g.fillRect(x, 140 + ((x / 32) % 3) * 8, 32, 60);
    g.fillStyle = "#3fe0d0";
    g.fillRect(40, 118, 14, 22); // the player
    g.fillStyle = "#ffffff";
    g.font = "bold 16px monospace";
    g.fillText("SCORE 004200", 10, 22);
    g.fillStyle = "rgba(0,0,0,0.18)";
    for (let y = 0; y < 192; y += 4) g.fillRect(0, y, 256, 2); // scanlines
  });
  return tvPicture;
}

/** A painting print in a gold frame: the largest of its own aspect inside
 * `maxW` by `maxH`, centered on (x, y) of the back wall. Suspends on the image. */
function ArtPrint({
  art,
  x,
  y,
  maxW,
  maxH,
}: {
  art: ArtworkId;
  x: number;
  y: number;
  maxW: number;
  maxH: number;
}) {
  const tex = useArtTexture(artworkUrl(art));
  const { w, h } = fitInside(textureAspect(tex), maxW, maxH);
  return (
    <group position={[x, y, -2.93]}>
      <mesh material={GOLD} scale={[w + 0.06, h + 0.06, 0.03]}>
        <boxGeometry />
      </mesh>
      <mesh position-z={0.017}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  );
}

/** The neon sign's tubes, by look (the piece's `variant`). */
const NEON = ["#ff2f9a", "#3fe0d0", "#ffb02e", "#9b5cff"] as const;
/** String-light bulb colors, by look. */
const BULB = ["#ffd8a0", "#ff9ad0", "#9ff0e6"] as const;

/**
 * A piece hung on the back wall (z = -3); `cell[0]` is its left column. `lit`
 * is false when its light is switched off (the neon sign and string lights go
 * dark). The catalog's `height` is the height it hangs at, in meters, and its
 * `variant` picks its look (poster design, tube color, bulb color).
 */
function WallPiece({ item, lit }: { item: Furniture; lit: boolean }) {
  const { width, height } = FURNITURE_CATALOG[item.id];
  const variant = item.variant ?? 0;
  const x = ORIGIN.x + item.cell[0] + width / 2;
  const left = ORIGIN.x + item.cell[0] + 0.2;
  const right = ORIGIN.x + item.cell[0] + width - 0.2;
  const drawn = useMemo(() => {
    if (item.id !== "wall-art" && item.id !== "wall-art-wide") {
      if (item.id !== "wall-lights") return null;
      const b = new Batch();
      stringLights(
        b,
        [left, height, -2.85],
        [right, height, -2.85],
        3 * width + 3,
        BULB[variant] ?? BULB[0],
        0.25,
      );
      return b.build();
    }
    const b = new Batch();
    const w = item.id === "wall-art" ? 0.6 : 1.5;
    poster(b, { x, y: height, z: -2.93 }, variant, w, w * 0.7 + 0.1, GOLD);
    return b.build();
  }, [item.id, variant, x, left, right, height, width]);
  // switched off: the tubes and bulbs go dark
  if (!lit && (item.id === "wall-neon" || item.id === "wall-lights")) {
    return null;
  }
  if (item.id === "wall-neon") {
    return (
      <NeonText
        text="DAYDAZE"
        color={NEON[variant] ?? NEON[0]}
        font={MARQUEE}
        width={1.8}
        position={[x, height, -2.9]}
      />
    );
  }
  const art = printArtwork(variant);
  if (art && (item.id === "wall-art" || item.id === "wall-art-wide")) {
    // the drawn poster stands in while the painting loads
    return (
      <AssetBoundary fallback={drawn && <primitive object={drawn} />}>
        <Suspense fallback={drawn && <primitive object={drawn} />}>
          <ArtPrint
            art={art}
            x={x}
            y={height}
            maxW={item.id === "wall-art" ? 0.8 : 1.7}
            maxH={item.id === "wall-art" ? 0.9 : 1.3}
          />
        </Suspense>
      </AssetBoundary>
    );
  }
  if (drawn) return <primitive object={drawn} />;
  return (
    <Suspense fallback={null}>
      <Prop
        model={item.id}
        dir="home"
        width={width * 0.9}
        depth={0.5}
        height={item.id === "wall-mirror" ? 1.3 : 0.5}
        position={[x, item.id === "wall-mirror" ? height - 0.65 : height, -2.9]}
      />
    </Suspense>
  );
}

/** The glow of a lit lamp or fire: a bright bulb or flame, no real light (the
 * room is on a four-light budget). Shared by every lamp: a unit-radius sphere,
 * scaled per glow. */
const GLOW = new THREE.SphereGeometry(1, 12, 8);
const GLOW_MATERIALS = {
  lamp: new THREE.MeshBasicMaterial({ color: "#ffd9a0", toneMapped: false }),
  fire: new THREE.MeshBasicMaterial({ color: "#ff8a3d", toneMapped: false }),
};
/** Where and how big each glow is: height as a share of the piece, its radii
 * (m) along x, y and z (the sphere has radius 1, so these are the scale), and
 * how far it sits toward the piece's front (m). */
const GLOWS = {
  lamp: { at: 0.92, size: [0.16, 0.16, 0.16], front: 0, look: "lamp" },
  "lamp-desk": { at: 0.9, size: [0.07, 0.07, 0.07], front: 0, look: "lamp" },
  // a wide, low glow in the hearth's opening
  fireplace: { at: 0.19, size: [0.4, 0.22, 0.12], front: 0.12, look: "fire" },
} as const;

/** One glow in the room: its center in meters, the piece's yaw, and its radii. */
type GlowPlacement = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: readonly [number, number, number];
};

/** One instanced draw of glows that share `material`. */
function GlowSet({
  items,
  material,
}: {
  items: readonly GlowPlacement[];
  material: THREE.Material;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    items.forEach(({ x, y, z, yaw, size }, i) => {
      q.setFromAxisAngle(up, yaw);
      mesh.setMatrixAt(
        i,
        m.compose(pos.set(x, y, z), q, scale.set(size[0], size[1], size[2])),
      );
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[GLOW, material, items.length]} />;
}

/** The bulbs and flames of the lamps, desk lamps and fireplaces standing in
 * the room, except those switched off (`off` holds piece keys). */
function FurnitureGlows({
  furniture,
  off,
}: {
  furniture: readonly Furniture[];
  off: readonly string[];
}) {
  const { lamp, fire } = useMemo(() => {
    const offSet = new Set(off);
    const lampList: GlowPlacement[] = [];
    const fireList: GlowPlacement[] = [];
    for (const item of furniture) {
      if (
        item.id !== "lamp" &&
        item.id !== "lamp-desk" &&
        item.id !== "fireplace"
      ) {
        continue;
      }
      if (offSet.has(pieceKey(item))) continue;
      const glow = GLOWS[item.id];
      const size = footprint(item.id, item.rotation);
      const cx = ORIGIN.x + item.cell[0] + size.w / 2;
      const cz = ORIGIN.z + item.cell[1] + size.d / 2;
      const yaw = (item.rotation * Math.PI) / 2;
      const { height } = FURNITURE_CATALOG[item.id];
      const target = glow.look === "lamp" ? lampList : fireList;
      target.push({
        x: cx + Math.sin(yaw) * glow.front,
        y: height * glow.at,
        z: cz + Math.cos(yaw) * glow.front,
        yaw,
        size: glow.size,
      });
    }
    return { lamp: lampList, fire: fireList };
  }, [furniture, off]);
  return (
    <>
      {lamp.length > 0 && (
        <GlowSet items={lamp} material={GLOW_MATERIALS.lamp} />
      )}
      {fire.length > 0 && (
        <GlowSet items={fire} material={GLOW_MATERIALS.fire} />
      )}
    </>
  );
}

/**
 * Every placed piece of one furniture kind, drawn as one instanced set (a
 * `PropSet`), except the aquarium (a live `Tank` each) and the restored
 * cabinets and tables (their own models, with boxes standing in while they
 * load). `at` is each piece's center on the floor and its yaw (quarter turns of
 * its rotation).
 */
function FloorPropGroup({
  group,
  aquascape,
}: {
  group: FloorGroup;
  aquascape: Aquascape;
}) {
  const { width, depth, height } = FURNITURE_CATALOG[group.id];
  const at = useMemo(
    () =>
      group.items.map((item): readonly [number, number, number, number] => {
        const size = footprint(item.id, item.rotation);
        const x = ORIGIN.x + item.cell[0] + size.w / 2;
        const z = ORIGIN.z + item.cell[1] + size.d / 2;
        return [x, 0, z, (item.rotation * Math.PI) / 2];
      }),
    [group.items],
  );
  if (group.id === "aquarium-tank")
    return (
      <>
        {at.map(([x, y, z, yaw], i) => (
          <group key={i} position={[x, y, z]} rotation-y={yaw}>
            <Tank config={aquascape} />
          </group>
        ))}
      </>
    );
  if (
    group.id === "restored-natural-cabinet" ||
    group.id === "restored-walnut-cabinet"
  ) {
    return (
      <AssetSlot>
        <PropSet
          model="vintage_cabinet_01"
          dir="shops"
          width={width * 0.92}
          depth={depth * 0.92}
          height={height}
          at={at}
          allParts
          {...(group.id === "restored-walnut-cabinet"
            ? { shade: "#99684d" }
            : {})}
        />
      </AssetSlot>
    );
  }
  if (
    group.id === "restored-natural-table" ||
    group.id === "restored-walnut-table"
  ) {
    return (
      <>
        {at.map(([x, y, z, yaw], i) => (
          <group key={i} position={[x, y, z]} rotation-y={yaw}>
            <CityHobbyProp
              model="antique-table"
              width={width * 0.92}
              depth={depth * 0.92}
              height={height}
              fallback={
                <mesh position={[0, height / 2, 0]}>
                  <boxGeometry args={[width * 0.7, height, depth * 0.7]} />
                  <meshStandardMaterial color="#8d5a3b" />
                </mesh>
              }
              shade={
                group.id === "restored-walnut-table" ? "#876648" : undefined
              }
            />
          </group>
        ))}
      </>
    );
  }
  // the boxes show while the model loads
  const boxes = (
    <>
      {group.items.map((item, i) => {
        const size = footprint(item.id, item.rotation);
        const x = ORIGIN.x + item.cell[0] + size.w / 2;
        const z = ORIGIN.z + item.cell[1] + size.d / 2;
        return (
          <mesh key={i} position={[x, height / 2, z]}>
            <boxGeometry args={[size.w * 0.92, height, size.d * 0.92]} />
            <meshStandardMaterial color="#8d5a3b" />
          </mesh>
        );
      })}
    </>
  );
  return (
    <Suspense fallback={boxes}>
      <PropSet
        model={group.id}
        width={width * 0.92}
        depth={depth * 0.92}
        height={height}
        dir="home"
        tint={group.tint}
        screen={group.litScreen ? tvShow() : undefined}
        at={at}
        allParts
      />
    </Suspense>
  );
}

// cream plaster over white baseboards, with crown molding, and a painted
// brick back wall (shared box-mapped surfaces, so they batch across rooms)
const WALL = surface("painted_plaster_wall", {
  scale: 0.6,
  color: "#fff0dc",
});
const BRICK = surface("white_bricks", {
  scale: 0.5,
  color: "#f3e6d6",
  roughness: 0.9,
});
const TRIM = surface("white_plaster_02", {
  scale: 2,
  color: "#fff8f4",
  roughness: 0.5,
});
const CURTAIN = new THREE.MeshStandardMaterial({
  color: "#e6d9c3",
  roughness: 0.95,
});

/** Trim, a framed window with curtains and a sill plant, pictures and
 * bulbs over the window: the walls only, so the floor stays yours. */
function buildDressing() {
  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [x, z, w, ry] of [
    [-3.94, 0, 6, Math.PI / 2],
    [3.94, 0, 6, Math.PI / 2],
    [0, -2.94, 8, 0],
  ] as const) {
    b.add(box, TRIM, {
      position: [x, 0.07, z],
      rotation: [0, ry, 0],
      scale: [w, 0.14, 0.03],
    });
    b.add(box, TRIM, {
      position: [x, 2.93, z],
      rotation: [0, ry, 0],
      scale: [w, 0.1, 0.05],
    });
  }
  // the window's frame, sill and curtains
  b.add(box, TRIM, {
    position: [-1.5, 2.33, -2.92],
    scale: [2.16, 0.08, 0.08],
  });
  b.add(box, TRIM, { position: [-1.5, 1.08, -2.88], scale: [2.3, 0.06, 0.18] });
  for (const dx of [-1.04, 1.04])
    b.add(box, TRIM, {
      position: [-1.5 + dx, 1.7, -2.92],
      scale: [0.08, 1.3, 0.08],
    });
  for (const dx of [-1.3, 1.3])
    b.add(box, CURTAIN, {
      position: [-1.5 + dx, 1.55, -2.86],
      scale: [0.4, 2.3, 0.06],
    });
  plant(b, { x: -2.1, y: 1.11, z: -2.85 }, 0.6);
  stringLights(b, [-2.6, 2.6, -2.85], [-0.4, 2.6, -2.85], 9, "#ffd8a0", 0.18);
  poster(b, { x: 1.4, y: 1.8, z: -2.93 }, 1, 0.7, 0.9, GOLD);
  poster(b, { x: -3.93, y: 1.7, z: -1.25, ry: Math.PI / 2 }, 6, 0.6, 0.8, GOLD);
  poster(b, { x: -3.93, y: 1.9, z: 1, ry: Math.PI / 2 }, 3, 0.5, 0.5, GOLD);
  return b.build();
}

/** The three walls (the south side stays open for the camera), the dressing
 * and the shell's Kit. */
function Walls() {
  const dressing = useMemo(buildDressing, []);
  const flat = useMemo(() => {
    const kit = new Kit();
    buildFlat(kit);
    return kit.build();
  }, []);
  return (
    <>
      <primitive object={dressing} />
      <primitive object={flat} />
      <mesh position={[-4, 1.5, 0]} material={WALL}>
        <boxGeometry args={[0.1, 3, 6]} />
      </mesh>
      <mesh position={[4, 1.5, 0]} material={WALL}>
        <boxGeometry args={[0.1, 3, 6]} />
      </mesh>
      <mesh position={[0, 1.5, -3]} material={BRICK}>
        <boxGeometry args={[8, 3, 0.1]} />
      </mesh>
    </>
  );
}

/** Slot offsets inside the two-tier apartment pottery shelf (4 per plank).
 * `width = 0.95` fits between the back window curtain (x = 0.0) and the first
 * poster (x = 1.05); at scale 0.17 the widest bowl is 0.204 m across (less than
 * the 0.22 m slot spacing) and the tallest vase is 0.204 m high (clear of the
 * upper shelf starting at y = 0.36). */
const SHELF_SLOT_X = [-0.33, -0.11, 0.11, 0.33] as const;
const SHELF_TIER_Y = [0, 0.5] as const;
const SHELF_POT_SCALE = 0.17;

/** Small gold Marina Derby cup displayed on the apartment shelf once won. */
function DerbyTrophy() {
  return (
    <group position={[0.42, 0.01, 0]} name="derby-trophy">
      <mesh position={[0, 0.025, 0]} material={GOLD}>
        <boxGeometry args={[0.1, 0.05, 0.1]} />
      </mesh>
      <mesh position={[0, 0.08, 0]} material={GOLD}>
        <cylinderGeometry args={[0.018, 0.026, 0.07, 10]} />
      </mesh>
      <mesh position={[0, 0.155, 0]} material={GOLD}>
        <cylinderGeometry args={[0.058, 0.032, 0.09, 12]} />
      </mesh>
      <mesh position={[0, 0.2, 0]} rotation-x={Math.PI / 2} material={GOLD}>
        <torusGeometry args={[0.056, 0.008, 8, 16]} />
      </mesh>
    </group>
  );
}

/** Small shelf card shown when consigned pots have sold at Gallery 44. */
function SoldShelfCard({ count }: { count: number }) {
  const label =
    count === 1 ? "1 sold at Gallery 44" : `${count} sold at Gallery 44`;
  const tex = useMemo(
    () =>
      canvasTex(256, 64, (ctx) => {
        ctx.fillStyle = "#fff8fb";
        ctx.fillRect(0, 0, 256, 64);
        ctx.strokeStyle = "#ff2f9a";
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, 252, 60);
        ctx.fillStyle = "#141018";
        ctx.font = "bold 20px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 128, 34);
      }),
    [label],
  );
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[0, -0.22, 0.21]}>
      <planeGeometry args={[0.72, 0.18]} />
      <meshBasicMaterial map={tex} />
    </mesh>
  );
}

/** All fired ceramics (`pots`, up to SHELF_CAP = 8) arranged across one or two
 * shelves beside the window, plus the gold Marina Derby trophy once won and a
 * reminder card when pieces have sold at Gallery 44 (never auto-pays on load).
 * Publishes `data-pottery-piece`, `data-shelf-pots`, `data-derby-trophy`,
 * `data-consigned`, and `data-consigned-sold` for tests. */
function PotteryShelf() {
  const { pots } = pottery.use();
  const { contests } = derbyDesk.use();
  const { consigned, nowOffsetMs } = galleryConsign.use();
  const trophy = hasDerbyTrophy(contests);
  const { gl } = useThree();
  const sold = soldCount(consigned, Date.now() + nowOffsetMs);
  useEffect(() => {
    const latest = pots.at(-1);
    if (latest) {
      gl.domElement.dataset.potteryPiece = latest.target;
      gl.domElement.dataset.shelfPots = String(pots.length);
    }
    if (trophy) {
      gl.domElement.dataset.derbyTrophy = "true";
    }
    gl.domElement.dataset.consigned = String(consigned.pieces.length);
    gl.domElement.dataset.consignedSold = String(sold);
    return () => {
      delete gl.domElement.dataset.potteryPiece;
      delete gl.domElement.dataset.shelfPots;
      delete gl.domElement.dataset.derbyTrophy;
      delete gl.domElement.dataset.consigned;
      delete gl.domElement.dataset.consignedSold;
    };
  }, [pots, trophy, consigned.pieces.length, sold, gl]);
  if (pots.length === 0 && !trophy && sold === 0) return null;
  const tiers = pots.length > 4 ? [0, 1] : [0];
  return (
    <group position={[0.5, 1.35, -2.8]} name="apartment-pottery">
      <Suspense fallback={null}>
        {tiers.map((tier) => (
          <Prop
            key={tier}
            model="wall-shelf"
            dir="home"
            width={0.95}
            depth={0.4}
            height={0.29}
            position={[0, SHELF_TIER_Y[tier] - 0.14, 0]}
          />
        ))}
      </Suspense>
      {pots.map((pot, i) => {
        const tier = Math.floor(i / 4);
        const slot = i % 4;
        return (
          <group
            key={`${i}-${pot.target}-${pot.glaze}-${pot.score}`}
            position={[SHELF_SLOT_X[slot], SHELF_TIER_Y[tier], 0]}
            scale={SHELF_POT_SCALE}
          >
            <PotMesh clay={pot.clay} color={pot.glaze} />
          </group>
        );
      })}
      {trophy && <DerbyTrophy />}
      {sold > 0 && <SoldShelfCard count={sold} />}
    </group>
  );
}

/** Where the bouquet stands on the window sill when no vase is placed
 * ([x, y, z] in meters). */
const SILL_BOUQUET_SPOT = [-0.9, 1.14, -2.8] as const;

/** The bouquet from Petal & Stem or the garden, inside a placed `vase`
 * furniture piece when one stands on the grid, or on the window sill. A guest
 * sees the host's shared bouquet. Publishes `data-bouquet-vase` (the stem
 * count) and `data-bouquet-spot` ("vase" or "sill") on the canvas for tests. */
function BouquetVase({
  furniture,
  visiting,
  shared,
}: {
  furniture: readonly Furniture[];
  visiting: boolean;
  shared: Bouquet | undefined;
}) {
  const local = floristDesk.use().bouquet;
  const bouquet = visiting ? shared : local;
  const { gl } = useThree();
  const spot = useMemo(
    () => bouquetDisplaySpot(furniture, SILL_BOUQUET_SPOT),
    [furniture],
  );
  useEffect(() => {
    if (bouquet) {
      gl.domElement.dataset.bouquetVase = String(bouquet.stems.length);
      gl.domElement.dataset.bouquetSpot = spot.inFurnitureVase
        ? "vase"
        : "sill";
    }
    return () => {
      delete gl.domElement.dataset.bouquetVase;
      delete gl.domElement.dataset.bouquetSpot;
    };
  }, [bouquet, spot.inFurnitureVase, gl]);
  if (!bouquet) return null;
  return (
    <group position={spot.position} scale={spot.scale} name="apartment-bouquet">
      <Suspense fallback={null}>
        <BouquetModel
          bouquet={bouquet}
          vase={!spot.inFurnitureVase}
          bare={spot.inFurnitureVase}
        />
      </Suspense>
    </group>
  );
}
