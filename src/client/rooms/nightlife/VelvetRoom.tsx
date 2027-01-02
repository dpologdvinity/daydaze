// The Velvet Room, the starting lounge, built like a hotel bar: oxblood walls
// over walnut paneling, a scuffed oak floor, a marble-topped bar with a lit
// bottle wall, a tufted booth, a banquette and a chandelier, all in low amber
// light. The shell, back bar and furniture are merged into one Kit (see
// ./velvet/shell.ts, Bar.tsx and furnish.ts); the chairs, chandelier, mirror
// and plants are Poly Haven models. Three Meshy models dress it, each in an
// AssetBoundary so the room works without them: the scalloped bar (Bar.tsx),
// the crescent banquette on the east wall ("Black Cherry Salon") and the moon
// crown hung over the dance floor ("Champagne Eclipse"; art/velvet-room/README.md).
// Stays at four real lights (a fill and three warm points); the reflections
// come from a one-frame Environment of amber lightformers. A couple dances on
// the oak inlay at the west.

import { Environment, Lightformer } from "@react-three/drei";
import { Suspense, useEffect, useMemo } from "react";
import { hotspotsIn, type MinigameId } from "../../../game/hotspots.ts";
import { DEFAULT_LOOK, NPC_LOOKS } from "../../../game/avatar/look.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  BANQUETTE_AT,
  BANQUETTE_MODEL,
  BANQUETTE_YAW,
  CROWN_AT,
  CROWN_MODEL,
  CROWN_SCALE,
  CROWN_Y,
} from "../../../game/venues/nightlife/velvetRoom.ts";
import { Couple } from "../../avatar/Couple.tsx";
import { Doll } from "../../avatar/Doll.tsx";
import { useDetail } from "../../world/quality.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { VenueHeist } from "../shared/GuardCone.tsx";
import { disposeGroup, Kit } from "../shops/food/real/kit.ts";
import { BRASS } from "../real/bar.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { GamePad } from "../shared/GamePad.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { useEmbedded } from "../shared/embedded.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { BarModels, buildBar } from "./velvet/Bar.tsx";
import { BoothSeat, BoothTable } from "./velvet/Booth.tsx";
import {
  buildFurniture,
  CHANDELIER,
  FLOOR_CHAIRS,
  HIGH_STOOLS,
} from "./velvet/furnish.ts";
import { BOOTH, DANCE, HEIGHT, ROOM } from "./velvet/layout.ts";
import { buildShell } from "./velvet/shell.ts";

// Four lights in total (the low-tier cap): a dim warm fill and three warm
// points (the bar, the booth and the middle of the room), no colored washes.
function Lights() {
  return (
    <>
      <hemisphereLight args={["#ffd2a0", "#3a1c12", 0.3]} />
      <pointLight
        position={[-1.2, 2.3, -3.9]}
        color="#ff9a4a"
        intensity={9}
        distance={7}
      />
      <pointLight
        position={[BOOTH.x - 0.6, 2.2, BOOTH.z]}
        color="#ff8a50"
        intensity={7}
        distance={6}
      />
      <pointLight
        position={[DANCE.x + 1, 2.8, DANCE.z]}
        color="#ffb878"
        intensity={5}
        distance={8}
      />
    </>
  );
}

// What the bottles, brass and mirror reflect, baked once (frames=1): warm
// panels where the sconces and pendants are, a cool slab on the west side. Skipped
// when the room is embedded in the city, which supplies its own environment.
function Reflections() {
  // inside the city, the city's own environment map lights the room
  if (useEmbedded()) return null;
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer
        form="rect"
        color="#ff9a4a"
        intensity={2.2}
        position={[0, 2.5, -6]}
        scale={[10, 2, 1]}
      />
      <Lightformer
        form="rect"
        color="#ffb878"
        intensity={1.4}
        position={[0, 3.4, 0]}
        rotation-x={Math.PI / 2}
        scale={[8, 8, 1]}
      />
      <Lightformer
        form="rect"
        color="#bcd4ff"
        intensity={1.6}
        position={[-6, 2.2, -1.5]}
        rotation-y={Math.PI / 2}
        scale={[2, 3, 1]}
      />
    </Environment>
  );
}

// The moon crown: the Meshy ring laid flat over the dance floor, its tufted
// face up toward the room's high camera, hung from the ceiling by four fine
// brass cables. The ring's height becomes its depth (-z) and its thickness its
// height (y), so the model's bottom-center pivot sits at the ring's south edge.
function Crown() {
  const depth = CROWN_MODEL.h * CROWN_SCALE;
  const cables = useMemo(() => {
    const kit = new Kit();
    const top = CROWN_Y + (CROWN_MODEL.d * CROWN_SCALE) / 2;
    const length = HEIGHT - top;
    // on the crescents' bands, either side of the gap at the ring's ends
    for (const dx of [-1.2, 1.2])
      for (const dz of [-0.6, 0.6])
        kit.cyl(
          "metal",
          BRASS,
          [CROWN_AT[0] + dx, top + length / 2, CROWN_AT[1] + dz],
          0.02,
          length,
        );
    return kit.build();
  }, []);
  useEffect(() => () => disposeGroup(cables), [cables]);
  return (
    <>
      <Prop
        model="champagne-eclipse"
        dir={meshyDir("champagne-eclipse")}
        width={CROWN_MODEL.w * CROWN_SCALE}
        depth={CROWN_MODEL.d * CROWN_SCALE}
        height={depth}
        position={[CROWN_AT[0], CROWN_Y, CROWN_AT[1] + depth / 2]}
        rotation-x={-Math.PI / 2}
      />
      <primitive object={cables} />
    </>
  );
}

