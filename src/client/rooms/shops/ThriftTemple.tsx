// Thrift Temple on Gallery Row: a secondhand store in the Buffalo Exchange
// mold. Cream walls with a sale-tag stripe, linoleum under fluorescent
// troffers, racks hung in hue order, a shoe wall, housewares, a furniture row,
// a counter with Juno, velvet fitting rooms and today's find on its pedestal
// under a small stained-glass rose. Positions come from
// src/game/venues/dining/thriftTemple.ts; the daily find comes from thriftFind in shop.ts.
// The static fit-out is one merged group (thrift/build.ts); garments and
// shoes are instanced meshes; sofas and cabinets are downloaded models. Part of
// the shops rooms (see ./README.md). Axes: +x east (the furniture row), +z
// south (the door), -z north (the pedestal and, in the west apse, the counter).

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { dayOf } from "../../../game/economy/challenges.ts";
import { OUTFITS, type Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { thriftFind } from "../../../game/economy/shop.ts";
import {
  BOUNDS,
  CLERK,
  COUNTER,
  FURNITURE,
  PEDESTAL,
} from "../../../game/venues/dining/thriftTemple.ts";
import { useReducedMotion } from "../../motion.ts";
import { openShop } from "../../ui/state/shopRequest.ts";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { useServiceStatus } from "../../city/weather/daylight.ts";
import { CityHobbyProp } from "../shared/CityHobbyProp.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenuePeople } from "../shared/VenuePeople.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import {
  GARMENT_GEO,
  HANGER_GEO,
  PANTS_GEO,
  fabricTexture,
  spineMesh,
} from "../real/shop.ts";
import { OrchidRail } from "./thrift/MeshyDecor.tsx";
import {
  GARMENT_PALETTE,
  SHOE_PALETTE,
  H,
  buildThrift,
  ceilingMaterial,
} from "./thrift/build.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters; the room is not centered on z = 0. */
const W = x1 - x0;
const D = z1 - z0;

/** Juno, the cashier; also dresses the mannequin on the pedestal. */
const CLERK_LOOK: Look = {
  skin: "#e6b48e",
  hairStyle: "shag",
  hairColor: "#ff8a3d",
  lips: "lips-burgundy-cherry",
  brows: "brows-feathered-honey",
  outfit: "corset-maxi",
  outfitColor: "#6a1a2a",
  shadow: "#ffb02e",
};
/** The shopper who drifts along the west rails, a recolor of the clerk's look. */
const SHOPPER: Look = {
  ...CLERK_LOOK,
  skin: "#633c29",
  hairStyle: "coils",
  hairColor: "#1b1014",
  outfit: "cargo-crop",
  outfitColor: "#6b7a2a",
  shadow: "#3fe0d0",
};

/**
 * The merged store, its instanced garments, hangers, shoes and books, and its
 * one-sided ceiling, built once on mount and disposed on unmount (the shared
 * fabric texture and each instanced material included).
 */
function useRoom() {
  const built = useMemo(() => {
    const { group, garments, pants, hangers, shoes, books } = buildThrift();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const cloth = fabricTexture();
    const meshes = [
      spineMesh(garments, GARMENT_PALETTE, 0.9, cloth, 0.16, GARMENT_GEO),
      spineMesh(pants, GARMENT_PALETTE, 0.9, cloth, 0.16, PANTS_GEO),
      spineMesh(hangers, ["#b9bdc2"], 0.4, cloth, 0, HANGER_GEO),
      spineMesh(shoes, SHOE_PALETTE, 0.7, cloth, 0.12),
      spineMesh(books),
    ];
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, (z0 + z1) / 2);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling, ...meshes);
    return { group, meshes, cloth, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      for (const m of built.meshes) {
        const mat = m.material;
        if (!Array.isArray(mat)) {
          if (
            "map" in mat &&
            mat.map instanceof THREE.Texture &&
            mat.map !== built.cloth
          )
            mat.map.dispose();
          mat.dispose();
        }
        m.dispose();
      }
      built.cloth.dispose();
      built.ceilingMat.map?.dispose();
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

/**
 * The furniture row down the east wall, from the downloaded models: sofas,
 * cabinets and a rocking chair turned to face west into the shop, stacked
 * suitcases, an antique table and the till on the counter. Positions are
 * `FURNITURE` from the game layout.
 */
function Furniture() {
  const pick = (kind: string) => FURNITURE.filter((f) => f.kind === kind);
  const sofas = useMemo(
    () => pick("sofa").map((f) => [f.x, 0, f.z, -Math.PI / 2] as const),
    [],
  );
  const cabinets = useMemo(
    () => pick("cabinet").map((f) => [f.x, 0, f.z, -Math.PI / 2] as const),
    [],
  );
  const chairs = useMemo(
    () => pick("chair").map((f) => [f.x, 0, f.z, -Math.PI / 2 - 0.3] as const),
    [],
  );
  const cases = useMemo(
    () =>
      pick("suitcases").flatMap(
        (f) =>
          [
            [f.x, 0, f.z, 0.2],
            [f.x, 0.26, f.z, -0.1],
          ] as const,
      ),
    [],
  );
  const counterTill = useMemo(
    () => [[(COUNTER.x0 + COUNTER.x1) / 2, 1.06, -6.7, -Math.PI / 2]] as const,
    [],
  );
  return (
    <>
      {pick("antique").map((f) => (
        <group key={f.z} position={[f.x, 0, f.z]}>
          <CityHobbyProp
            model="antique-table"
            width={0.6}
            depth={0.6}
            height={0.75}
            shade="#a49a86"
            fallback={
              <mesh position={[0, 0.375, 0]}>
                <cylinderGeometry args={[0.3, 0.3, 0.75, 16]} />
                <meshStandardMaterial color="#8f765c" />
              </mesh>
            }
          />
        </group>
      ))}
      <ShopSet model="Sofa_01" width={2} depth={0.9} height={0.85} at={sofas} />
      <ShopSet
        model="vintage_cabinet_01"
        shade="#a09987"
        width={0.9}
        depth={0.6}
        height={1.6}
        at={cabinets}
      />
      <ShopSet
        model="Rockingchair_01"
        width={0.8}
        depth={0.8}
        height={1.0}
        at={chairs}
      />
      <ShopSet
        model="vintage_suitcase"
        width={0.55}
        depth={0.2}
        height={0.4}
        at={cases}
      />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={counterTill}
      />
    </>
  );
}

/**
 * Thrift Temple on Gallery Row: a vintage store with rails of secondhand
 * clothes in hue order, a rose window over today's find on its marble
 * pedestal, velvet-curtained fitting rooms and Juno at the counter (tap her
 * to open the thrift shop).
 */
export function ThriftTemple({ onPick }: { onPick: PickHandler }): JSX.Element {
  const calm = useReducedMotion();
  const closed = useServiceStatus("thrift-temple");
  const room = useRoom();
  // today's find: the outfit id from `thriftFind` for the current day, chosen
  // once at mount (a visit that crosses midnight keeps the old find), falling
  // back to "flares" if the id is not in OUTFITS
  const find = useMemo(() => {
    const id = thriftFind(dayOf(Date.now())).id;
    return OUTFITS.find((o) => o.id === id)?.id ?? "flares";
  }, []);
  const shopper = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    // a shopper drifts along the west rails, flicking through (x only; no
    // allocation), standing still under reduced motion
    if (!shopper.current || calm) return;
    shopper.current.position.x = -5 + Math.sin(clock.elapsedTime * 0.25) * 0.9;
  });
  const shop = () => openShop("thrift", "Thrift Temple", "thrift-temple");
  return (
    <>
      <color attach="background" args={["#1a1018"]} />
      <HdriLight file="anniversary_lounge" intensity={0.2} />
      {/* fluorescents at 4200 K, slightly green, from the troffers overhead */}
      <hemisphereLight args={["#f4f6e8", "#8a7f70", 2]} />
      <pointLight
        position={[0, 2.5, -2.5]}
        color="#f2f7e6"
        intensity={10}
        distance={12}
      />
      <pointLight
        position={[0, 2.5, 3]}
        color="#f2f7e6"
        intensity={9}
        distance={12}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, (z0 + z1) / 2]}
        color="#d9cdb2"
        texture={{ id: "anti_skid_tiles", scale: 0.7 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["thrift-temple"]} color="#ff2f9a" />
      <primitive object={room} />
      <Furniture />
      <OrchidRail />
      <NeonText
        text="thrift temple"
        color="#ff2f9a"
        font={SCRIPT}
        width={3}
        k={2.4}
        position={[3.2, 2.55, z0 + 0.06]}
        flicker
      />
      <group position={[PEDESTAL[0], 0.45, PEDESTAL[1]]}>
        <CrowdFigure
          look={{ ...CLERK_LOOK, outfit: find, outfitColor: "#c9a227" }}
          seed={502}
        />
      </group>
      <TalkingNpc
        name="Juno"
        role="cashier"
        look={CLERK_LOOK}
        mood="idle"
        at={[CLERK[0], 0, CLERK[1]]}
        rot={Math.PI / 2}
        seed={501}
        greet
        onTap={shop}
        context={{ venue: "thrift-temple", neighborhood: "arts-district" }}
      />
      {!closed && (
        <group ref={shopper} position={[-5, 0, 0.35]} rotation-y={Math.PI}>
          <CrowdFigure look={SHOPPER} move="chatting" seed={503} />
        </group>
      )}
      <VenuePeople room="thrift-temple" />
      <VenueChats room="thrift-temple" />
    </>
  );
}
