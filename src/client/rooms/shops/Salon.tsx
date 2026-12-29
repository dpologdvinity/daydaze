// The Blowout Bar salon scene on Gallery Row: a Flatiron-style blow-dry bar.
// Styling chairs at LED-framed mirrors, a product wall and reception. Tapping
// the stylist opens the salon shop through openShop; chairs and desk come from
// SALON in src/game/venues/dining/salon.ts. The static fit-out is one merged group
// (salon/build.ts); the chairs are a downloaded model drawn instanced. Part of
// the shops rooms (see ./README.md). Axes: +x east, +z south (the door), -z
// north (the mirrors on the back wall).

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { SALON } from "../../../game/venues/dining/salon.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { openShop } from "../../ui/state/shopRequest.ts";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { H, buildSalon, ceilingMaterial } from "./salon/build.ts";
import { useEmbedded } from "../shared/embedded.ts";

/** The salon's signature hot pink: neon sign and portal pads. */
const PINK = "#ff4fb3";
const { bounds } = SALON;
/** Room width (x) and depth (z) in meters; the room is centered on the origin. */
const W = bounds.x1 - bounds.x0;
const D = bounds.z1 - bounds.z0;

/** Dani, the stylist at the west end of the row. */
const STYLIST: Look = {
  skin: "#633c29",
  hairStyle: "pixie",
  hairColor: "#ff4fb3",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "jeans",
  outfitColor: "#141018",
  shadow: "#ff2f9a",
};

/** A client in the third chair (index 2), hair being done. */
const CLIENT: Look = {
  skin: "#f3d4c4",
  hairStyle: "long-curly",
  hairColor: "#f1d78f",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "blouse",
  outfitColor: "#e8e2ff",
  shadow: "#ffd1f0",
};

/** A second client, in the sixth chair. */
const CLIENT2: Look = {
  skin: "#94603f",
  hairStyle: "afro",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#ffd1f0",
  shadow: "#ff8ac8",
};

/** The merged salon and its one-sided ceiling, built once on mount and disposed on unmount. */
function useRoom() {
  const built = useMemo(() => {
    const group = buildSalon();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 0);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

/**
 * The Blowout Bar on Gallery Row: eight styling stations in a row at LED
 * mirrors, a product wall, a reception desk and a stylist who sells the
 * salon's colors and cuts. Tap her to open the salon shop (`openShop`); the
 * chairs are instanced and two of them hold seated clients.
 */
export function Salon({ onPick }: { onPick: PickHandler }): JSX.Element {
  // inside its city building the NPC would greet from down the street, so
  // the greeting is off when embedded
  const embedded = useEmbedded();
  const shop = () => openShop("salon", "The Blowout Bar", "salon");
  const room = useRoom();
  const chairs = useMemo(
    () => SALON.chairs.map(([x, z]) => [x, 0, z, Math.PI] as const),
    [],
  );
  return (
    <>
      <color attach="background" args={["#24101c"]} />
      <HdriLight file="anniversary_lounge" intensity={0.3} />
      {/* shadowless 4000 K from the recessed panels */}
      <hemisphereLight args={["#fff8ee", "#8a7a6a", 2]} />
      <pointLight
        position={[0, 2.7, 0]}
        color="#fff6e8"
        intensity={8}
        distance={12}
      />
      <Floor
        width={W}
        depth={D}
        color="#a9acb0"
        texture={{ id: "tiles_white_clean", scale: 0.7 }}
        matte
        roughness={0.55}
        low={{ metalness: 0, roughness: 0.5 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.salon} color={PINK} />
      <primitive object={room} />
      <ShopSet
        model="BarberShopChair_01"
        width={0.7}
        depth={0.8}
        height={1.15}
        at={chairs}
      />
      <NeonText
        text="THE BLOWOUT BAR"
        color={PINK}
        font={MARQUEE}
        width={4.6}
        k={3.2}
        position={[0, 2.85, bounds.z0 + 0.02]}
      />
      <ShopSet
        model="Sofa_01"
        width={1.7}
        depth={0.85}
        height={0.85}
        at={[[-5.55, 0, 2.9, Math.PI / 2]]}
      />
      {/* clients in chairs 3 and 6, hair being done; the doll's origin is at y 0.07 (the chair's 0.55 m seat height less the 0.48 m a seated doll's thighs sit above its origin) */}
      {(
        [
          [2, CLIENT, 351],
          [5, CLIENT2, 353],
        ] as const
      ).map(([i, look, seed]) => (
        <group
          key={i}
          position={[SALON.chairs[i][0], 0.55 - 0.48, SALON.chairs[i][1]]}
          rotation-y={Math.PI}
        >
          <Doll look={look} mood="sit" seed={seed} />
        </group>
      ))}
      <TalkingNpc
        name="Dani"
        role="coat-check"
        look={STYLIST}
        mood="idle"
        at={[SALON.stylist[0], 0, SALON.stylist[1]]}
        rot={Math.PI / 2}
        seed={352}
        greet={!embedded}
        context={{ venue: "salon", neighborhood: "arts-district" }}
        onTap={shop}
      />
    </>
  );
}