// Background regulars use the cheap crowd figure (a full doll costs roughly 60
// draw calls).
// The one whose mood is "sit" sits on the banquette's cushion; the rest dance.
function Regulars() {
  return (
    <>
      {NPC_LOOKS.map((n, i) => (
        <group
          key={i}
          position={[n.at[0], n.at[1], n.at[2]]}
          rotation-y={n.rot}
        >
          {n.mood === "sit" ? (
            <CrowdFigure look={n.look} mood="sit" seed={i + 1} />
          ) : (
            <CrowdFigure look={n.look} dance seed={i + 1} />
          )}
        </group>
      ))}
    </>
  );
}

/**
 * The Velvet Room scene. `onPick` handles floor clicks for walking; `onGame`
 * opens the minigame on a tapped hotspot pad.
 */
export function VelvetRoom({
  onPick,
  onGame,
  player,
}: {
  onPick: PickHandler;
  onGame: (game: MinigameId) => void;
  player: Player;
}) {
  const quality = useDetail();
  const shell = useMemo(() => {
    const kit = new Kit();
    buildShell(kit);
    buildBar(kit);
    buildFurniture(kit);
    return kit.build();
  }, []);
  useEffect(() => () => disposeGroup(shell), [shell]);
  return (
    <>
      <color attach="background" args={["#060302"]} />
      <fog attach="fog" args={["#0d0604", 14, 34]} />
      <Reflections />
      <Lights />
      <Floor
        width={ROOM * 2}
        depth={ROOM * 2}
        color="#a08a78"
        texture={{ id: "dark_wooden_planks", scale: 0.4 }}
        matte
        roughness={0.65}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["velvet-room"]} />
      <primitive object={shell} />
      <NeonText
        text="Daydaze"
        color="#ff6a3c"
        font={SCRIPT}
        width={2.3}
        k={3}
        position={[3.7, 2.85, -ROOM + 0.05]}
      />
      <BoothTable />
      <AssetBoundary fallback={<BoothSeat />}>
        <Suspense fallback={null}>
          <Prop
            model="black-cherry-salon"
            dir={meshyDir("black-cherry-salon")}
            width={BANQUETTE_MODEL.w}
            depth={BANQUETTE_MODEL.d}
            height={BANQUETTE_MODEL.h}
            yaw={BANQUETTE_YAW}
            position={[BANQUETTE_AT[0], 0, BANQUETTE_AT[1]]}
          />
        </Suspense>
      </AssetBoundary>
      <AssetBoundary>
        <Suspense fallback={null}>
          <Crown />
        </Suspense>
      </AssetBoundary>
      <Suspense fallback={null}>
        <PropSet
          model="bar_chair_round_01"
          dir="food"
          width={0.45}
          depth={0.45}
          height={1.0}
          allParts
          at={HIGH_STOOLS.map(([x, z, yaw]) => [x, 0, z, yaw] as const)}
        />
        <PropSet
          model="cafe-chair"
          width={0.48}
          depth={0.48}
          height={0.9}
          at={FLOOR_CHAIRS.map(([x, z, yaw]) => [x, 0, z, yaw] as const)}
        />
        <Prop
          model="Chandelier_02"
          dir="nightlife"
          width={0.9}
          depth={0.9}
          height={0.8}
          position={[CHANDELIER[0], HEIGHT - 0.75, CHANDELIER[1]]}
        />
        <Prop
          model="ornate_mirror_01"
          dir="nightlife"
          width={1.0}
          depth={0.12}
          height={1.4}
          yaw={-Math.PI / 2}
          position={[ROOM - 0.1, 1.95, BOOTH.z]}
        />
        <PropSet
          model="potted_plant_04"
          dir="food"
          width={0.7}
          depth={0.7}
          height={1.5}
          allParts
          at={[
            [-5.45, 0, -5.2, 0],
            [-5.55, 0, 4.7, 2],
          ]}
        />
      </Suspense>
      <BarModels />
      {quality === "low" ? (
        // A full doll costs roughly 60 draw calls and 90k triangles: one
        // dancer on the low tier, the slow-dance couple on the other tiers.
        <Doll
          look={{ ...DEFAULT_LOOK, hairStyle: "buns", outfit: "mini" }}
          mood="dance"
          dance="body-roll"
          seed={1}
          position={[DANCE.x, 0, DANCE.z]}
          rotation-y={0}
        />
      ) : (
        <Couple
          a={{ ...DEFAULT_LOOK, hairStyle: "buns", outfit: "mini" }}
          b={{ ...DEFAULT_LOOK, skin: "#94603f", outfit: "fur" }}
          center={[DANCE.x, DANCE.z]}
          facing={0}
          move="slow-dance"
        />
      )}
      <Regulars />
      {hotspotsIn("velvet-room").map((spot) => (
        <GamePad key={spot.id} spot={spot} onGame={onGame} />
      ))}
      <VenueHeist room="velvet-room" player={player} />
    </>
  );
}
