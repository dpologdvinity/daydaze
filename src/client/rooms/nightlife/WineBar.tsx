// Cellar 214, the Park Avenue wine bar, built like a West Village one:
// whitewashed brick over a dark green dado, black-and-white tile, a marble-
// topped oak bar under hung stemware and glass globes, floor-to-ceiling racks
// of bottles, candlelit barrel tables, stacked casks and Inès the sommelier.
// The shell, bar and racks are one merged Kit (./winebar/build.ts); stools,
// barrels and the cheese box are Poly Haven models. The glass on the bar
// mirrors the wine-pour minigame state from ./cellar/session.ts every frame
// and hides itself when no flight is on. The pour is a tasting flight whose
// wording changes by age tier (see ./cellar/PourPanel.tsx); the bar itself has
// no drink hook. Inès's trivia host (TriviaHost) sits on a hotspot.

import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  BAR,
  BARRELS,
  BOUNDS,
  SOMMELIER,
  STOOL_XS,
  STOOL_Z,
} from "../../../game/venues/nightlife/wineBar.ts";
import { WINES } from "../../../game/minigames/winePour.ts";
import { useReducedMotion } from "../../motion.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { hexTileMap } from "../real/bar.ts";
import { Bottles } from "../shared/Bottles.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { TriviaHost } from "../shared/TriviaHost.tsx";
import type { MinigameId } from "../../../game/hotspots.ts";
import { cellar, levelNow } from "./cellar/session.ts";
import { buildCellar, RACK_YS } from "./winebar/build.ts";

// Room bounds in meters: x0/x1 west/east, z0 north (rack wall), z1 south.
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

// The bowl of the tasting glass: clear, translucent, double-sided so the inside shows.
const GLASS = new THREE.MeshStandardMaterial({
  color: "#eef6ff",
  transparent: true,
  opacity: 0.28,
  roughness: 0.05,
  side: THREE.DoubleSide,
});

const SOMM_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "sleek-bob",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "corset-maxi",
  outfitColor: "#6a1a2a",
  shadow: "#8a5a3c",
};
// Two chatting guests at the east barrel tables: look, position [x, y, z] in meters and yaw in radians.
const GUESTS: readonly {
  look: Look;
  at: [number, number, number];
  rot: number;
}[] = [
  {
    look: {
      ...SOMM_LOOK,
      skin: "#f3d4c4",
      hairStyle: "waves",
      hairColor: "#b77a3e",
      outfit: "sequin-slip",
      outfitColor: "#e8e2ff",
    },
    at: [5.4, 0, -2.25],
    rot: 0,
  },
  {
    look: {
      ...SOMM_LOOK,
      skin: "#633c29",
      hairStyle: "coils",
      outfit: "blouse",
      outfitColor: "#3a5a8a",
    },
    at: [5.4, 0, -0.55],
    rot: Math.PI,
  },
];

/** The back wall's racks: bottles standing in rows, as Bottles shelves. */
const RACK_ROWS = RACK_YS.map((y) => ({
  x0: BAR.x0 + 0.2,
  x1: BAR.x1 - 0.2,
  y,
  z: z0 + 0.3,
  count: 22,
}));

/**
 * The glass on the bar for the flight, filling as she pours. Each frame it
 * reads the session store: the group is hidden when no flight is on; the wine
 * cylinder is scaled to the fill level (1 = full line of the 0.24 m bowl) and
 * tinted by the flight's current wine; the gold ring marks the fill line at
 * 60% of the bowl height.
 */
function PouringGlass() {
  const calm = useReducedMotion();
  const wine = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.2 }),
    [],
  );
  useFrame(() => {
    const m = wine.current;
    if (!m) return;
    const s = cellar.get();
    if (m.parent) m.parent.visible = s.on;
    if (!s.on) return;
    const glass = s.flight.pours.length;
    const level =
      s.pouring !== null
        ? levelNow(performance.now())
        : (s.flight.pours[glass - 1]?.level ?? 0);
    // (the two branches differ only in the clamp: a reduced-motion player sees
    // the raw level, which can exceed 1 when the hold runs past the rim)
    const shown = calm ? level : Math.min(1, level);
    // the wine rises from the bottom of the bowl
    m.scale.set(1, Math.max(0.001, shown), 1);
    m.position.y = 0.12 * shown;
    mat.color.set(
      WINES[
        (s.pouring !== null ? glass : Math.max(0, glass - 1)) % WINES.length
      ]?.color ?? "#6a0a1a",
    );
  });
  return (
    <group position={[SOMMELIER[0] + 0.6, 1.11, BAR.z1 - 0.25]} visible={false}>
      <mesh material={GLASS} position-y={0.12}>
        <cylinderGeometry args={[0.06, 0.04, 0.24, 16, 1, true]} />
      </mesh>
      <mesh ref={wine} material={mat} position-y={0}>
        <cylinderGeometry args={[0.055, 0.04, 0.24, 16]} />
      </mesh>
      {/* the line, a thin gold ring */}
      <mesh position-y={0.24 * 0.6} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.055, 0.003, 4, 24]} />
        <meshBasicMaterial color="#ffd166" />
      </mesh>
    </group>
  );
}

