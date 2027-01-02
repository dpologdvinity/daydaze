// The Back Room, Nightlife Row's hidden speakeasy, built like an East Village
// one: exposed dark brick over paneled wainscot, a walnut bar under a foxed
// mirror with lit bottle shelves, oxblood leather booths, an upright piano,
// bare Edison bulbs and candles, and Odette the bartender. The shell, bar,
// booths and piano are one merged Kit (./backroom/build.ts); stools, chairs,
// barrels, the rotary phone and a marble bust are Poly Haven models. Bounds
// come from the room's game module. The west lounge's south wall carries a
// Meshy sunburst fireplace.

import { afterHoursStatus } from "../../../game/venues/nightlife/afterHours.ts";
import { useCityHour } from "../../city/weather/daylight.ts";
import { Suspense, useMemo, type JSX } from "react";
import {
  ARMCHAIR,
  BAR,
  BARTENDER,
  BOOTHS,
  BOUNDS,
  FIREPLACE,
  STOOL_XS,
  STOOL_Z,
} from "../../../game/venues/nightlife/backRoom.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { hexTileMap } from "../real/bar.ts";
import { buildBackRoom, SHELVES } from "./backroom/build.ts";
import { AssetBoundary, AssetSlot } from "../shared/AssetBoundary.tsx";
import { Bottles } from "../shared/Bottles.tsx";
import { hdr } from "../shared/materials.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenueFolk } from "../shared/VenueFolk.tsx";

// Room bounds in meters: x0/x1 west/east, z0 north (back, bar wall), z1 south.
const { x0, x1, z0, z1 } = BOUNDS;

const BARTENDER_LOOK: Look = {
  skin: "#633c29",
  hairStyle: "low-pony",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#141018",
  shadow: "#ffb02e",
};

const REGULAR_LOOK: Look = {
  skin: "#e6b48e",
  hairStyle: "bob",
  hairColor: "#2a1a14",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#3a1420",
  shadow: "#ffb02e",
};

/**
 * The back-bar's shelves of bottles, in front of the mirror on the north wall
 * (z0 is the north bound): x runs along the bar, y is shelf height in meters,
 * z is the row's depth offset off the wall.
 */
const SHELF_ROWS = SHELVES.map((y) => ({
  x0: BAR.x0 + 0.2,
  x1: BAR.x1 - 0.2,
  y,
  z: z0 + 0.28,
  count: 18,
}));

/**
 * The Back Room, behind an unmarked door on Nightlife Row: brick and
 * paneling, a mirrored back bar of bottles, oxblood leather booths, Edison
 * bulbs, a piano in the corner and Odette mixing.
 */
