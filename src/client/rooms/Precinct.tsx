// Daydaze Precinct: a small station house. A front desk with the desk
// sergeant behind it, a bench, a notice board. Primitive room; the desk
// blocker is in src/game/rooms.ts and the patrol shift runs in the HUD panel
// (./precinct/PatrolPanel.tsx).

import type { Look } from "../../game/look.ts";
import { ROOMS } from "../../game/rooms.ts";
import { Floor, type PickHandler } from "./shared/Floor.tsx";
import { PortalPads } from "./shared/PortalPads.tsx";
import { TalkingNpc } from "./shared/TalkingNpc.tsx";

const SERGEANT: Look = {
  skin: "#c48d68",
  hairStyle: "bob",
  hairColor: "#1b1014",
  lips: "lips-hot-pink-glam",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#1f2f55",
  shadow: "#2e7dff",
};

/** The precinct front room, with the desk sergeant and a bench. */
export function Precinct({ onPick }: { onPick: PickHandler }) {
  return (
    <>
      <color attach="background" args={["#10151f"]} />
      <hemisphereLight args={["#e6ecf7", "#7d879b", 1.4]} />
      <pointLight
        position={[0, 2.7, 0]}
        color="#f2f6ff"
        intensity={5}
        distance={12}
      />
      <Floor
        width={12}
        depth={8}
        center={[0, 0]}
        color="#9aa3b2"
        onPick={onPick}
      />
      <PortalPads room={ROOMS.precinct} color="#6fa8ff" />
      {/* back wall, side walls */}
      <mesh position={[0, 1.5, -4]}>
        <boxGeometry args={[12, 3, 0.2]} />
        <meshStandardMaterial color="#3a4a6b" />
      </mesh>
      <mesh position={[-6, 1.5, 0]}>
        <boxGeometry args={[0.2, 3, 8]} />
        <meshStandardMaterial color="#445577" />
      </mesh>
      <mesh position={[6, 1.5, 0]}>
        <boxGeometry args={[0.2, 3, 8]} />
        <meshStandardMaterial color="#445577" />
      </mesh>
      {/* the front desk */}
      <mesh position={[0, 0.55, -2.6]}>
        <boxGeometry args={[3.2, 1.1, 1]} />
        <meshStandardMaterial color="#6b4a2f" />
      </mesh>
      {/* notice board */}
      <mesh position={[3.5, 1.6, -3.88]}>
        <boxGeometry args={[2, 1.2, 0.05]} />
        <meshStandardMaterial color="#b89968" />
      </mesh>
      {/* bench */}
      <mesh position={[-4.2, 0.25, 1.5]}>
        <boxGeometry args={[0.6, 0.5, 2.4]} />
        <meshStandardMaterial color="#59483a" />
      </mesh>
      <TalkingNpc
        name="Sgt. Okafor"
        role="police"
        look={SERGEANT}
        mood="idle"
        at={[0, 0, -3.5]}
        rot={0}
        seed={400}
        situation="greeting-first"
        greet
        context={{ venue: "precinct", neighborhood: "downtown" }}
      />
    </>
  );
}