/**
 * Cellar 214, down a stair off Park Avenue: a vaulted brick cellar, an oak
 * bar before a wall of bottles in racks, barrel tables lit by candles,
 * stacked casks in the corner, and Inès the sommelier, who'll let you pour
 * a flight.
 */
export function WineBar({
  onPick,
  onGame,
}: {
  onPick: PickHandler;
  onGame: (game: MinigameId) => void;
}): JSX.Element {
  const hexMap = useMemo(() => hexTileMap(W, D), []);
  const room = useMemo(() => {
    const kit = new Kit();
    buildCellar(kit);
    return kit.build();
  }, []);
  const stools = useMemo(
    () => STOOL_XS.map((x) => [x, 0, STOOL_Z, Math.PI] as const),
    [],
  );
  // two high stools either side of each barrel table, facing it
  const tableStools = useMemo(
    () =>
      BARRELS.flatMap(([x, z]) => [
        [x - 0.85, 0, z, Math.PI / 2] as const,
        [x + 0.85, 0, z, -Math.PI / 2] as const,
      ]),
    [],
  );
  return (
    <>
      <color attach="background" args={["#0c0806"]} />
      <fog attach="fog" args={["#160c08", 14, 32]} />
      <hemisphereLight args={["#ffd8b0", "#3a1a10", 0.3]} />
      <pointLight
        position={[-1, 2.6, -3]}
        color="#ffb070"
        intensity={7}
        distance={11}
      />
      <pointLight
        position={[5.4, 2.2, 0.3]}
        color="#ff9a5a"
        intensity={5}
        distance={8}
      />
      <pointLight
        position={[-3, 2.4, 3]}
        color="#ffb070"
        intensity={2.5}
        distance={8}
      />
      <Floor
        width={W}
        depth={D}
        color="#b8b4ac"
        map={hexMap}
        matte
        roughness={0.65}
        low={{ metalness: 0, roughness: 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["wine-bar"]} color="#ffd6a5" />
      <primitive object={room} />
      <Bottles rows={RACK_ROWS} seed={61} />
      <Suspense fallback={null}>
        <PropSet
          model="bar_chair_round_01"
          dir="food"
          width={0.45}
          depth={0.45}
          height={1.0}
          allParts
          at={[...stools, ...tableStools]}
        />
        <PropSet
          model="wine_barrel_01"
          dir="nightlife"
          width={0.85}
          depth={0.85}
          height={1.02}
          allParts
          at={BARRELS.map(([x, z]) => [x, 0, z, 0] as const)}
        />
        {/* three casks stacked on their sides in the west corner: two on the
            floor, one on top of the pair */}
        <Prop
          model="wine_barrel_01"
          dir="nightlife"
          width={0.85}
          depth={0.85}
          height={1.02}
          rotation-z={Math.PI / 2}
          position={[x0 + 1.1, 0.45, -1.2]}
        />
        <Prop
          model="wine_barrel_01"
          dir="nightlife"
          width={0.85}
          depth={0.85}
          height={1.02}
          rotation-z={Math.PI / 2}
          position={[x0 + 1.1, 0.45, -0.1]}
        />
        <Prop
          model="wine_barrel_01"
          dir="nightlife"
          width={0.85}
          depth={0.85}
          height={1.02}
          rotation-z={Math.PI / 2}
          position={[x0 + 1.1, 1.3, -0.65]}
        />
        <Prop
          model="CheeseBox_01"
          dir="nightlife"
          width={0.3}
          depth={0.3}
          height={0.2}
          position={[-1.6, 1.09, BAR.z1 - 0.1]}
        />
      </Suspense>
      <PouringGlass />
      <TalkingNpc
        name="Inès"
        role="bartender"
        look={SOMM_LOOK}
        mood="idle"
        at={[SOMMELIER[0], 0, SOMMELIER[1]]}
        rot={0}
        seed={601}
        greet
        context={{ venue: "wine-bar", neighborhood: "uptown" }}
      />
      {GUESTS.map((g, i) => (
        <group key={i} position={g.at} rotation-y={g.rot}>
          <CrowdFigure look={g.look} move="chatting" seed={602 + i} />
        </group>
      ))}
      <TriviaHost room="wine-bar" onGame={onGame} />
    </>
  );
}