export function BackRoom({ onPick }: { onPick: PickHandler }): JSX.Element {
  const afterHours = afterHoursStatus("amber-door", useCityHour());
  const hexMap = useMemo(() => hexTileMap(x1 - x0, z1 - z0), []);
  const room = useMemo(() => {
    const kit = new Kit();
    buildBackRoom(kit);
    return kit.build();
  }, []);
  const stools = useMemo(
    () => STOOL_XS.map((x) => [x, 0, STOOL_Z, Math.PI] as const),
    [],
  );
  // the booths' chairs sit across the table from the bench, facing east
  const chairs = useMemo(
    () =>
      BOOTHS.flatMap(({ table: [x, z] }) =>
        [-0.6, 0.6].map((dz) => [x - 1.0, 0, z + dz, Math.PI / 2] as const),
      ),
    [],
  );
  return (
    <>
      <color attach="background" args={["#0a0505"]} />
      <fog attach="fog" args={["#120808", 14, 32]} />
      <hemisphereLight args={["#ffd8b0", "#2a1410", 0.3]} />
      <pointLight
        position={[-1, 2.2, -3.4]}
        color={afterHours.theme?.color ?? "#ffb24a"}
        intensity={8}
        distance={11}
      />
      <pointLight
        position={[5.5, 2.0, -0.4]}
        color="#ff9a5a"
        intensity={6}
        distance={9}
      />
      <pointLight
        position={[-5.5, 2.1, 0.4]}
        color="#ffa860"
        intensity={4}
        distance={8}
      />
      <Floor
        width={x1 - x0}
        depth={z1 - z0}
        color="#8a867e"
        map={hexMap}
        matte
        roughness={0.75}
        low={{ metalness: 0, roughness: 0.75 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["back-room"]} color="#ff8a3d" />
      <primitive object={room} />
      <Bottles rows={SHELF_ROWS} seed={21} />
      <AssetBoundary>
        <Suspense fallback={null}>
          <PropSet
            model="bar_chair_round_01"
            dir="food"
            width={0.45}
            depth={0.45}
            height={1.0}
            allParts
            at={stools}
          />
          <PropSet
            model="cafe-chair"
            width={0.48}
            depth={0.48}
            height={0.9}
            at={chairs}
          />
          <Prop
            model="vintage_telephone_wall_clock"
            dir="nightlife"
            width={0.35}
            depth={0.2}
            height={0.6}
            position={[4.0, 1.3, z0 + 0.12]}
          />
          <Prop
            model="marble_bust_01"
            dir="shops"
            width={0.3}
            depth={0.3}
            height={0.4}
            position={[x0 + 0.35, 1.34, -0.4]}
          />
          <PropSet
            model="wine_barrel_01"
            dir="nightlife"
            width={0.8}
            depth={0.8}
            height={0.95}
            allParts
            at={[
              [7.0, 0, -5.0, 0.4],
              [-7.1, 0, -4.9, 1.2],
            ]}
          />
          <PropSet
            model="potted_plant_01"
            dir="nightlife"
            width={0.6}
            depth={0.6}
            height={1.1}
            at={[
              [-7.3, 0, 4.9, 0.3],
              [7.2, 0, 4.9, 1.1],
              [-7.2, 0, 2.8, 2.0],
            ]}
          />
          <Prop
            model="ArmChair_01"
            dir="nightlife"
            width={0.9}
            depth={0.9}
            height={0.9}
            yaw={ARMCHAIR.yaw}
            position={[ARMCHAIR.at[0], 0, ARMCHAIR.at[1]]}
          />
          <Prop
            model="vintage_suitcase"
            dir="shops"
            width={0.5}
            depth={0.2}
            height={0.35}
            yaw={0.4}
            position={[-6.7, 0, 3.4]}
          />
        </Suspense>
      </AssetBoundary>
      {/* the Meshy sunburst fireplace on the south wall of the west lounge, its
          front (+z in the model) turned north to the room; its copper is
          toned down so the Edison bulbs light it instead of leaving it black.
          The fire sits in the same slot, so it never floats without its surround */}
      <AssetSlot>
        <Prop
          model="back-room-sunburst-fireplace"
          dir={meshyDir("back-room-sunburst-fireplace")}
          width={FIREPLACE.width}
          depth={FIREPLACE.depth}
          height={FIREPLACE.height}
          metalness={0.3}
          yaw={Math.PI}
          position={[FIREPLACE.x, 0, z1 - FIREPLACE.depth / 2]}
        />
        {/* a fire in the firebox: a bed of coals, two logs and flames, all
            unlit meshes (no real light) */}
        <group position={[FIREPLACE.x, 0.22, z1 - 0.3]}>
          <mesh>
            <boxGeometry args={[0.8, 0.08, 0.3]} />
            <meshBasicMaterial color={hdr("#b8400f", 1.3)} toneMapped={false} />
          </mesh>
          {[-0.08, 0.08].map((z) => (
            <mesh key={z} position={[0, 0.1, z]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.06, 0.06, 0.7, 8]} />
              <meshStandardMaterial color="#2a1a10" roughness={0.9} />
            </mesh>
          ))}
          {[
            [-0.18, 0.32],
            [0.02, 0.44],
            [0.2, 0.3],
          ].map(([x, h]) => (
            <mesh key={x} position={[x, 0.16 + (h ?? 0) / 2, 0]}>
              <coneGeometry args={[0.1, h ?? 0.3, 8]} />
              <meshBasicMaterial
                color={hdr(x === 0.02 ? "#ffb02e" : "#ff6a2a", 2.2)}
                toneMapped={false}
                transparent
                opacity={0.92}
              />
            </mesh>
          ))}
        </group>
      </AssetSlot>
      <VenueFolk room="back-room" />
      <VenueChats room="back-room" />
      <TalkingNpc
        name="Marguerite"
        role="regular"
        look={REGULAR_LOOK}
        mood="sit"
        hold="sit-elbows"
        at={[-1.4, 0.32, -3.7]}
        rot={Math.PI}
        seed={482}
        context={{ venue: "back-room", neighborhood: "nightlife-row" }}
      />
      <TalkingNpc
        name="Odette"
        role="bartender"
        look={BARTENDER_LOOK}
        mood="idle"
        at={[BARTENDER[0], 0, BARTENDER[1]]}
        rot={0}
        seed={481}
        greet
        context={{ venue: "back-room", neighborhood: "nightlife-row" }}
      />
    </>
  );
}
