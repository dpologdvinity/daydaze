// Daydaze Hospital: a ward and its corridor. Pale green walls over a teal
// wainscot, a drop ceiling with cool troffers, a ward bed with a monitor and
// IV pole, a nurses' station, double doors, a window with blinds, a waiting
// sofa under a news TV. The shell and fittings are one merged Kit
// (./hospital/build.ts); the ward bed, sofa, chair, plants, wheelchair,
// crutches, medication, first-aid box, fire alarm, clipboard, supply cart and
// bin are models loaded here (the folders are under public/models/: `hospital`,
// `home`, `nightlife`). Treatment runs in the HUD, not here; the bed, counter
// and sofa keep the blockers in src/game/rooms.ts. Lights: a hemisphere fill
// and two point lights (of the room's four real lights). The floor spans
// x -6 to 6 and z -4 (north, back) to 4.

import { Suspense, useMemo } from "react";
import { ROOMS } from "../../../game/rooms.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { buildHospital } from "./hospital/build.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenuePeople } from "../shared/VenuePeople.tsx";

/** Daydaze Hospital, with its sign, ward bed, nurses' station and waiting area.
 * `onPick` receives a click on the floor (a walk order). */
export function Hospital({ onPick }: { onPick: PickHandler }) {
  const room = useMemo(() => {
    const kit = new Kit();
    buildHospital(kit);
    return kit.build();
  }, []);
  return (
    <>
      <color attach="background" args={["#0c1214"]} />
      <hemisphereLight args={["#e8f2ef", "#8fa3a0", 1.5]} />
      <pointLight
        position={[-3, 2.7, 0]}
        color="#eaf6ff"
        intensity={4}
        distance={11}
      />
      <pointLight
        position={[3.5, 2.7, 0.5]}
        color="#eaf6ff"
        intensity={4}
        distance={11}
      />
      {/* polished hospital vinyl: the one glossy floor in the home and civic rooms */}
      <Floor
        width={12}
        depth={8}
        center={[0, 0]}
        color="#c4cdca"
        texture={{ id: "tiles_white_clean", scale: 0.6 }}
        mirror={0.08}
        roughness={0.38}
        low={{ metalness: 0, roughness: 0.45 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.hospital} color="#38b6ab" />
      <primitive object={room} />
      <ShopSet
        dir="hospital"
        model="hospital-bed"
        width={1.2}
        depth={2.2}
        height={1.15}
        at={[[-3, 0, -2, Math.PI]]}
      />
      <ShopSet
        dir="hospital"
        model="prescription"
        width={0.09}
        depth={0.1}
        height={0.14}
        at={[
          [-4.4, 0.825, -3.48, 0],
          [3.1, 1.07, -2.86, 0],
          [3.23, 1.07, -2.86, 0.6],
        ]}
      />
      <Suspense fallback={null}>
        <Prop
          model="sofa-small"
          dir="home"
          width={0.9}
          depth={1.8}
          height={0.85}
          yaw={-Math.PI / 2}
          shade="#8fb4b8"
          position={[4.8, 0, 1]}
        />
        <Prop
          model="office-chair"
          dir="home"
          width={0.6}
          depth={0.6}
          height={1.0}
          shade="#3d5a5c"
          position={[3, 0, -1.5]}
        />
        <Prop
          model="plant-tall"
          dir="home"
          width={0.6}
          depth={0.6}
          height={1.5}
          position={[5, 0, -3]}
        />
        <Prop
          model="wheelchair_01"
          dir="nightlife"
          width={0.65}
          depth={1.0}
          height={0.95}
          yaw={Math.PI / 2}
          position={[-5.2, 0, 2.9]}
        />
        <Prop
          model="vintage_crutches_01"
          dir="nightlife"
          width={0.25}
          depth={0.2}
          height={1.2}
          yaw={Math.PI / 2}
          position={[-5.8, 0, 3.6]}
        />
        <Prop
          model="medical_box"
          dir="nightlife"
          width={0.32}
          depth={0.12}
          height={0.26}
          yaw={Math.PI / 2}
          position={[-5.93, 1.45, 0]}
        />
        <Prop
          model="fire_alarm"
          dir="nightlife"
          width={0.14}
          depth={0.06}
          height={0.18}
          yaw={Math.PI / 2}
          position={[-5.96, 1.35, 2.65]}
        />
        <Prop
          model="clipboard"
          dir="nightlife"
          width={0.22}
          depth={0.3}
          height={0.03}
          position={[3.55, 1.19, -2.45]}
        />
        {/* a supply cart by the double doors, a second plant at the bed end */}
        <Prop
          model="tool_cart"
          dir="nightlife"
          width={0.7}
          depth={0.45}
          height={0.85}
          yaw={Math.PI}
          position={[1.4, 0, -3.6]}
        />
        <Prop
          model="plant"
          dir="home"
          width={0.5}
          depth={0.5}
          height={1.0}
          position={[-5.4, 0, -3.5]}
        />
        <Prop
          model="trash"
          dir="home"
          width={0.3}
          depth={0.3}
          height={0.45}
          shade="#8fb4b8"
          position={[4.2, 0, 2.6]}
        />
      </Suspense>
      <VenuePeople room="hospital" />
      <VenueChats room="hospital" />
    </>
  );
}
