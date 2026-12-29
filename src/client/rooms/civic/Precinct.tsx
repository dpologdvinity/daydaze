// Daydaze Precinct: a small station house. A front desk with the desk
// sergeant beside it, a bench, a notice board, a flag, a clock, a filing
// cabinet, a plant and a door-side rug. A primitive room: plain boxes and
// cylinders inline, not a merged Kit like the hospital and jail. The desk
// blocker is in src/game/rooms.ts and the patrol shift runs in the HUD panel
// (./precinct/PatrolPanel.tsx; the session is ./precinct/patrolSession.ts).
// The floor spans x -6 to 6 and z -4 (the back wall) to 4; lights: a
// hemisphere fill and one point light.

import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";

/** The desk sergeant's fixed look. */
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

/** The precinct front room, with the desk sergeant and a bench. `onPick`
 * receives a click on the floor (a walk order). */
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
      {/* the front desk: a counter body with a top slab and desk gear */}
      <mesh position={[0, 0.5, -2.6]}>
        <boxGeometry args={[3.2, 1, 1]} />
        <meshStandardMaterial color="#6b4a2f" />
      </mesh>
      <mesh position={[0, 1.04, -2.6]}>
        <boxGeometry args={[3.4, 0.08, 1.2]} />
        <meshStandardMaterial color="#2b2f3a" roughness={0.4} />
      </mesh>
      {/* monitor */}
      <mesh position={[-0.8, 1.38, -2.7]}>
        <boxGeometry args={[0.6, 0.4, 0.05]} />
        <meshStandardMaterial color="#111827" emissive="#2d6bb5" />
      </mesh>
      <mesh position={[-0.8, 1.14, -2.7]}>
        <boxGeometry args={[0.12, 0.12, 0.12]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      {/* desk lamp */}
      <mesh position={[0.9, 1.3, -2.8]}>
        <cylinderGeometry args={[0.02, 0.02, 0.4, 8]} />
        <meshStandardMaterial color="#c9a227" />
      </mesh>
      <mesh position={[0.9, 1.5, -2.7]}>
        <coneGeometry args={[0.14, 0.14, 12]} />
        <meshStandardMaterial color="#e8c547" emissive="#7a6410" />
      </mesh>
      {/* paper tray */}
      <mesh position={[0.2, 1.1, -2.4]}>
        <boxGeometry args={[0.45, 0.05, 0.32]} />
        <meshStandardMaterial color="#e8e4d8" />
      </mesh>
      {/* flag on the back wall */}
      <mesh position={[-3, 1.9, -3.88]}>
        <boxGeometry args={[1.4, 0.9, 0.04]} />
        <meshStandardMaterial color="#b22234" />
      </mesh>
      <mesh position={[-3.35, 1.98, -3.85]}>
        <boxGeometry args={[0.6, 0.45, 0.04]} />
        <meshStandardMaterial color="#1f3a7a" />
      </mesh>
      {/* wall clock */}
      <mesh position={[0, 2.5, -3.88]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.06, 20]} />
        <meshStandardMaterial color="#f4f1e8" />
      </mesh>
      <mesh position={[0, 2.54, -3.84]}>
        <boxGeometry args={[0.03, 0.22, 0.02]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      {/* notice board with pinned cards */}
      <mesh position={[3.5, 1.6, -3.88]}>
        <boxGeometry args={[2, 1.2, 0.05]} />
        <meshStandardMaterial color="#b89968" />
      </mesh>
      {(
        [
          [-0.6, 0.25, "#f2e86d"],
          [0, -0.2, "#ff9db8"],
          [0.55, 0.2, "#8fd3ff"],
          [-0.45, -0.3, "#b7f2a8"],
        ] as const
      ).map(([dx, dy, color]) => (
        <mesh key={`${dx}-${dy}`} position={[3.5 + dx, 1.6 + dy, -3.84]}>
          <boxGeometry args={[0.4, 0.3, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
      {/* filing cabinet */}
      <mesh position={[5.3, 0.65, -3.4]}>
        <boxGeometry args={[0.7, 1.3, 0.6]} />
        <meshStandardMaterial color="#7d8696" metalness={0.4} roughness={0.5} />
      </mesh>
      {[0.35, 0.65, 0.95].map((y) => (
        <mesh key={y} position={[5.3, y, -3.09]}>
          <boxGeometry args={[0.5, 0.04, 0.03]} />
          <meshStandardMaterial color="#2b2f3a" />
        </mesh>
      ))}
      {/* potted plant */}
      <mesh position={[-5.3, 0.25, -3.3]}>
        <cylinderGeometry args={[0.28, 0.22, 0.5, 12]} />
        <meshStandardMaterial color="#a0522d" />
      </mesh>
      <mesh position={[-5.3, 0.85, -3.3]}>
        <icosahedronGeometry args={[0.45, 1]} />
        <meshStandardMaterial color="#2f7d3b" />
      </mesh>
      {/* bench with a backrest, against the left wall */}
      <mesh position={[-5.3, 0.25, 1.5]}>
        <boxGeometry args={[0.6, 0.5, 2.4]} />
        <meshStandardMaterial color="#59483a" />
      </mesh>
      <mesh position={[-5.62, 0.75, 1.5]}>
        <boxGeometry args={[0.1, 0.6, 2.4]} />
        <meshStandardMaterial color="#59483a" />
      </mesh>
      {/* door-side rug */}
      <mesh position={[0, 0.011, 3]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 1.6]} />
        <meshStandardMaterial color="#2c3e6b" />
      </mesh>
      <TalkingNpc
        name="Sgt. Okafor"
        role="police"
        look={SERGEANT}
        mood="idle"
        at={[-2.6, 0, -3.0]}
        rot={0}
        seed={400}
        situation="greeting-first"
        greet
        context={{ venue: "precinct", neighborhood: "downtown" }}
      />
    </>
  );
}
