// City Jail, Block C: a county jail day room with three barred cells, bolted
// steel tables, a caged TV, a painted half court, an inmate payphone and
// Officer Dee at the desk by the gate. The shell, cells, tables and fittings
// are one merged Kit (./jail/build.ts); bunks, toilets, the desk, the
// payphone, cameras and caged sconces are models. Visual only; sentence
// timing and release live in the HUD and src/game/crime/. The floor spans
// x -6 to 6 and z -4 (north, the cells) to 4 (the open, camera side); lights:
// a hemisphere fill and two point lights.

import { Suspense, useMemo } from "react";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { DialogueContext } from "../../../game/dialogue/types.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { CELLS, buildJail } from "./jail/build.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenuePeople } from "../shared/VenuePeople.tsx";

/** Officer Dee's dialogue context: the jail, in the downtown neighborhood. */
const CONTEXT: DialogueContext = {
  venue: "jail",
  neighborhood: "downtown",
};

/** The guard's desk: its top stands this high (the lamp sits on it). */
const DESK_TOP = 0.95;

/** City Jail, Block C: cells along the back, a day room, a court and the gate.
 * `onPick` receives a click on the floor (a walk order). */
export function Jail({ onPick }: { onPick: PickHandler }) {
  const room = useMemo(() => {
    const kit = new Kit();
    buildJail(kit);
    return kit.build();
  }, []);
  return (
    <>
      <color attach="background" args={["#0d0d14"]} />
      <hemisphereLight args={["#dbe4ee", "#4a5258", 1.3]} />
      <pointLight
        position={[0, 2.8, 0.4]}
        color="#f1f6e6"
        intensity={3.2}
        distance={12}
      />
      <pointLight
        position={[0, 2.5, -3.3]}
        color="#f1f6e6"
        intensity={2}
        distance={7}
      />
      <Floor
        width={12}
        depth={8}
        center={[0, 0]}
        color="#d0d8e6"
        texture={{ id: "brushed_concrete", scale: 0.35 }}
        matte
        roughness={0.88}
        low={{ metalness: 0, roughness: 0.9 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.jail} color="#ff5c5c" />
      <primitive object={room} />
      <Suspense fallback={null}>
        {/* one steel bunk and one toilet in each cell */}
        <PropSet
          model="bed-bunk"
          dir="home"
          width={0.95}
          depth={1.9}
          height={1.9}
          allParts
          shade="#aab4c4"
          at={CELLS.map((x) => [x - 0.35, 0, -3.45, Math.PI / 2] as const)}
        />
        <PropSet
          model="toilet-2"
          dir="home"
          width={0.5}
          depth={0.7}
          height={0.8}
          allParts
          shade="#d8dce8"
          at={CELLS.map((x) => [x - 1.15, 0, -3.62, 0] as const)}
        />
        <Prop
          model="desk"
          dir="home"
          width={1.4}
          depth={0.9}
          height={DESK_TOP}
          yaw={-Math.PI / 2}
          shade="#b8b4ac"
          position={[4.6, 0, 1.6]}
        />
        <Prop
          model="desk_lamp_arm_01"
          dir="nightlife"
          width={0.3}
          depth={0.3}
          height={0.45}
          position={[4.55, DESK_TOP, 2.05]}
        />
        <Prop
          model="trash-large"
          dir="home"
          width={0.4}
          depth={0.4}
          height={0.6}
          shade="#9aa0ae"
          position={[5.45, 0, 2.5]}
        />
        <Prop
          model="korean_public_payphone_01"
          dir="nightlife"
          width={0.45}
          depth={0.3}
          height={0.62}
          yaw={Math.PI / 2}
          position={[-5.85, 1.15, -1.6]}
        />
        <Prop
          model="security_camera_01"
          dir="nightlife"
          width={0.3}
          depth={0.5}
          height={0.3}
          yaw={Math.PI / 4}
          position={[-5.6, 2.85, 3.5]}
        />
        <Prop
          model="security_camera_01"
          dir="nightlife"
          width={0.3}
          depth={0.5}
          height={0.3}
          yaw={-Math.PI / 4}
          position={[5.6, 2.85, -1.2]}
        />
        <PropSet
          model="industrial_caged_sconce"
          dir="nightlife"
          width={0.22}
          depth={0.2}
          height={0.3}
          allParts
          at={CELLS.map((x) => [x, 2.9, -3.92, 0] as const)}
        />
        <Prop
          model="clipboard"
          dir="nightlife"
          width={0.22}
          depth={0.3}
          height={0.03}
          yaw={0.6}
          position={[4.7, DESK_TOP + 0.02, 1.3]}
        />
        {/* a mop bucket and a laundry cart parked by the gate */}
        <Prop
          model="wooden_bucket_01"
          dir="shops"
          width={0.4}
          depth={0.4}
          height={0.4}
          position={[-5.4, 0, 3.4]}
        />
        <Prop
          model="tool_cart"
          dir="nightlife"
          width={0.7}
          depth={0.45}
          height={0.85}
          yaw={Math.PI / 2}
          position={[5.5, 0, -0.4]}
        />
      </Suspense>
      <TalkingNpc
        name="Officer Dee"
        role="guard"
        look={DEFAULT_LOOK}
        mood="idle"
        at={[3.4, 0, 1.6]}
        rot={Math.PI}
        seed={41}
        greet
        situation="greeting-first"
        context={CONTEXT}
      />
      <VenuePeople room="jail" />
    </>
  );
}
